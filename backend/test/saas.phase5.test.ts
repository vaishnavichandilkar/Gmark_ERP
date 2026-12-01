import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory, Reflector } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { GlobalExceptionFilter } from '../src/common/exceptions/global-exception.filter';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { RedisService } from '../src/infrastructure/redis/redis.service';
import { JwtStrategy } from '../src/modules/auth/strategies/jwt.strategy';
import { CmmsClientService } from '../src/modules/integration/cmms-client.service';
import { IntegrationConfigService } from '../src/modules/integration/integration.config';
import {
  INTEGRATION_HEADERS,
  signIntegrationRequest,
} from '../src/modules/integration/integration-security.util';
import { ServiceAuthGuard } from '../src/modules/integration/service-auth.guard';
import { PaymentProviderRegistry } from '../src/modules/saas/payment/payment-provider.registry';
import { SaasAuditService } from '../src/modules/saas/saas-audit.service';
import {
  SaasAuthController,
  SaasInternalController,
} from '../src/modules/saas/saas-auth.controller';
import { SaasAuthService } from '../src/modules/saas/saas-auth.service';
import { SaasBillingController } from '../src/modules/saas/saas-billing.controller';
import { SaasBillingService } from '../src/modules/saas/saas-billing.service';
import { SaasCatalogDbService } from '../src/modules/saas/saas-catalog-db.service';
import { evaluateSubscriptionAccess } from '../src/modules/saas/saas-constants';
import { SaasOrgsController } from '../src/modules/saas/saas-orgs.controller';
import { SaasOrgsService } from '../src/modules/saas/saas-orgs.service';
import { SaasProvisioningService } from '../src/modules/saas/saas-provisioning.service';
import { SaasSubscriptionsController } from '../src/modules/saas/saas-subscriptions.controller';
import { SaasSubscriptionsService } from '../src/modules/saas/saas-subscriptions.service';
import { SaasSuperAdminOpsController } from '../src/modules/saas/saas-superadmin-ops.controller';
import { SaasSuperAdminController } from '../src/modules/saas/saas-superadmin.controller';
import { SaasSuperAdminService } from '../src/modules/saas/saas-superadmin.service';
import { SaasJwtAuthGuard } from '../src/modules/saas/guards/saas-jwt-auth.guard';
import { SaasOrgMemberGuard } from '../src/modules/saas/guards/saas-org-member.guard';
import { SaasPlatformAdminGuard } from '../src/modules/saas/guards/saas-platform-admin.guard';
import { SaasRateLimitGuard } from '../src/modules/saas/guards/saas-rate-limit.guard';
import { createProtectedUploadsMiddleware } from '../src/modules/upload/protected-upload.middleware';
import { UploadController } from '../src/modules/upload/upload.controller';
import { createInMemorySaasPrisma } from './helpers/saas-prisma-mock';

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
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, data: parsed?.data ?? parsed, raw: parsed };
}

function signWebhook(rawBody: string, secret: string) {
  return crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
}

