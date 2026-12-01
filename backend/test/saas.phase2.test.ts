import 'reflect-metadata';
import { test } from 'node:test';
import * as assert from 'node:assert/strict';
import * as http from 'node:http';
import { Module, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { GlobalExceptionFilter } from '../src/common/exceptions/global-exception.filter';
import { ResponseInterceptor } from '../src/common/interceptors/response.interceptor';
import { SAAS_CATALOG_CONFIG } from '../src/modules/saas/saas-catalog.config';
import { SaasController } from '../src/modules/saas/saas.controller';
import { SaasService } from '../src/modules/saas/saas.service';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true })],
  controllers: [SaasController],
  providers: [SaasService],
})
class Phase2SaasHttpTestModule {}

async function requestJson(baseUrl: string, path: string, method = 'GET', body?: unknown) {
  const payload = body !== undefined ? JSON.stringify(body) : undefined;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(payload ? { 'Content-Type': 'application/json' } : {}),
    },
    body: payload,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

test('Phase 2 SaaS Public API: catalog, 7 combinations, anti-tamper quote, signed checkout session, and honest registration intent', async () => {
  process.env.SAAS_CHECKOUT_SECRET = 'phase2-test-checkout-hmac-secret';

  const app = await NestFactory.create(Phase2SaasHttpTestModule, { logger: false });
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );
  app.useGlobalInterceptors(new ResponseInterceptor());
  app.useGlobalFilters(new GlobalExceptionFilter());

  const server = (await app.listen(0)) as http.Server;
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Central catalog endpoint
    const catalogRes = await requestJson(baseUrl, '/api/v1/saas/public/catalog');
    assert.equal(catalogRes.status, 200);
    assert.equal(catalogRes.json.data.source, 'backend');
    assert.equal(Object.keys(catalogRes.json.data.catalog.combinations).length, 7);

    // 2. All 7 combinations calculate correctly on server
    const all7 = [
      { products: ['ERP'], expectedCode: 'ERP', discount: 0 },
      { products: ['CMMS'], expectedCode: 'CMMS', discount: 0 },
      { products: ['IOT_SCADA'], expectedCode: 'IOT_SCADA', discount: 0 },
      { products: ['ERP', 'CMMS'], expectedCode: 'ERP_CMMS', discount: 10 },
      { products: ['ERP', 'IOT_SCADA'], expectedCode: 'ERP_IOT', discount: 10 },
      { products: ['CMMS', 'IOT_SCADA'], expectedCode: 'CMMS_IOT', discount: 10 },
      { products: ['ERP', 'CMMS', 'IOT_SCADA'], expectedCode: 'ERP_CMMS_IOT', discount: 18 },
    ];

    for (const c of all7) {
      const qRes = await requestJson(baseUrl, '/api/v1/saas/public/quote', 'POST', {
        products: c.products,
        planTier: 'STANDARD',
        billingCycle: 'MONTHLY',
        currency: 'INR',
      });
      assert.equal(qRes.status, 201);
      assert.equal(qRes.json.data.quote.combination.code, c.expectedCode);
      assert.equal(qRes.json.data.quote.bundleDiscountPct, c.discount);
    }

    // 3. Client-provided price or discount fields MUST be rejected
    const tamperRes = await requestJson(baseUrl, '/api/v1/saas/public/quote', 'POST', {
      products: ['ERP', 'CMMS'],
      price: 1,
      discount: 99,
    });
    assert.equal(tamperRes.status, 400);

    // 4. Add-on parent validation enforced server-side
    const invalidAddonRes = await requestJson(baseUrl, '/api/v1/saas/public/quote', 'POST', {
      products: ['CMMS'],
      addonCodes: ['ERP_FINANCE_VOUCHERS'],
    });
    assert.equal(invalidAddonRes.status, 400);

    // 5. Checkout session signing & tamper rejection
    const sessionRes = await requestJson(
      baseUrl,
      '/api/v1/saas/public/checkout-sessions',
      'POST',
      {
        products: ['ERP', 'CMMS', 'IOT_SCADA'],
        planTier: 'STANDARD',
        billingCycle: 'ANNUAL',
        addonCodes: ['ERP_FINANCE_VOUCHERS'],
        intent: 'buy',
      },
    );
    assert.equal(sessionRes.status, 201);
    const { sessionId, token, quote } = sessionRes.json.data;
    assert.ok(sessionId.startsWith('chk_'));
    assert.equal(quote.combination.code, 'ERP_CMMS_IOT');
    assert.equal(quote.bundleDiscountPct, SAAS_CATALOG_CONFIG.combinations.ERP_CMMS_IOT.bundleDiscountPct);

    const fetchSessionRes = await requestJson(
      baseUrl,
      `/api/v1/saas/public/checkout-sessions/${sessionId}?token=${encodeURIComponent(token)}`,
    );
    assert.equal(fetchSessionRes.status, 200);
    assert.equal(fetchSessionRes.json.data.quote.total, quote.total);

    const tamperedTokenRes = await requestJson(
      baseUrl,
      `/api/v1/saas/public/checkout-sessions/${sessionId}?token=${encodeURIComponent(`${token}tampered`)}`,
    );
    assert.equal(tamperedTokenRes.status, 401);

    // 6. Registration intent validates without faking payment or tenant creation
    const intentRes = await requestJson(baseUrl, '/api/v1/saas/public/register-intent', 'POST', {
      companyName: 'Apex Industrial Works',
      fullName: 'Rohan Kulkarni',
      workEmail: 'rohan@apexworks.in',
      phone: '+91 9876543210',
      products: ['ERP'],
      checkoutToken: token,
      intent: 'buy',
    });
    assert.equal(intentRes.status, 201);
    assert.equal(intentRes.json.data.paymentCaptured, false);
    assert.equal(intentRes.json.data.provisioned, false);
    assert.equal(intentRes.json.data.validatedQuote.combination.code, 'ERP_CMMS_IOT');

    // 7. Contact sales validates enterprise inquiry
    const contactRes = await requestJson(baseUrl, '/api/v1/saas/public/contact-sales', 'POST', {
      fullName: 'Meera Nair',
      workEmail: 'meera@enterprise.in',
      companyName: 'Gmark Enterprise Test',
      products: ['ERP', 'CMMS', 'IOT_SCADA'],
      inquiryNotes: 'Need custom PLC onboarding for 4 factories.',
    });
    assert.equal(contactRes.status, 201);
    assert.equal(contactRes.json.data.status, 'INQUIRY_VALIDATED_PENDING_SALES_REVIEW');
  } finally {
    await app.close();
  }
});

