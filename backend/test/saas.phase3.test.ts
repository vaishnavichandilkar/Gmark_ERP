import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { GlobalExceptionFilter } from '../src/common/exceptions/global-exception.filter';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { RedisService } from '../src/infrastructure/redis/redis.service';
import { CmmsClientService } from '../src/modules/integration/cmms-client.service';
import { IntegrationConfigService } from '../src/modules/integration/integration.config';
import { ServiceAuthGuard } from '../src/modules/integration/service-auth.guard';
import { PaymentProviderRegistry } from '../src/modules/saas/payment/payment-provider.registry';
import { SaasAuditService } from '../src/modules/saas/saas-audit.service';
import { SaasAuthController, SaasInternalController } from '../src/modules/saas/saas-auth.controller';
import { SaasAuthService } from '../src/modules/saas/saas-auth.service';
import { SaasBillingController } from '../src/modules/saas/saas-billing.controller';
import { SaasBillingService } from '../src/modules/saas/saas-billing.service';
import { SaasCatalogDbService } from '../src/modules/saas/saas-catalog-db.service';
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
import { SaasController } from '../src/modules/saas/saas.controller';
import { SaasService } from '../src/modules/saas/saas.service';
import { createInMemorySaasPrisma } from './helpers/saas-prisma-mock';