test('Phase 5 Billing Correctness, Reconciliation, Super Admin Governance, Data Retention & Protected Uploads E2E', async () => {
  let cmmsOnline = true;
  let cmmsEntitlementPushes = 0;

  const cmmsServer = http.createServer((req, res) => {
    if (!cmmsOnline) {
      res.statusCode = 503;
      res.end(JSON.stringify({ message: 'CMMS offline' }));
      return;
    }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      res.setHeader('Content-Type', 'application/json');
      if (req.url?.includes('/health')) {
        res.end(JSON.stringify({ status: 'ok' }));
        return;
      }
      if (req.url?.includes('/integration/internal/saas/provision')) {
        res.end(
          JSON.stringify({
            companyAdminId: 910,
            registrationId: 510,
            reused: false,
          }),
        );
        return;
      }
      if (req.url?.includes('/integration/internal/saas/entitlements')) {
        cmmsEntitlementPushes += 1;
        res.end(JSON.stringify({ synced: true }));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ message: 'Not found' }));
    });
  });

  await new Promise<void>((resolve) => cmmsServer.listen(0, '127.0.0.1', resolve));
  const cmmsPort = (cmmsServer.address() as any).port;

  const uploadsTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gmark-phase5-uploads-'));
  const sampleFile = path.join(uploadsTempDir, 'invoice-copy.txt');
  fs.writeFileSync(sampleFile, 'CONFIDENTIAL_GMARK_DOC', 'utf8');

  const prevEnv = { ...process.env };
  const webhookSecret = 'phase5_webhook_hmac_secret_key_32chars';

  process.env.NODE_ENV = 'test';
  process.env.DISABLE_SAAS_RATE_LIMIT = 'true';
  process.env.SKIP_SAAS_CATALOG_SEED = 'true';
  process.env.JWT_SECRET = 'phase5-erp-jwt-secret-key-32chars!!';
  process.env.JWT_REFRESH_SECRET = 'phase5-erp-refresh-secret-key-32ch';
  process.env.SAAS_JWT_SECRET = 'phase5-saas-jwt-secret-key-32chars!';
  process.env.SAAS_JWT_REFRESH_SECRET = 'phase5-saas-refresh-secret-32chars!';
  process.env.SAAS_LAUNCH_SECRET = 'phase5-saas-launch-secret-32chars!!';
  process.env.UPLOAD_SIGNING_SECRET = 'phase5-upload-signing-secret-32chars!';
  process.env.SAAS_PAYMENT_PROVIDER = 'hmac_gateway';
  process.env.SAAS_PAYMENT_KEY_ID = 'rzp_test_phase5';
  process.env.SAAS_PAYMENT_KEY_SECRET = 'rzp_secret_phase5';
  process.env.SAAS_PAYMENT_WEBHOOK_SECRET = webhookSecret;
  process.env.INTEGRATION_SERVICE_SECRET = 'phase5-internal-hmac-secret-32chars';
  process.env.INTEGRATION_ENABLED = 'true';
  process.env.CMMS_BASE_URL = `http://127.0.0.1:${cmmsPort}`;
  process.env.SAAS_EXPOSE_DEV_TOKENS = 'false';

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
      JwtModule.register({ secret: process.env.JWT_SECRET }),
    ],
    controllers: [
      SaasAuthController,
      SaasInternalController,
      SaasOrgsController,
      SaasSubscriptionsController,
      SaasBillingController,
      SaasSuperAdminController,
      SaasSuperAdminOpsController,
      UploadController,
    ],
    providers: [
      Reflector,
      { provide: PrismaService, useValue: prismaMock },
      { provide: RedisService, useValue: redisMock },
      JwtStrategy,
      JwtAuthGuard,
      IntegrationConfigService,
      ServiceAuthGuard,
      CmmsClientService,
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
  class Phase5TestModule {}

  const app = await NestFactory.create(Phase5TestModule, { logger: false });
  app.use('/uploads', createProtectedUploadsMiddleware({ uploadsRoot: uploadsTempDir }));
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());
  await app.listen(0);

  const port = (app.getHttpServer().address() as any).port;
  const origin = `http://127.0.0.1:${port}`;
  const baseUrl = `${origin}/api/v1`;

  try {
    // Seed DB catalog (products, plans, trialConfig)
    const catalogDb = app.get(SaasCatalogDbService);
    await catalogDb.ensureCatalogSeeded();

    // 1. Register Customer Owner + Platform Super Admin (plus check no dev token leakage when SAAS_EXPOSE_DEV_TOKENS=false!)
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const custReg = await reqJson(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'customer.owner@gmark.io',
        password: 'Password#1234',
        fullName: 'Customer Owner',
        organizationName: 'Acme Precision Works',
      },
    });
    assert.equal(custReg.status, 201);
    assert.equal(custReg.data.verificationTokenPreview, undefined);

    const forgotRes = await reqJson(baseUrl, '/saas/auth/forgot-password', {
      method: 'POST',
      body: { email: 'customer.owner@gmark.io' },
    });
    assert.equal(forgotRes.status, 200);
    assert.equal(forgotRes.data.resetTokenPreview, undefined);
    process.env.NODE_ENV = prevNodeEnv || 'test';

    const customerToken = custReg.data.accessToken;
    const orgId = custReg.data.activeOrganizationId;

    // Seed an existing ERP user row for org owner to verify customer business data preservation on downgrade/cancel/expiry
    const seededErpUser = await prismaMock.user.create({
      data: {
        email: 'customer.owner@gmark.io',
        username: 'acme_erp_owner',
        password: 'hashed',
        role: 'SELLER',
        isActive: true,
        businessName: 'Acme Precision Works',
      },
    });

    // Register Platform Super Admin account and promote in control plane
    const opsReg = await reqJson(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'platform.ops@gmark.io',
        password: 'Password#1234',
        fullName: 'Platform Operator',
        organizationName: 'Gmark Ops Internal',
      },
    });
    assert.equal(opsReg.status, 201);
    const opsAcc = prismaMock._store.saasAccount.find((a: any) => a.email === 'platform.ops@gmark.io');
    opsAcc.isPlatformSuperAdmin = true;
    const opsLogin = await reqJson(baseUrl, '/saas/auth/login', {
      method: 'POST',
      body: { email: 'platform.ops@gmark.io', password: 'Password#1234' },
    });
    assert.equal(opsLogin.status, 200);
    const superAdminToken = opsLogin.data.accessToken;

    // 2. Super Admin Portal strict RBAC separation: regular customer org OWNER must receive 403
    for (const p of [
      '/saas/superadmin/overview',
      '/saas/superadmin/organizations/search',
      '/saas/superadmin/catalog',
      '/saas/superadmin/payments',
      '/saas/superadmin/audit-logs',
    ]) {
      const denied = await reqJson(baseUrl, p, {
        headers: { Authorization: `Bearer ${customerToken}` },
      });
      assert.equal(denied.status, 403, `Customer must get 403 on ${p}`);
    }

    // 3. Checkout + Failed Payment Webhook -> invoice remains OPEN, tx FAILED, no entitlement
    const co1 = await reqJson(baseUrl, `/saas/orgs/${orgId}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: {
        products: ['ERP', 'CMMS'],
        planTier: 'STANDARD',
        billingCycle: 'MONTHLY',
        currency: 'INR',
      },
    });
    assert.equal(co1.status, 201);
    const inv1 = co1.data.invoice;
    const cs1 = co1.data.checkoutSession;

    const failedBody = JSON.stringify({
      eventId: 'evt_fail_1',
      eventType: 'payment.failed',
      invoiceId: inv1.id,
      checkoutSessionId: cs1.id,
      amountPaise: inv1.totalPaise,
      currency: inv1.currency,
      providerPaymentId: 'pay_fail_1',
      failureReason: 'Insufficient funds',
    });
    const failRes = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': signWebhook(failedBody, webhookSecret) },
      body: JSON.parse(failedBody),
    });
    assert.equal(failRes.status, 200);
    assert.equal(failRes.data.status, 'FAILED');

    const entsBeforePay = await reqJson(baseUrl, `/saas/orgs/${orgId}/subscriptions/entitlements`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(Object.values(entsBeforePay.data.products).every((p: any) => !p.isEnabled), true);

    // 4. Failed provisioning AFTER successful payment webhook (CMMS offline at activation) -> paid subscription activates & job queues RETRY_SCHEDULED; later recovered by Super Admin retry!
    cmmsOnline = false;
    const successBody = JSON.stringify({
      eventId: 'evt_ok_1',
      eventType: 'payment.succeeded',
      invoiceId: inv1.id,
      checkoutSessionId: cs1.id,
      amountPaise: inv1.totalPaise,
      currency: inv1.currency,
      providerPaymentId: 'pay_ok_1',
    });
    const okRes = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': signWebhook(successBody, webhookSecret) },
      body: JSON.parse(successBody),
    });
    assert.equal(okRes.status, 200);
    assert.equal(okRes.data.status, 'ACTIVE');

    // Duplicate webhook is idempotent
    const dupRes = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': signWebhook(successBody, webhookSecret) },
      body: JSON.parse(successBody),
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.data.duplicate, true);

    // Confirm CMMS provisioning job is RETRY_SCHEDULED while ERP provisioned
    const jobsRes = await reqJson(baseUrl, `/saas/superadmin/provisioning-jobs?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(jobsRes.status, 200);
    const cmmsJob = jobsRes.data.provisioningJobs.find((j: any) => j.targetService === 'CMMS_SERVICE');
    assert.ok(cmmsJob);
    assert.equal(cmmsJob.status, 'RETRY_SCHEDULED');

    // CMMS recovers -> Super Admin retries failed provisioning job -> SUCCEEDED
    cmmsOnline = true;
    const retryRes = await reqJson(
      baseUrl,
      `/saas/superadmin/provisioning-jobs/${cmmsJob.id}/retry`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${superAdminToken}` },
      },
    );
    assert.equal(retryRes.status, 201);
    assert.equal(retryRes.data.execution.results.CMMS_IOT.status, 'SUCCEEDED');
    const jobsAfterRetry = await reqJson(baseUrl, `/saas/superadmin/provisioning-jobs?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    const cmmsJobAfter = jobsAfterRetry.data.provisioningJobs.find((j: any) => j.id === cmmsJob.id);
    assert.equal(cmmsJobAfter.status, 'SUCCEEDED');

    // 5. Upgrade via IOT_SCADA checkout + webhook -> all 3 active
    const coUpgrade = await reqJson(baseUrl, `/saas/orgs/${orgId}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: {
        products: ['ERP', 'CMMS', 'IOT_SCADA'],
        planTier: 'STANDARD',
        billingCycle: 'MONTHLY',
        currency: 'INR',
      },
    });
    assert.equal(coUpgrade.status, 201);
    const upBody = JSON.stringify({
      eventId: 'evt_ok_upgrade',
      eventType: 'payment.succeeded',
      invoiceId: coUpgrade.data.invoice.id,
      checkoutSessionId: coUpgrade.data.checkoutSession.id,
      amountPaise: coUpgrade.data.invoice.totalPaise,
      currency: coUpgrade.data.invoice.currency,
      providerPaymentId: 'pay_ok_upgrade',
    });
    const upRes = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': signWebhook(upBody, webhookSecret) },
      body: JSON.parse(upBody),
    });
    assert.equal(upRes.status, 200);

    // 6. Downgrade (remove IOT_SCADA) -> revokes IOT_SCADA, keeps ERP+CMMS, pushes sync, preserves ERP User data!
    const pushesBefore = cmmsEntitlementPushes;
    const downRes = await reqJson(baseUrl, `/saas/orgs/${orgId}/subscriptions/downgrade`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: { removeProducts: ['IOT_SCADA'], reason: 'Plant monitoring completed' },
    });
    assert.equal(downRes.status, 200);
    assert.equal(downRes.data.status, 'PRODUCTS_DOWNGRADED');
    assert.equal(downRes.data.dataRetained, true);
    assert.deepEqual(downRes.data.remainingProducts, ['ERP', 'CMMS']);
    assert.ok(cmmsEntitlementPushes > pushesBefore);
    assert.equal(prismaMock._store.user.length, 1);

    // 7. Delayed webhook against EXPIRED checkout session -> REQUIRES_RECONCILIATION, then Super Admin resolves with ACTIVATE_IF_PAID
    const coDelayed = await reqJson(baseUrl, `/saas/orgs/${orgId}/checkout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: {
        products: ['ERP', 'CMMS', 'IOT_SCADA'],
        planTier: 'STANDARD',
        billingCycle: 'ANNUAL',
        currency: 'INR',
      },
    });
    assert.equal(coDelayed.status, 201);
    const csRow = prismaMock._store.saasCheckoutSession.find(
      (c: any) => c.id === coDelayed.data.checkoutSession.id,
    );
    csRow.expiresAt = new Date(Date.now() - 60_000); // expired before webhook landed

    const delayedBody = JSON.stringify({
      eventId: 'evt_delayed_1',
      eventType: 'payment.succeeded',
      invoiceId: coDelayed.data.invoice.id,
      checkoutSessionId: coDelayed.data.checkoutSession.id,
      amountPaise: coDelayed.data.invoice.totalPaise,
      currency: coDelayed.data.invoice.currency,
      providerPaymentId: 'pay_delayed_1',
    });
    const delayedRes = await reqJson(baseUrl, '/saas/webhooks/payments/hmac_gateway', {
      method: 'POST',
      headers: { 'x-saas-webhook-signature': signWebhook(delayedBody, webhookSecret) },
      body: JSON.parse(delayedBody),
    });
    assert.equal(delayedRes.status, 200);
    assert.equal(delayedRes.data.status, 'REQUIRES_RECONCILIATION');

    const paymentsAdmin = await reqJson(baseUrl, '/saas/superadmin/payments', {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(paymentsAdmin.status, 200);
    assert.ok(paymentsAdmin.data.reconciliationAlerts.length >= 1);
    const alertEvt = paymentsAdmin.data.webhookEvents.find(
      (w: any) => w.externalEventId === 'evt_delayed_1',
    );
    assert.equal(alertEvt.processingStatus, 'REQUIRES_RECONCILIATION');

    const recRes = await reqJson(
      baseUrl,
      `/saas/superadmin/payments/webhooks/${alertEvt.id}/reconcile`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: { resolution: 'ACTIVATE_IF_PAID', note: 'Bank settlement confirmed' },
      },
    );
    assert.equal(recRes.status, 200);
    assert.equal(recRes.data.processingStatus, 'RECONCILED_ACTIVATED');

    // 8. Super Admin Operations: Search orgs, update catalog product & plan, suspend & reactivate with audit, inspect overview & audit logs
    const searchRes = await reqJson(
      baseUrl,
      '/saas/superadmin/organizations/search?search=Acme&productCode=ERP',
      { headers: { Authorization: `Bearer ${superAdminToken}` } },
    );
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.data.total, 1);

    const updProd = await reqJson(baseUrl, '/saas/superadmin/catalog/products/ERP', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      body: { monthlyPricePaise: 549900 },
    });
    assert.equal(updProd.status, 200);
    assert.equal(updProd.data.product.monthlyPricePaise, 549900);

    const updPlan = await reqJson(baseUrl, '/saas/superadmin/catalog/plans/ERP_CMMS_STANDARD', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${superAdminToken}` },
      body: { bundleDiscountPct: 12 },
    });
    assert.equal(updPlan.status, 200);
    assert.equal(updPlan.data.plan.bundleDiscountPct, 12);

    const suspendRes = await reqJson(
      baseUrl,
      `/saas/superadmin/organizations/${orgId}/subscription-status`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: { status: 'SUSPENDED', reason: 'Chargeback hold investigation' },
      },
    );
    assert.equal(suspendRes.status, 200);
    assert.equal(suspendRes.data.subscription.status, 'SUSPENDED');
    assert.equal(prismaMock._store.user.length, 1); // Business data NEVER deleted on suspend

    const reactivateRes = await reqJson(
      baseUrl,
      `/saas/superadmin/organizations/${orgId}/subscription-status`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${superAdminToken}` },
        body: { status: 'ACTIVE', reason: 'Chargeback hold cleared' },
      },
    );
    assert.equal(reactivateRes.status, 200);
    assert.equal(reactivateRes.data.subscription.status, 'ACTIVE');

    // 9. Cancellation (period-end preserves remaining access while retaining data)
    const cancelPeriodEnd = await reqJson(baseUrl, `/saas/orgs/${orgId}/subscriptions/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customerToken}` },
      body: { cancelAtPeriodEnd: true, reason: 'Scheduled wind-down' },
    });
    assert.equal(cancelPeriodEnd.status, 200);
    assert.equal(cancelPeriodEnd.data.accessEvaluation.accessAllowed, true);
    assert.equal(cancelPeriodEnd.data.accessEvaluation.readOnlyWarning, true);
    assert.equal(prismaMock._store.user.length, 1);

    const overviewRes = await reqJson(baseUrl, '/saas/superadmin/overview', {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(overviewRes.status, 200);
    assert.equal(overviewRes.data.status, 'HEALTHY');
    assert.equal(overviewRes.data.dependencies.postgres.status, 'UP');

    const logsRes = await reqJson(baseUrl, `/saas/superadmin/audit-logs?organizationId=${orgId}`, {
      headers: { Authorization: `Bearer ${superAdminToken}` },
    });
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.auditLogs.some((l: any) => l.action === 'SAAS_PRODUCTS_DOWNGRADED'));

    // 10. Lifecycle access policy verification: Expired trial & Past-due grace window
    const now = new Date();
    const expiredTrial = evaluateSubscriptionAccess(
      { status: 'TRIAL', trialEndsAt: new Date(now.getTime() - 1000) },
      now,
    );
    assert.equal(expiredTrial.accessAllowed, false);
    assert.equal(expiredTrial.effectiveAccessStatus, 'EXPIRED');

    const pastDueWithinGrace = evaluateSubscriptionAccess(
      { status: 'PAST_DUE', graceEndsAt: new Date(now.getTime() + 86_400_000) },
      now,
    );
    assert.equal(pastDueWithinGrace.accessAllowed, true);
    assert.equal(pastDueWithinGrace.readOnlyWarning, true);

    const pastDueExpiredGrace = evaluateSubscriptionAccess(
      { status: 'PAST_DUE', graceEndsAt: new Date(now.getTime() - 1000) },
      now,
    );
    assert.equal(pastDueExpiredGrace.accessAllowed, false);
    assert.equal(pastDueExpiredGrace.effectiveAccessStatus, 'SUSPENDED');

    // 11. Protected /uploads middleware & signed URL security
    const anonUpload = await fetch(`${origin}/uploads/invoice-copy.txt`);
    assert.equal(anonUpload.status, 401);

    const traversalRes = await fetch(`${origin}/uploads/..%2fpackage.json`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(traversalRes.status, 403);

    const bearerUpload = await fetch(`${origin}/uploads/invoice-copy.txt`, {
      headers: { Authorization: `Bearer ${customerToken}` },
    });
    assert.equal(bearerUpload.status, 200);
    assert.equal(await bearerUpload.text(), 'CONFIDENTIAL_GMARK_DOC');
    assert.equal(bearerUpload.headers.get('x-content-type-options'), 'nosniff');

    const uploadJti = crypto.randomUUID();
    await prismaMock.session.create({
      data: {
        userId: seededErpUser.id,
        userType: 'SELLER',
        jti: uploadJti,
        refreshTokenHash: 'hash',
        isRevoked: false,
        expiresAt: new Date(Date.now() + 3600_000),
      },
    });
    const jwtSvc = app.get(JwtService);
    const erpJwt = jwtSvc.sign({
      sub: seededErpUser.id,
      username: seededErpUser.username,
      role: 'SELLER',
      jti: uploadJti,
    });
    const signedRes = await reqJson(baseUrl, '/upload/signed-url?path=invoice-copy.txt', {
      headers: { Authorization: `Bearer ${erpJwt}` },
    });
    assert.equal(signedRes.status, 200);
    const signedFetch = await fetch(`${origin}${signedRes.data.url}`);
    assert.equal(signedFetch.status, 200);
    assert.equal(await signedFetch.text(), 'CONFIDENTIAL_GMARK_DOC');

    // 12. Internal HMAC contract: direct SaaS credential verification for CMMS/IoT product login
    const credsPath = '/api/v1/saas/internal/verify-credentials';
    const unsignedCreds = await reqJson(baseUrl, '/saas/internal/verify-credentials', {
      method: 'POST',
      body: { email: 'customer.owner@gmark.io', password: 'Password#1234' },
    });
    assert.equal(unsignedCreds.status, 401);

    const signHmacHeaders = (body: Record<string, any>) => {
      const ts = String(Date.now());
      return {
        [INTEGRATION_HEADERS.SERVICE]: 'gmark-iot',
        [INTEGRATION_HEADERS.TIMESTAMP]: ts,
        [INTEGRATION_HEADERS.SIGNATURE]: signIntegrationRequest({
          secret: process.env.INTEGRATION_SERVICE_SECRET!,
          timestamp: ts,
          method: 'POST',
          path: credsPath,
          body,
        }),
      };
    };

    const badPassBody = { email: 'customer.owner@gmark.io', password: 'WrongPassword#999' };
    const badPassRes = await reqJson(baseUrl, '/saas/internal/verify-credentials', {
      method: 'POST',
      headers: signHmacHeaders(badPassBody),
      body: badPassBody,
    });
    assert.equal(badPassRes.status, 401);

    const erpOnlyReg = await reqJson(baseUrl, '/saas/auth/register', {
      method: 'POST',
      body: {
        email: 'erp-only@gmark.io',
        password: 'Password#1234',
        fullName: 'ERP Only Owner',
        organizationName: 'ERP Only Corp',
      },
    });
    assert.equal(erpOnlyReg.status, 201);

    const erpOnlyTrial = await reqJson(
      baseUrl,
      `/saas/orgs/${erpOnlyReg.data.activeOrganizationId}/subscriptions/trial`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${erpOnlyReg.data.accessToken}` },
        body: { products: ['ERP'] },
      },
    );
    assert.equal(erpOnlyTrial.status, 201);

    const erpOnlyVerifyBody = { email: 'erp-only@gmark.io', password: 'Password#1234' };
    const erpOnlyVerifyRes = await reqJson(baseUrl, '/saas/internal/verify-credentials', {
      method: 'POST',
      headers: signHmacHeaders(erpOnlyVerifyBody),
      body: erpOnlyVerifyBody,
    });
    assert.equal(erpOnlyVerifyRes.status, 403);

    const validCmmsVerifyBody = { email: 'customer.owner@gmark.io', password: 'Password#1234' };
    const validCmmsVerifyRes = await reqJson(baseUrl, '/saas/internal/verify-credentials', {
      method: 'POST',
      headers: signHmacHeaders(validCmmsVerifyBody),
      body: validCmmsVerifyBody,
    });
    assert.equal(validCmmsVerifyRes.status, 200);
    assert.equal(validCmmsVerifyRes.data.account.email, 'customer.owner@gmark.io');
    assert.equal(validCmmsVerifyRes.data.entitlements.cmmsEnabled, true);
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
    fs.rmSync(uploadsTempDir, { recursive: true, force: true });
  }
});

test('Phase 5 Production Guards: SaasRateLimitGuard refuses DISABLE_SAAS_RATE_LIMIT bypass in production', async () => {
  const prevEnv = { ...process.env };
  process.env.NODE_ENV = 'production';
  process.env.DISABLE_SAAS_RATE_LIMIT = 'true';

  const reflector = new Reflector();
  const guard = new SaasRateLimitGuard(reflector, { getClient: () => null } as any);
  const originalGet = reflector.getAllAndOverride;
  reflector.getAllAndOverride = () => ({ keyPrefix: 'auth_login', limit: 1, windowSeconds: 60 });

  const ctx: any = {
    getHandler: () => () => {},
    getClass: () => class {},
    switchToHttp: () => ({
      getRequest: () => ({ headers: {}, ip: '10.10.0.5' }),
    }),
  };

  try {
    assert.equal(await guard.canActivate(ctx), true);
    await assert.rejects(() => guard.canActivate(ctx), /Rate limit exceeded/);
  } finally {
    reflector.getAllAndOverride = originalGet;
    process.env = prevEnv;
  }
});
