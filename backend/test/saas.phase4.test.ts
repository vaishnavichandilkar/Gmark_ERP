import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as http from 'node:http';
import {
  Controller,
  Get,
  Module,
  UseGuards,
  ValidationPipe,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { RequirePermission } from '../src/common/decorators/require-permission.decorator';
import { GlobalExceptionFilter } from '../src/common/exceptions/global-exception.filter';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../src/common/guards/permission.guard';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { RedisService } from '../src/infrastructure/redis/redis.service';
import { AccessControlService } from '../src/modules/access-control/access-control.service';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy';
import { CmmsClientService } from '../src/modules/integration/cmms-client.service';
import { IntegrationConfigService } from '../src/modules/integration/integration.config';
import { IntegrationController } from '../src/modules/integration/integration.controller';
import { IntegrationService } from '../src/modules/integration/integration.service';
import { ServiceAuthGuard } from '../src/modules/integration/service-auth.guard';
import { PurchaseOrderService } from '../src/modules/Purchase/purchase-order/purchase-order.service';
import { PaymentProviderRegistry } from '../src/modules/saas/payment/payment-provider.registry';
import { SaasAuditService } from '../src/modules/saas/saas-audit.service';
import { SaasAuthController, SaasInternalController } from '../src/modules/saas/saas-auth.controller';
import { SaasAuthService } from '../src/modules/saas/saas-auth.service';
import { SaasBillingController } from '../src/modules/saas/saas-billing.controller';
import { SaasBillingService } from '../src/modules/saas/saas-billing.service';
import { SaasCatalogDbService } from '../src/modules/saas/saas-catalog-db.service';
import {
  SaasEntitlementEnforcementService,
  SaasErpEntitlementInterceptor,
} from '../src/modules/saas/saas-entitlement.enforcement';
import { SaasOrgsController } from '../src/modules/saas/saas-orgs.controller';
import { SaasOrgsService } from '../src/modules/saas/saas-orgs.service';
import { SaasProvisioningService } from '../src/modules/saas/saas-provisioning.service';
import { SaasSubscriptionsController } from '../src/modules/saas/saas-subscriptions.controller';
import { SaasSubscriptionsService } from '../src/modules/saas/saas-subscriptions.service';
import { SaasSuperAdminController } from '../src/modules/saas/saas-superadmin.controller';
import { SaasSuperAdminService } from '../src/modules/saas/saas-superadmin.service';
import { SaasJwtAuthGuard } from '../src/modules/saas/guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from '../src/modules/saas/guards/saas-org-member.guard';
import { SaasPlatformAdminGuard } from '../src/modules/saas/guards/saas-platform-admin.guard';
import { SaasRateLimitGuard } from '../src/modules/saas/guards/saas-rate-limit.guard';
import { createInMemorySaasPrisma } from './helpers/saas-prisma-mock';

@Controller('purchase/orders')
@UseGuards(JwtAuthGuard)
class TestPurchaseOrdersController {
  @Get()
  list() {
    return { orders: [{ id: 1, poNumber: 'PO-TEST-1' }] };
  }
}

async function reqJson(baseUrl: string, path: string, opts: { method?: string; body?: any; headers?: Record<string, string> } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  const parsed = text ? JSON.parse(text) : null;
  return { status: res.status, data: parsed?.data ?? parsed, raw: parsed };
}

test('Phase 4 SaaS Provisioning, Cross-App Launch Tokens, Server-Side Guards, Upgrade & Retry E2E', async () => {
  // Fake controllable CMMS downstream service on random ephemeral port
  let cmmsOnline = true;
  let cmmsProvisionCalls: any[] = [];
  let cmmsEntitlementCalls: any[] = [];
  let cmmsAdminSeq = 700;

  const cmmsServer = http.createServer((req, res) => {
    if (!cmmsOnline) {
      res.statusCode = 503;
      res.end(JSON.stringify({ message: 'CMMS service temporarily down' }));
      return;
    }

    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const bodyStr = Buffer.concat(chunks).toString('utf8');
      const body = bodyStr ? JSON.parse(bodyStr) : {};
      res.setHeader('Content-Type', 'application/json');

      if (req.url === '/integration/internal/saas/provision' && req.method === 'POST') {
        cmmsProvisionCalls.push(body);
        const existing = cmmsProvisionCalls.find(
          (c) => c !== body && c.saasOrganizationId === body.saasOrganizationId,
        );
        const companyAdminId = existing ? 701 : ++cmmsAdminSeq;
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            reused: Boolean(existing),
            companyAdminId,
            registrationId: companyAdminId + 1000,
            syncedEntitlement: body.entitlements,
          }),
        );
        return;
      }

      if (req.url === '/integration/internal/saas/entitlements' && req.method === 'POST') {
        cmmsEntitlementCalls.push(body);
        res.statusCode = 200;
        res.end(JSON.stringify({ synced: true }));
        return;
      }

      if (req.url?.startsWith('/integration/internal/work-orders')) {
        res.statusCode = 200;
        res.end(JSON.stringify({ items: [], total: 0 }));
        return;
      }
      if (req.url === '/integration/internal/devices') {
        res.statusCode = 200;
        res.end(JSON.stringify([]));
        return;
      }
      if (req.url === '/integration/internal/alerts') {
        res.statusCode = 200;
        res.end(JSON.stringify([]));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ message: 'Not found' }));
    });
  });

  await new Promise<void>((resolve) => cmmsServer.listen(0, '127.0.0.1', resolve));
  const cmmsPort = (cmmsServer.address() as any).port;

  process.env.DISABLE_SAAS_RATE_LIMIT = 'true';
  process.env.SKIP_SAAS_CATALOG_SEED = 'true';
  process.env.JWT_SECRET = 'phase4-erp-runtime-jwt-secret';
  process.env.JWT_REFRESH_SECRET = 'phase4-erp-runtime-refresh-secret';
  process.env.SAAS_JWT_SECRET = 'phase4-saas-runtime-jwt-secret';
  process.env.SAAS_JWT_REFRESH_SECRET = 'phase4-saas-runtime-refresh-secret';
  process.env.SAAS_LAUNCH_SECRET = 'phase4-saas-launch-signing-secret';
  process.env.INTEGRATION_SERVICE_SECRET = 'phase4-hmac-service-secret-32chars!';
  process.env.INTEGRATION_ENABLED = 'true';
  process.env.CMMS_BASE_URL = `http://127.0.0.1:${cmmsPort}`;

  const prismaMock = createInMemorySaasPrisma();
  const redisMock: any = {
    getClient: () => null,
    getSession: async () => null,
    setSession: async () => {},
    revokeSession: async () => {},
  };

  @Module({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        load: [() => ({ jwt: { secret: process.env.JWT_SECRET, refreshSecret: process.env.JWT_REFRESH_SECRET, expiration: '1d' } })],
      }),
      PassportModule,
      JwtModule.register({ secret: process.env.SAAS_JWT_SECRET }),
    ],
    controllers: [
      SaasAuthController,
      SaasInternalController,
      SaasOrgsController,
      SaasSubscriptionsController,
      SaasBillingController,
      SaasSuperAdminController,
      IntegrationController,
      TestPurchaseOrdersController,
    ],
    providers: [
      Reflector,
      { provide: PrismaService, useValue: prismaMock },
      { provide: RedisService, useValue: redisMock },
      JwtStrategy,
      PermissionsGuard,
      IntegrationConfigService,
      CmmsClientService,
      ServiceAuthGuard,
      IntegrationService,
      {
        provide: PurchaseOrderService,
        useValue: { create: async () => ({ id: 1 }) },
      },
      {
        provide: AccessControlService,
        useValue: { getMyPermissions: async () => ({ isAdmin: true, permissions: {} }) },
      },
      SaasAuditService,
      SaasCatalogDbService,
      PaymentProviderRegistry,
      SaasJwtAuthGuard,
      SaasOrgMemberGuard,
      SaasPlatformAdminGuard,
      SaasRateLimitGuard,
      SaasEntitlementEnforcementService,
      SaasProvisioningService,
      SaasAuthService,
      SaasOrgsService,
      SaasSubscriptionsService,
      SaasBillingService,
      SaasSuperAdminService,
      {
        provide: APP_INTERCEPTOR,
        useClass: SaasErpEntitlementInterceptor,
      },
    ],
  })
  class Phase4TestModule {}

  const app = await NestFactory.create(Phase4TestModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.listen(0);
  const baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as any).port}/api/v1`;

  try {
    // --- Scenario A: ERP-only Customer ---
    const regErpOnly = await reqJson(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'erp.only@gmark.io',
        password: 'Password#1234',
        fullName: 'ERP Owner',
        organizationName: 'ERP Only Textiles',
      },
    });
    assert.equal(regErpOnly.status, 201);
    const erpOnlyToken = regErpOnly.data.accessToken;
    const orgErpOnly = regErpOnly.data.activeOrganizationId;

    const trialErpOnly = await reqJson(baseUrl, `/saas/orgs/${orgErpOnly}/subscriptions/trial`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${erpOnlyToken}` },
      body: { products: ['ERP'] },
    });
    assert.equal(trialErpOnly.status, 201);
    // ERP-only org MUST NOT call CMMS provisioning!
    assert.equal(cmmsProvisionCalls.length, 0);

    // Mint ERP launch assertion + exchange into scoped ERP JWT
    const launchErpRes = await reqJson(baseUrl, '/saas/auth/launch-token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${erpOnlyToken}` },
      body: { organizationId: orgErpOnly, targetProduct: 'ERP' },
    });
    assert.equal(launchErpRes.status, 200);
    assert.equal(launchErpRes.data.audience, 'gmark-erp');

    // Cross-app token audience tampering test: presenting gmark-erp token for gmark-iot MUST fail!
    const internalSvc = new IntegrationConfigService({ get: (k: string) => process.env[k] } as any);
    const signedBody = { launchToken: launchErpRes.data.launchToken, expectedAudience: 'gmark-iot' };
    const ts = String(Date.now());
    const cryptoMod = await import('node:crypto');
    const canonicalBody = JSON.stringify(signedBody);
    const bodyHash = cryptoMod.createHash('sha256').update(canonicalBody).digest('hex');
    const sig = cryptoMod
      .createHmac('sha256', process.env.INTEGRATION_SERVICE_SECRET!)
      .update(`${ts}:POST:/api/v1/saas/internal/verify-launch-token:${bodyHash}`)
      .digest('hex');

    const badAudRes = await reqJson(baseUrl, '/saas/internal/verify-launch-token', {
      method: 'POST',
      headers: {
        'x-integration-service': 'gmark-iot',
        'x-integration-timestamp': ts,
        'x-integration-signature': sig,
      },
      body: signedBody,
    });
    assert.equal(badAudRes.status, 401);

    // Exchange valid ERP launch token -> scoped ERP JWT works for /purchase/orders
    const exErp = await reqJson(baseUrl, '/saas/auth/exchange-erp', {
      method: 'POST',
      body: { launchToken: launchErpRes.data.launchToken },
    });
    assert.equal(exErp.status, 200);
    const erpJwt = exErp.data.accessToken;

    const poAllowed = await reqJson(baseUrl, '/purchase/orders', {
      headers: { Authorization: `Bearer ${erpJwt}` },
    });
    assert.equal(poAllowed.status, 200);

    // Direct API calls to CMMS & IoT endpoints by ERP-only ADMIN MUST be blocked with 403!
    const deniedWo = await reqJson(baseUrl, '/integration/cmms/work-orders', {
      headers: { Authorization: `Bearer ${erpJwt}` },
    });
    assert.equal(deniedWo.status, 403);

    const deniedDevices = await reqJson(baseUrl, '/integration/cmms/devices', {
      headers: { Authorization: `Bearer ${erpJwt}` },
    });
    assert.equal(deniedDevices.status, 403);

    const launchCmmsBlocked = await reqJson(baseUrl, '/saas/auth/launch-token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${erpOnlyToken}` },
      body: { organizationId: orgErpOnly, targetProduct: 'CMMS' },
    });
    assert.equal(launchCmmsBlocked.status, 403);

    // --- Scenario B: CMMS-only Customer + Upgrade to Add ERP + Resiliency Retry ---
    const regCmmsOnly = await reqJson(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'cmms.only@gmark.io',
        password: 'Password#1234',
        fullName: 'CMMS Plant Lead',
        organizationName: 'CMMS Only Bottling',
      },
    });
    assert.equal(regCmmsOnly.status, 201);
    const cmmsToken = regCmmsOnly.data.accessToken;
    const orgCmmsOnly = regCmmsOnly.data.activeOrganizationId;

    // Simulate downstream CMMS offline during initial trial activation
    cmmsOnline = false;
    const trialCmmsOffline = await reqJson(baseUrl, `/saas/orgs/${orgCmmsOnly}/subscriptions/trial`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cmmsToken}` },
      body: { products: ['CMMS'] },
    });
    assert.equal(trialCmmsOffline.status, 201);

    const dashWithRetry = await reqJson(baseUrl, `/saas/orgs/${orgCmmsOnly}/dashboard`, {
      headers: { Authorization: `Bearer ${cmmsToken}` },
    });
    assert.equal(dashWithRetry.status, 200);
    const failedJob = dashWithRetry.data.provisioningJobs.find(
      (j: any) => j.targetService === 'CMMS_SERVICE',
    );
    assert.equal(failedJob.status, 'RETRY_SCHEDULED');
    assert.ok(failedJob.lastError);

    // Bring CMMS back online -> Manual Retry recovers cleanly
    cmmsOnline = true;
    const retryRes = await reqJson(
      baseUrl,
      `/saas/orgs/${orgCmmsOnly}/provisioning/${failedJob.id}/retry`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${cmmsToken}` },
      },
    );
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.data.results.CMMS_IOT.status, 'SUCCEEDED');
    assert.equal(cmmsProvisionCalls.length, 1);

    // Upgrade existing CMMS-only organization -> Add ERP (preserves CMMS tenant & passes existingErpTenantId!)
    const upgradeRes = await reqJson(
      baseUrl,
      `/saas/orgs/${orgCmmsOnly}/subscriptions/upgrade-products`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${cmmsToken}` },
        body: { addProducts: ['ERP'], confirmTrialUpgrade: true },
      },
    );
    assert.equal(upgradeRes.status, 200);
    assert.equal(upgradeRes.data.status, 'UPGRADE_PROVISIONED');
    assert.deepEqual(upgradeRes.data.resultingProducts.sort(), ['CMMS', 'ERP']);
    assert.equal(cmmsProvisionCalls.length, 2);
    assert.ok(cmmsProvisionCalls[1].existingErpTenantId > 0);
    assert.equal(cmmsProvisionCalls[1].entitlements.erpEnabled, true);
    assert.equal(cmmsProvisionCalls[1].entitlements.cmmsEnabled, true);
    assert.equal(cmmsProvisionCalls[1].entitlements.iotEnabled, false);

    // Verify Product Access Toggle for unsubscribed IOT_SCADA returns 403 Forbidden
    const unsubscribedToggle = await reqJson(baseUrl, `/saas/orgs/${orgCmmsOnly}/products/access`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${cmmsToken}` },
      body: { productCode: 'IOT_SCADA', isEnabled: true },
    });
    assert.equal(unsubscribedToggle.status, 403);

    // Verify Workspace Dashboard exposes launch cards cleanly with launchAllowed accuracy
    const finalDash = await reqJson(baseUrl, `/saas/orgs/${orgCmmsOnly}/dashboard`, {
      headers: { Authorization: `Bearer ${cmmsToken}` },
    });
    const erpCard = finalDash.data.products.find((p: any) => p.productCode === 'ERP');
    const cmmsCard = finalDash.data.products.find((p: any) => p.productCode === 'CMMS');
    const iotCard = finalDash.data.products.find((p: any) => p.productCode === 'IOT_SCADA');
    assert.equal(erpCard.launchAllowed, true);
    assert.equal(cmmsCard.launchAllowed, true);
    assert.equal(iotCard.launchAllowed, false);
    assert.equal(iotCard.upgradeEligible, true);

    assert.ok(internalSvc);
  } finally {
    await app.close();
    cmmsServer.close();
  }
});