async function jsonReq(baseUrl: string, path: string, opts: { method?: string; body?: any; headers?: Record<string, string> } = {}) {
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

test('Phase 3 SaaS Control Plane HTTP E2E: Auth, Multi-Org Switching, Role Hierarchy, Trials, Signed Webhooks & SuperAdmin', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'test';
  process.env.DISABLE_SAAS_RATE_LIMIT = 'true';
  process.env.SKIP_SAAS_CATALOG_SEED = 'true';
  process.env.SAAS_JWT_SECRET = 'phase3-test-saas-access-secret-key';
  process.env.SAAS_JWT_REFRESH_SECRET = 'phase3-test-saas-refresh-secret-key';
  process.env.SAAS_PAYMENT_PROVIDER = 'hmac_gateway';
  process.env.SAAS_PAYMENT_KEY_ID = 'rzp_test_phase3';
  process.env.SAAS_PAYMENT_KEY_SECRET = 'rzp_test_secret_phase3';
  process.env.SAAS_PAYMENT_WEBHOOK_SECRET = 'phase3_webhook_hmac_secret_key!!';
  process.env.INTEGRATION_SERVICE_SECRET = 'phase3-internal-hmac-secret-32chars!';
  process.env.INTEGRATION_ENABLED = 'false';

  const prismaMock = createInMemorySaasPrisma();
  const redisMock: any = {
    getClient: () => null,
    getSession: async () => null,
    setSession: async () => {},
    revokeSession: async () => {},
  };

  @Module({
    imports: [
      ConfigModule.forRoot({ isGlobal: true }),
      JwtModule.register({ secret: process.env.SAAS_JWT_SECRET }),
    ],
    controllers: [
      SaasController,
      SaasAuthController,
      SaasInternalController,
      SaasOrgsController,
      SaasSubscriptionsController,
      SaasBillingController,
      SaasSuperAdminController,
    ],
    providers: [
      { provide: PrismaService, useValue: prismaMock },
      { provide: RedisService, useValue: redisMock },
      IntegrationConfigService,
      CmmsClientService,
      ServiceAuthGuard,
      SaasService,
      SaasAuditService,
      SaasCatalogDbService,
      PaymentProviderRegistry,
      SaasJwtAuthGuard,
      SaasOrgMemberGuard,
      SaasPlatformAdminGuard,
      SaasRateLimitGuard,
      SaasProvisioningService,
      SaasAuthService,
      SaasOrgsService,
      SaasSubscriptionsService,
      SaasBillingService,
      SaasSuperAdminService,
    ],
  })
  class Phase3TestModule {}

  const app = await NestFactory.create(Phase3TestModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.listen(0);
  const address: any = app.getHttpServer().address();
  const baseUrl = `http://127.0.0.1:${address.port}/api/v1`;

  try {
    // 1. Register SaaS user WITHOUT phone number (email + password only) & initial org
    const reg = await jsonReq(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'owner@acmeplants.com',
        password: 'StrongPassword#2026',
        fullName: 'Aarav Mehta',
        organizationName: 'Acme Plant One',
      },
    });
    assert.equal(reg.status, 201);
    assert.ok(reg.data.accessToken);
    assert.ok(reg.data.refreshToken);
    const orgA = reg.data.activeOrganizationId;
    assert.ok(orgA);

    // Verify email cleanly
    const verifyRes = await jsonReq(baseUrl, '/saas/auth/verify-email', {
      method: 'POST',
      body: { token: reg.data.verificationTokenPreview },
    });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.emailVerified, true);

    // 2. Refresh token rotation
    const refRes = await jsonReq(baseUrl, '/saas/auth/refresh', {
      method: 'POST',
      body: { refreshToken: reg.data.refreshToken },
    });
    assert.equal(refRes.status, 200);
    const ownerToken = refRes.data.accessToken;

    // 3. Create second organization Org B + verify independent switching & product entitlements
    const createOrgB = await jsonReq(baseUrl, '/saas/orgs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { name: 'Acme IoT Plant Two' },
    });
    assert.equal(createOrgB.status, 201);
    const orgB = createOrgB.data.organization.id;

    const trialA = await jsonReq(baseUrl, `/saas/orgs/${orgA}/subscriptions/trial`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { products: ['ERP', 'CMMS'] },
    });
    assert.equal(trialA.status, 201);

    const trialB = await jsonReq(baseUrl, `/saas/orgs/${orgB}/subscriptions/trial`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { products: ['CMMS', 'IOT_SCADA'] },
    });
    assert.equal(trialB.status, 201);

    const entA = await jsonReq(baseUrl, `/saas/orgs/${orgA}/subscriptions/entitlements`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    const entB = await jsonReq(baseUrl, `/saas/orgs/${orgB}/subscriptions/entitlements`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(entA.data.products.ERP.isEnabled, true);
    assert.equal(entA.data.products.CMMS.isEnabled, true);
    assert.equal(entA.data.products.IOT_SCADA.isEnabled, false);
    assert.equal(entB.data.products.ERP.isEnabled, false);
    assert.equal(entB.data.products.CMMS.isEnabled, true);
    assert.equal(entB.data.products.IOT_SCADA.isEnabled, true);

    // Switch organization context cleanly
    const sw = await jsonReq(baseUrl, '/saas/auth/switch-org', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: { targetOrganizationId: orgB },
    });
    assert.equal(sw.status, 200);
    assert.equal(sw.data.activeOrganizationId, orgB);

    // 4. Paid upgrade checkout NEVER grants IOT_SCADA on Org A before verified webhook settlement!
    const chk = await jsonReq(baseUrl, `/saas/orgs/${orgA}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: {
        products: ['ERP', 'CMMS', 'IOT_SCADA'],
        planTier: 'STANDARD',
        billingCycle: 'MONTHLY',
        currency: 'INR',
        idempotencyKey: 'phase3-idem-1',
      },
    });
    assert.equal(chk.status, 201);
    assert.equal(chk.data.entitlementsActivated, false);

    const entABeforeWebhook = await jsonReq(baseUrl, `/saas/orgs/${orgA}/subscriptions/entitlements`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(entABeforeWebhook.data.products.IOT_SCADA.isEnabled, false);

    // Forged webhook fails signature validation
    const forgedWebhook = await jsonReq(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': 'invalid_sig' },
      body: {
        eventId: 'evt_forged',
        eventType: 'payment.succeeded',
        providerPaymentId: 'pay_1',
        checkoutSessionId: chk.data.checkoutSession.id,
        invoiceId: chk.data.invoice.id,
        amountPaise: chk.data.invoice.totalPaise,
        currency: 'INR',
      },
    });
    assert.equal(forgedWebhook.status, 401);

    // Valid HMAC webhook activates ERP + CMMS + IOT_SCADA cleanly and is replay-idempotent
    const webhookBody = {
      eventId: 'evt_valid_phase3_1',
      eventType: 'payment.succeeded',
      providerPaymentId: 'pay_real_1',
      checkoutSessionId: chk.data.checkoutSession.id,
      invoiceId: chk.data.invoice.id,
      amountPaise: chk.data.invoice.totalPaise,
      currency: 'INR',
    };
    const validSig = crypto
      .createHmac('sha256', process.env.SAAS_PAYMENT_WEBHOOK_SECRET!)
      .update(JSON.stringify(webhookBody))
      .digest('hex');

    const okWebhook = await jsonReq(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': validSig },
      body: webhookBody,
    });
    assert.equal(okWebhook.status, 200);
    assert.equal(okWebhook.data.status, 'ACTIVE');

    const dupWebhook = await jsonReq(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': validSig },
      body: webhookBody,
    });
    assert.equal(dupWebhook.status, 200);
    assert.equal(dupWebhook.data.duplicate, true);

    const entAAfterWebhook = await jsonReq(baseUrl, `/saas/orgs/${orgA}/subscriptions/entitlements`, {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(entAAfterWebhook.data.products.IOT_SCADA.isEnabled, true);
    assert.equal(entAAfterWebhook.data.subscriptionStatus, 'ACTIVE');

    // 5. Customer org OWNER cannot access Super Admin endpoints (403 Forbidden)
    const deniedSuper = await jsonReq(baseUrl, '/saas/superadmin/organizations', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    assert.equal(deniedSuper.status, 403);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    await app.close();
  }
});
