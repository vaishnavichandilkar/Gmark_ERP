import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as http from 'node:http';
import { Controller, Get, Module, UseGuards, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR, NestFactory, Reflector } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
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
import {
  INTEGRATION_HEADERS,
  signIntegrationRequest,
} from '../src/modules/integration/integration-security.util';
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
import { SaasJwtAuthGuard } from '../src/modules/saas/guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from '../src/modules/saas/guards/saas-org-member.guard';
import { SaasRateLimitGuard } from '../src/modules/saas/guards/saas-rate-limit.guard';
import { createInMemorySaasPrisma } from './helpers/saas-prisma-mock';

@Controller('purchase/orders')
@UseGuards(JwtAuthGuard)
class MatrixPurchaseOrdersController {
  @Get()
  list() {
    return { orders: [{ id: 1, poNumber: 'PO-MATRIX-1' }] };
  }
}

async function reqJson(
  baseUrl: string,
  urlPath: string,
  opts: { method?: string; body?: any; headers?: Record<string, string> } = {},
) {
  const res = await fetch(`${baseUrl}${urlPath}`, {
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

function signInternalHeaders(
  apiPath: string,
  body: any,
  serviceSecret: string,
): Record<string, string> {
  const ts = String(Date.now());
  const sig = signIntegrationRequest({
    secret: serviceSecret,
    timestamp: ts,
    method: 'POST',
    path: apiPath,
    body,
  });
  return {
    [INTEGRATION_HEADERS.SERVICE]: 'gmark-iot',
    [INTEGRATION_HEADERS.TIMESTAMP]: ts,
    [INTEGRATION_HEADERS.SIGNATURE]: sig,
  };
}

test('Phase 6 Step 2 & 4: All 7 Product Combinations, Tenant Isolation, Role Escalation & Non-Duplicating Upgrade Matrix', async () => {
  let cmmsCompanySeq = 900;
  let regSeq = 1200;
  const cmmsServer = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url?.includes('/integration/internal/saas/provision')) {
        res.end(
          JSON.stringify({
            companyAdminId: ++cmmsCompanySeq,
            registrationId: ++regSeq,
            reused: false,
          }),
        );
        return;
      }
      if (req.url?.includes('/integration/internal/saas/entitlements')) {
        res.end(JSON.stringify({ synced: true }));
        return;
      }
      if (req.url?.includes('/integration/internal/work-orders')) {
        res.end(JSON.stringify({ workOrders: [{ id: 1, title: 'PM Check' }] }));
        return;
      }
      if (req.url?.includes('/integration/internal/devices')) {
        res.end(JSON.stringify({ devices: [{ id: 1, deviceId: 'SE-101' }] }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ message: 'Not found' }));
    });
  });

  await new Promise<void>((resolve) => cmmsServer.listen(0, '127.0.0.1', resolve));
  const cmmsPort = (cmmsServer.address() as any).port;

  const prevEnv = { ...process.env };
  const webhookSecret = 'phase6_matrix_webhook_secret_32chars';
  const hmacSecret = 'phase6-matrix-internal-hmac-32chars!';

  process.env.DISABLE_SAAS_RATE_LIMIT = 'true';
  process.env.SKIP_SAAS_CATALOG_SEED = 'true';
  process.env.JWT_SECRET = 'phase6-erp-jwt-secret-32chars-key!';
  process.env.JWT_REFRESH_SECRET = 'phase6-erp-refresh-secret-32chars!';
  process.env.SAAS_JWT_SECRET = 'phase6-saas-jwt-secret-32chars-key';
  process.env.SAAS_JWT_REFRESH_SECRET = 'phase6-saas-refresh-secret-32ch!';
  process.env.SAAS_LAUNCH_SECRET = 'phase6-launch-secret-32chars-key!!';
  process.env.SAAS_PAYMENT_PROVIDER = 'hmac_gateway';
  process.env.SAAS_PAYMENT_KEY_ID = 'rzp_test_matrix';
  process.env.SAAS_PAYMENT_KEY_SECRET = 'rzp_secret_matrix';
  process.env.SAAS_PAYMENT_WEBHOOK_SECRET = webhookSecret;
  process.env.INTEGRATION_SERVICE_SECRET = hmacSecret;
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
        load: [
          () => ({
            jwt: {
              secret: process.env.JWT_SECRET,
              refreshSecret: process.env.JWT_REFRESH_SECRET,
              expiration: '1d',
            },
          }),
        ],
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
      IntegrationController,
      MatrixPurchaseOrdersController,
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
      { provide: PurchaseOrderService, useValue: { create: async () => ({ id: 1 }) } },
      {
        provide: AccessControlService,
        useValue: { getMyPermissions: async () => ({ isAdmin: true, permissions: {} }) },
      },
      SaasAuditService,
      SaasCatalogDbService,
      PaymentProviderRegistry,
      SaasJwtAuthGuard,
      SaasOrgMemberGuard,
      SaasRateLimitGuard,
      SaasEntitlementEnforcementService,
      SaasProvisioningService,
      SaasAuthService,
      SaasOrgsService,
      SaasSubscriptionsService,
      SaasBillingService,
      { provide: APP_INTERCEPTOR, useClass: SaasErpEntitlementInterceptor },
    ],
  })
  class MatrixTestModule {}

  const app = await NestFactory.create(MatrixTestModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.listen(0);
  const baseUrl = `http://127.0.0.1:${(app.getHttpServer().address() as any).port}/api/v1`;

  const combinations: Array<{
    code: string;
    products: Array<'ERP' | 'CMMS' | 'IOT_SCADA'>;
  }> = [
    { code: 'ERP', products: ['ERP'] },
    { code: 'CMMS', products: ['CMMS'] },
    { code: 'IOT_SCADA', products: ['IOT_SCADA'] },
    { code: 'ERP_CMMS', products: ['ERP', 'CMMS'] },
    { code: 'ERP_IOT', products: ['ERP', 'IOT_SCADA'] },
    { code: 'CMMS_IOT', products: ['CMMS', 'IOT_SCADA'] },
    { code: 'ERP_CMMS_IOT', products: ['ERP', 'CMMS', 'IOT_SCADA'] },
  ];

  try {
    const createdOrgs: Array<{ code: string; orgId: string; token: string; products: string[] }> = [];

    for (let idx = 0; idx < combinations.length; idx++) {
      const combo = combinations[idx];
      const email = `matrix.${combo.code.toLowerCase()}@gmark.io`;
      const reg = await reqJson(baseUrl, '/saas/auth/register', {
        method: 'POST',
        body: {
          email,
          password: 'Password#1234',
          fullName: `Owner ${combo.code}`,
          organizationName: `Org ${combo.code}`,
        },
      });
      assert.equal(reg.status, 201);
      const token = reg.data.accessToken;
      const orgId = reg.data.activeOrganizationId;
      createdOrgs.push({ code: combo.code, orgId, token, products: combo.products });

      // Paid checkout + signed webhook activation for each combination
      const co = await reqJson(baseUrl, `/saas/orgs/${orgId}/checkout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: {
          products: combo.products,
          planTier: 'STANDARD',
          billingCycle: 'MONTHLY',
          currency: 'INR',
        },
      });
      assert.equal(co.status, 201);

      // Invalid webhook signature MUST be rejected with 401 and leave entitlements inactive
      const webhookPayloadObj = {
        eventId: `evt_matrix_${combo.code}`,
        eventType: 'payment.succeeded',
        invoiceId: co.data.invoice.id,
        checkoutSessionId: co.data.checkoutSession.id,
        amountPaise: co.data.invoice.totalPaise,
        currency: co.data.invoice.currency,
        providerPaymentId: `pay_matrix_${combo.code}`,
      };
      const rawWebhook = JSON.stringify(webhookPayloadObj);

      const badWebhook = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
        method: 'POST',
        headers: { 'x-saas-webhook-signature': 'deadbeef0000' },
        body: webhookPayloadObj,
      });
      assert.equal(badWebhook.status, 401);

      // Valid webhook signature activates subscription cleanly
      const validSig = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawWebhook)
        .digest('hex');
      const okWebhook = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
        method: 'POST',
        headers: { 'x-saas-webhook-signature': validSig },
        body: webhookPayloadObj,
      });
      assert.equal(okWebhook.status, 200);
      assert.equal(okWebhook.data.status, 'ACTIVE');

      // Check dashboard visibility matches combination strictly
      const dash = await reqJson(baseUrl, `/saas/orgs/${orgId}/dashboard`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(dash.status, 200);
      assert.equal(dash.data.subscription.combinationCode, combo.code);

      let erpJwt: string | null = null;
      for (const productCode of ['ERP', 'CMMS', 'IOT_SCADA'] as const) {
        const expectedEnabled = combo.products.includes(productCode);
        const card = dash.data.products.find((p: any) => p.productCode === productCode);
        assert.equal(card.launchAllowed, expectedEnabled, `${combo.code} ${productCode} visibility`);
        assert.equal(card.upgradeEligible, !expectedEnabled, `${combo.code} ${productCode} upgradeEligible`);

        const launchRes = await reqJson(baseUrl, '/saas/auth/launch-token', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: { organizationId: orgId, targetProduct: productCode },
        });

        if (expectedEnabled) {
          assert.equal(launchRes.status, 200, `${combo.code} launch ${productCode} should succeed`);
          if (productCode === 'ERP') {
            const exErp = await reqJson(baseUrl, '/saas/auth/exchange-erp', {
              method: 'POST',
              body: { launchToken: launchRes.data.launchToken },
            });
            assert.equal(exErp.status, 200);
            erpJwt = exErp.data.accessToken;

            const poRes = await reqJson(baseUrl, '/purchase/orders', {
              headers: { Authorization: `Bearer ${erpJwt}` },
            });
            assert.equal(poRes.status, 200);
          } else {
            const verifyBody = {
              launchToken: launchRes.data.launchToken,
              expectedAudience: 'gmark-iot',
            };
            const verifyRes = await reqJson(baseUrl, '/saas/internal/verify-launch-token', {
              method: 'POST',
              headers: signInternalHeaders(
                '/api/v1/saas/internal/verify-launch-token',
                verifyBody,
                hmacSecret,
              ),
              body: verifyBody,
            });
            assert.equal(verifyRes.status, 200);
            assert.equal(verifyRes.data.entitlements.erpEnabled, combo.products.includes('ERP'));
            assert.equal(verifyRes.data.entitlements.cmmsEnabled, combo.products.includes('CMMS'));
            assert.equal(verifyRes.data.entitlements.iotEnabled, combo.products.includes('IOT_SCADA'));
          }
        } else {
          assert.equal(launchRes.status, 403, `${combo.code} launch ${productCode} must fail 403`);
        }
      }

      // If ERP is enabled on this org, verify backend rejects unsubscribed CMMS/IoT cross-service calls with 403
      if (erpJwt) {
        const woRes = await reqJson(baseUrl, '/integration/cmms/work-orders', {
          headers: { Authorization: `Bearer ${erpJwt}` },
        });
        assert.equal(
          woRes.status,
          combo.products.includes('CMMS') ? 200 : 403,
          `${combo.code} /integration/cmms/work-orders status`,
        );

        const devRes = await reqJson(baseUrl, '/integration/cmms/devices', {
          headers: { Authorization: `Bearer ${erpJwt}` },
        });
        assert.equal(
          devRes.status,
          combo.products.includes('IOT_SCADA') ? 200 : 403,
          `${combo.code} /integration/cmms/devices status`,
        );
      }
    }

    // Cross-organization isolation: ERP-only org user CANNOT read or launch ERP_CMMS_IOT org
    const org0 = createdOrgs[0];
    const orgLast = createdOrgs[createdOrgs.length - 1];
    const crossDash = await reqJson(baseUrl, `/saas/orgs/${orgLast.orgId}/dashboard`, {
      headers: { Authorization: `Bearer ${org0.token}` },
    });
    assert.equal(crossDash.status, 403);

    const crossLaunch = await reqJson(baseUrl, '/saas/auth/launch-token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${org0.token}` },
      body: { organizationId: orgLast.orgId, targetProduct: 'ERP' },
    });
    assert.equal(crossLaunch.status, 403);

    // Role escalation check: invite VIEWER to org0; VIEWER cannot invite, update roles, checkout, or cancel
    const viewerReg = await reqJson(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'viewer.matrix@gmark.io',
        password: 'Password#1234',
        fullName: 'Viewer User',
        organizationName: 'Viewer Separate Org',
      },
    });
    assert.equal(viewerReg.status, 201);

    const inv = await reqJson(baseUrl, `/saas/orgs/${org0.orgId}/invitations`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${org0.token}` },
      body: { email: 'viewer.matrix@gmark.io', role: 'VIEWER' },
    });
    assert.equal(inv.status, 201);

    const invRow = prismaMock._store.saasOrganizationInvitation.find(
      (i: any) => i.id === inv.data.invitation.id,
    );
    // Use email invite token preview if available, otherwise test role escalation directly by creating membership
    const acceptToken = inv.data.inviteTokenPreview || 'synthetic-token';
    if (inv.data.inviteTokenPreview) {
      const acc = await reqJson(baseUrl, '/saas/orgs/invitations/accept', {
        method: 'POST',
        headers: { Authorization: `Bearer ${viewerReg.data.accessToken}` },
        body: { token: acceptToken },
      });
      assert.equal(acc.status, 200);
    } else if (invRow) {
      prismaMock._store.saasOrganizationMembership.push({
        id: crypto.randomUUID(),
        organizationId: org0.orgId,
        accountId: viewerReg.data.account.id,
        role: 'VIEWER',
        status: 'ACTIVE',
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    }

    const viewerToken = viewerReg.data.accessToken;
    for (const attempt of [
      {
        url: `/saas/orgs/${org0.orgId}/invitations`,
        body: { email: 'attacker@gmark.io', role: 'OWNER' },
      },
      {
        url: `/saas/orgs/${org0.orgId}/checkout`,
        body: { products: ['ERP', 'CMMS', 'IOT_SCADA'], planTier: 'STANDARD', billingCycle: 'MONTHLY' },
      },
      {
        url: `/saas/orgs/${org0.orgId}/subscriptions/cancel`,
        body: { reason: 'Unauthorized attempt' },
      },
    ]) {
      const blocked = await reqJson(baseUrl, attempt.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${viewerToken}` },
        body: attempt.body,
      });
      assert.equal(blocked.status, 403, `VIEWER must get 403 on ${attempt.url}`);
    }

    // Upgrade ERP-only org (org0) to add CMMS without duplicating organization and keeping ERP working
    const orgCountBefore = prismaMock._store.saasOrganization.length;
    const upCheckout = await reqJson(baseUrl, `/saas/orgs/${org0.orgId}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${org0.token}` },
      body: {
        products: ['ERP', 'CMMS'],
        planTier: 'STANDARD',
        billingCycle: 'MONTHLY',
        currency: 'INR',
      },
    });
    assert.equal(upCheckout.status, 201);
    const upRaw = JSON.stringify({
      eventId: 'evt_matrix_upgrade_nodupe',
      eventType: 'payment.succeeded',
      invoiceId: upCheckout.data.invoice.id,
      checkoutSessionId: upCheckout.data.checkoutSession.id,
      amountPaise: upCheckout.data.invoice.totalPaise,
      currency: upCheckout.data.invoice.currency,
      providerPaymentId: 'pay_matrix_upgrade_nodupe',
    });
    const upHook = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: {
        'x-saas-webhook-signature': crypto
          .createHmac('sha256', webhookSecret)
          .update(upRaw)
          .digest('hex'),
      },
      body: JSON.parse(upRaw),
    });
    assert.equal(upHook.status, 200);
    assert.equal(prismaMock._store.saasOrganization.length, orgCountBefore);

    const launchErpStillOk = await reqJson(baseUrl, '/saas/auth/launch-token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${org0.token}` },
      body: { organizationId: org0.orgId, targetProduct: 'ERP' },
    });
    const launchCmmsNowOk = await reqJson(baseUrl, '/saas/auth/launch-token', {
      method: 'POST',
      headers: { Authorization: `Bearer ${org0.token}` },
      body: { organizationId: org0.orgId, targetProduct: 'CMMS' },
    });
    assert.equal(launchErpStillOk.status, 200);
    assert.equal(launchCmmsNowOk.status, 200);
  } finally {
    process.env = prevEnv;
    try {
      (app.getHttpServer() as any)?.closeAllConnections?.();
    } catch {}
    await app.close();
    try {
      (cmmsServer as any).closeAllConnections?.();
    } catch {}
    await new Promise<void>((resolve) => cmmsServer.close(() => resolve()));
  }
});
