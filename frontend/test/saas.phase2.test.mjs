import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_SAAS_CATALOG,
  computeCatalogQuote,
  formatCatalogMoney,
  isAddonEligible,
  normalizeProductCombination,
  sanitizeProductList,
} from '../src/config/saasCatalog.config.js';
import { buildSelectionSearchParams } from '../src/context/saasSelectionContext.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendRoot = path.resolve(__dirname, '..');

test('Product combination builder normalizes all 7 valid combinations and discount rules from central config', () => {
  const cases = [
    { products: ['ERP'], code: 'ERP', discount: 0 },
    { products: ['CMMS'], code: 'CMMS', discount: 0 },
    { products: ['IOT_SCADA'], code: 'IOT_SCADA', discount: 0 },
    { products: ['CMMS', 'ERP'], code: 'ERP_CMMS', discount: 10 },
    { products: ['IOT_SCADA', 'ERP'], code: 'ERP_IOT', discount: 10 },
    { products: ['IOT_SCADA', 'CMMS'], code: 'CMMS_IOT', discount: 10 },
    { products: ['IOT_SCADA', 'CMMS', 'ERP'], code: 'ERP_CMMS_IOT', discount: 18 },
  ];

  assert.equal(Object.keys(DEFAULT_SAAS_CATALOG.combinations).length, 7);

  for (const item of cases) {
    const combo = normalizeProductCombination(DEFAULT_SAAS_CATALOG, item.products);
    assert.equal(combo.code, item.code);
    assert.equal(combo.bundleDiscountPct, item.discount);

    const quote = computeCatalogQuote(DEFAULT_SAAS_CATALOG, {
      products: item.products,
      planTier: 'STANDARD',
      billingCycle: 'MONTHLY',
      currency: 'INR',
    });
    assert.equal(quote.combination.code, item.code);
    assert.equal(quote.bundleDiscountPct, item.discount);
    assert.ok(quote.total > 0);
  }
});

test('Pricing calculator handles billing cycles, currencies, add-ons, free trial, and enterprise tiers without hardcoded values', () => {
  // Monthly vs Annual calculation
  const monthlyQuote = computeCatalogQuote(DEFAULT_SAAS_CATALOG, {
    products: ['ERP', 'CMMS'],
    planTier: 'STANDARD',
    billingCycle: 'MONTHLY',
    addonCodes: ['ERP_FINANCE_VOUCHERS'],
    currency: 'INR',
  });
  const annualQuote = computeCatalogQuote(DEFAULT_SAAS_CATALOG, {
    products: ['ERP', 'CMMS'],
    planTier: 'STANDARD',
    billingCycle: 'ANNUAL',
    addonCodes: ['ERP_FINANCE_VOUCHERS'],
    currency: 'INR',
  });

  // Annual bills 10x monthly product/addon rates (saving 2 months compared to 12x monthly)
  assert.equal(annualQuote.subtotal, monthlyQuote.subtotal * 10);
  assert.equal(annualQuote.discountAmount, 8998);
  assert.equal(annualQuote.taxableAmount, 95972);
  assert.ok(annualQuote.total < monthlyQuote.total * 12);

  // Add-on eligibility prevents mismatched add-ons from silently applying
  assert.equal(isAddonEligible(DEFAULT_SAAS_CATALOG, 'ERP_FINANCE_VOUCHERS', ['CMMS']), false);
  assert.equal(isAddonEligible(DEFAULT_SAAS_CATALOG, 'MULTI_PLANT_EXPANSION', ['ERP']), true);

  const cmmsWithErpAddon = computeCatalogQuote(DEFAULT_SAAS_CATALOG, {
    products: ['CMMS'],
    addonCodes: ['ERP_FINANCE_VOUCHERS'],
    planTier: 'STANDARD',
    billingCycle: 'MONTHLY',
  });
  assert.deepEqual(cmmsWithErpAddon.addonCodes, []);

  // Free trial calculation
  const trialQuote = computeCatalogQuote(DEFAULT_SAAS_CATALOG, {
    products: ['ERP', 'CMMS', 'IOT_SCADA'],
    planTier: 'FREE_TRIAL',
    billingCycle: 'MONTHLY',
    currency: 'INR',
  });
  assert.equal(trialQuote.total, 0);
  assert.equal(trialQuote.limits.seats, 5);

  // Enterprise tier returns custom contact-sales state
  const enterpriseQuote = computeCatalogQuote(DEFAULT_SAAS_CATALOG, {
    products: ['ERP', 'CMMS'],
    planTier: 'ENTERPRISE',
    billingCycle: 'ANNUAL',
    currency: 'USD',
  });
  assert.equal(enterpriseQuote.isCustomQuote, true);
  assert.equal(enterpriseQuote.total, null);
  assert.equal(enterpriseQuote.limits.seats, 'Custom');
  assert.equal(formatCatalogMoney(null, enterpriseQuote.currency), 'Custom Quote');
});

test('Selection URL builder preserves products and options cleanly without trusting client price or discount params', () => {
  const query = buildSelectionSearchParams(
    {
      products: ['IOT_SCADA', 'ERP'],
      planTier: 'GROWTH',
      billingCycle: 'ANNUAL',
      currency: 'USD',
      addonCodes: ['IOT_GATEWAY_PACK_25'],
      extraSeats: 4,
      extraDevices: 10,
      intent: 'buy',
    },
    { sessionId: 'chk_abc123', token: 'sig.token' },
  );

  const params = new URLSearchParams(query);
  assert.equal(params.get('products'), 'ERP,IOT_SCADA');
  assert.equal(params.get('tier'), 'GROWTH');
  assert.equal(params.get('cycle'), 'ANNUAL');
  assert.equal(params.get('addons'), 'IOT_GATEWAY_PACK_25');
  assert.equal(params.get('session'), 'chk_abc123');
  assert.equal(params.get('price'), null);
  assert.equal(params.get('discount'), null);
  assert.deepEqual(sanitizeProductList(['UNKNOWN']), ['ERP']);
});

test('All required SaaS public routes, product pages, responsive layouts, and preserved dashboards exist', () => {
  const routesFile = fs.readFileSync(path.join(frontendRoot, 'src/common/routes.jsx'), 'utf8');
  const routeConstants = fs.readFileSync(path.join(frontendRoot, 'src/constants/routes.js'), 'utf8');

  const expectedRoutePaths = [
    '/',
    '/products',
    '/products/erp',
    '/products/cmms',
    '/products/iot-scada',
    '/solutions',
    '/pricing',
    '/compare',
    '/contact',
    '/create-account',
    '/login',
    '/signin',
    '/signup',
    '/admin',
    '/seller',
    '/superadmin',
  ];

  for (const r of expectedRoutePaths) {
    assert.ok(
      routeConstants.includes(`'${r}'`) || routesFile.includes(`"${r}"`),
      `Missing expected route path ${r}`,
    );
  }

  // Verify responsive classes & zero fake payment banners in CreateAccountPage
  const createAccSrc = fs.readFileSync(
    path.join(frontendRoot, 'src/pages/saas/CreateAccountPage.jsx'),
    'utf8',
  );
  const navbarSrc = fs.readFileSync(
    path.join(frontendRoot, 'src/components/saas/SaasNavbar.jsx'),
    'utf8',
  );
  assert.match(navbarSrc, /lg:hidden/);
  assert.match(navbarSrc, /aria-expanded/);
  assert.match(createAccSrc, /No Payment Captured/);
});

