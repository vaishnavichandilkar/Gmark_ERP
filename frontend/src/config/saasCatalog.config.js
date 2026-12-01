/**
 * Central Frontend SaaS Configuration & Quote Preview Calculator.
 *
 * All product metadata, capabilities, plans, currencies, billing cycles, add-ons,
 * and discount rules live here as a single structured fallback aligned with backend
 * `/api/v1/saas/public/catalog`. UI components NEVER hardcode prices or discounts inline.
 */

export const PRODUCT_ORDER = ['ERP', 'CMMS', 'IOT_SCADA'];

export const DEFAULT_SAAS_CATALOG = {
  version: '2026.11-phase2',
  currencies: {
    INR: { code: 'INR', symbol: '₹', exchangeRate: 1, label: 'INR (₹)' },
    USD: { code: 'USD', symbol: '$', exchangeRate: 0.012, label: 'USD ($)' },
  },
  trialPolicy: {
    enabled: true,
    durationDays: 14,
    requiresPaymentMethod: false,
    headline: '14-Day Guided Free Trial',
    description:
      'Evaluate selected Gmark modules with sample workflows before provisioning live multi-tenant production billing.',
  },
  billingCycles: {
    MONTHLY: { code: 'MONTHLY', label: 'Monthly', multiplierMonths: 1, savingsBadge: null },
    ANNUAL: { code: 'ANNUAL', label: 'Annual', multiplierMonths: 10, savingsBadge: 'Save 2 Months' },
  },
  tax: {
    enabled: true,
    label: 'GST',
    ratePct: 18,
  },
  capacityPricingInrMonthly: {
    extraSeatMonthlyInr: 299,
    extraDeviceMonthlyInr: 149,
  },
  products: [
    {
      code: 'ERP',
      name: 'Gmark ERP',
      shortName: 'ERP',
      badge: 'Business Operations',
      tagline: 'Inventory, purchasing, sales, masters, finance vouchers, and GST compliance.',
      monthlyBasePriceInr: 4999,
      annualBasePriceInr: 49990,
      baseLimits: { seats: 10, devices: 0, facilities: 2 },
      detailPath: '/products/erp',
      accentColor: '#0B3D2E',
      capabilities: [
        'Purchase Orders, GRN (Goods Receipt Note), and Purchase Invoices',
        'Sales Orders, Delivery Challans, and GST-ready Sales Invoices',
        'Real-Time Inventory & Ledger Stock Reconciliation',
        'Master Data Hub (Products, HSN, Accounts, Employees, Departments, Shifts, Cost Centres, Assets)',
        'Finance Vouchers (Receipt, Payment, Contra, Journal, Settlement) & Financial Reports',
        'Role-Based Module Access Control across 54 granular permission keys',
      ],
    },
    {
      code: 'CMMS',
      name: 'Gmark CMMS',
      shortName: 'CMMS',
      badge: 'Maintenance & Reliability',
      tagline: 'Machine management, preventive schedules, work orders, spare parts, and suppliers.',
      monthlyBasePriceInr: 3999,
      annualBasePriceInr: 39990,
      baseLimits: { seats: 10, devices: 0, facilities: 2 },
      detailPath: '/products/cmms',
      accentColor: '#1E3A8A',
      capabilities: [
        'Machine Registry, Specifications, Documents, Checkpoints & Hierarchy (Facilities/Buildings)',
        'Preventive Maintenance Schedules, Checklists, and Calendar Tracking',
        'End-to-End Work Order Lifecycle (Create, Assign, Complete, Approve/Reject, Revision Logs)',
        'Spare Parts Inventory, Threshold Alerts, and Supplier Directory',
        'Maintenance Cost Tracking, Meter Readings & Operational Reporting',
        'Designation-Based & User-Level Granular CMMS Permissions',
      ],
    },
    {
      code: 'IOT_SCADA',
      name: 'Gmark Industrial IoT / SCADA',
      shortName: 'IoT / SCADA',
      badge: 'Live Telemetry & Alerts',
      tagline: 'Device onboarding, MQTT register ingestion, live monitoring, and alert escalation.',
      monthlyBasePriceInr: 4499,
      annualBasePriceInr: 44990,
      baseLimits: { seats: 5, devices: 25, facilities: 1 },
      detailPath: '/products/iot-scada',
      accentColor: '#0F766E',
      capabilities: [
        'MQTT Edge Gateway & PLC Device Management with Live Gateway Status',
        'Automated Register Parsing (117+ industrial register definitions supported)',
        'Real-Time Telemetry Streaming over Socket.IO WebSockets',
        'Per-Register Alert Thresholds & Multi-Level Escalation Ladders',
        'Web Push & Mobile Alert Delivery Integrations',
        'Historical Snapshots & Live Machine-Linked Equipment Status Views',
      ],
    },
  ],
  unifiedSuite: {
    name: 'Gmark Unified Industry 4.0 Suite',
    tagline:
      'Run commercial ERP, maintenance operations, and live SCADA telemetry in one shared workspace.',
    combinationCode: 'ERP_CMMS_IOT',
    products: ['ERP', 'CMMS', 'IOT_SCADA'],
    sharedIntegrationHighlights: [
      'Cross-service HMAC authentication and tenant identity synchronization',
      'Shared Asset/Machine and Supplier/Account entity mappings without ID collisions',
      'Spare parts stock reservation & automated Purchase Order generation from Work Orders',
      'IoT telemetry alerts & machine health visible inside ERP and CMMS hubs',
    ],
  },
  combinations: {
    ERP: {
      code: 'ERP',
      products: ['ERP'],
      label: 'ERP Only',
      summary: 'Commercial operations, inventory, purchasing, sales, finance & masters.',
      bundleDiscountPct: 0,
      integrationHighlights: [],
    },
    CMMS: {
      code: 'CMMS',
      products: ['CMMS'],
      label: 'CMMS Only',
      summary: 'Plant assets, preventive maintenance schedules, work orders, and spare parts.',
      bundleDiscountPct: 0,
      integrationHighlights: [],
    },
    IOT_SCADA: {
      code: 'IOT_SCADA',
      products: ['IOT_SCADA'],
      label: 'Industrial IoT / SCADA Only',
      summary: 'Live MQTT/PLC telemetry ingestion, Socket.IO dashboards & alert escalation.',
      bundleDiscountPct: 0,
      integrationHighlights: [],
    },
    ERP_CMMS: {
      code: 'ERP_CMMS',
      products: ['ERP', 'CMMS'],
      label: 'ERP + CMMS Operations Suite',
      summary: 'Connect maintenance work orders and spare parts directly with ERP purchasing & stock.',
      bundleDiscountPct: 10,
      integrationHighlights: [
        'Sync ERP Assets and Suppliers with CMMS Machines and Vendors',
        'Reserve ERP inventory and trigger Purchase Orders directly from Work Orders',
      ],
    },
    ERP_IOT: {
      code: 'ERP_IOT',
      products: ['ERP', 'IOT_SCADA'],
      label: 'ERP + Industrial IoT Suite',
      summary: 'Pair financial & asset operations with real-time equipment telemetry and alerts.',
      bundleDiscountPct: 10,
      integrationHighlights: [
        'Surface live IoT gateway status and active alerts directly in ERP Operations',
        'Link physical PLC equipment streams to ERP Asset Master records',
      ],
    },
    CMMS_IOT: {
      code: 'CMMS_IOT',
      products: ['CMMS', 'IOT_SCADA'],
      label: 'Connected Reliability Suite (CMMS + IoT)',
      summary: 'Turn live PLC alerts and machine anomalies into actionable maintenance workflows.',
      bundleDiscountPct: 10,
      integrationHighlights: [
        'Live telemetry tabs embedded directly on every CMMS Machine detail screen',
        'Multi-level SCADA alert escalation alongside CMMS maintenance notifications',
      ],
    },
    ERP_CMMS_IOT: {
      code: 'ERP_CMMS_IOT',
      products: ['ERP', 'CMMS', 'IOT_SCADA'],
      label: 'Gmark Unified Suite (All 3 Products)',
      summary:
        'Complete ERP, CMMS, and Industrial IoT / SCADA interoperability with maximum suite savings.',
      bundleDiscountPct: 18,
      integrationHighlights: [
        'Unified Asset, Machine, Supplier, Spares & Inventory synchronization',
        'Direct Purchase Order creation from maintenance spare requests',
        'Real-time SCADA monitoring & alerts inside ERP and CMMS views',
      ],
    },
  },
  planTiers: [
    {
      code: 'FREE_TRIAL',
      name: 'Free Trial',
      badge: '14 Days Free',
      description: 'Guided sandbox evaluation across your selected products with defined starter limits.',
      priceMultiplier: 0,
      isCustomContactSales: false,
      seatDelta: -5,
      deviceDelta: -20,
      facilityDelta: 0,
      definedLimitsNote: 'Seats capped at 5 users, 1 facility, and up to 5 IoT devices (when IoT selected).',
      highlights: [
        'Full UI evaluation across selected products',
        '14-day evaluation period without payment card',
        'Smooth upgrade path to Standard or Growth',
      ],
    },
    {
      code: 'STANDARD',
      name: 'Standard',
      badge: 'Most Flexible',
      description: 'Production-ready subscription for growing factories and single/multi-department teams.',
      priceMultiplier: 1,
      isCustomContactSales: false,
      seatDelta: 0,
      deviceDelta: 0,
      facilityDelta: 0,
      definedLimitsNote: 'Includes baseline product seats, devices (for IoT), and facilities.',
      highlights: [
        'Granular module & designation RBAC',
        'Monthly or Annual (2 months free) billing',
        'Configurable add-ons and capacity expansion',
      ],
    },
    {
      code: 'GROWTH',
      name: 'Growth',
      badge: 'Multi-Plant Scale',
      description: 'Expanded capacity limits and multi-site operational features for scaling industrial groups.',
      priceMultiplier: 1.5,
      isCustomContactSales: false,
      seatDelta: 15,
      deviceDelta: 25,
      facilityDelta: 3,
      definedLimitsNote: 'Adds +15 user seats, +3 facilities, and +25 IoT devices (when IoT selected).',
      highlights: [
        'Expanded user, facility & device entitlements',
        'Cross-product operational workflows & audit trails',
        'Priority onboarding & architecture guidance',
      ],
    },
    {
      code: 'ENTERPRISE',
      name: 'Enterprise',
      badge: 'Custom Deployment',
      description: 'Tailored limits, dedicated infrastructure, custom SLA, and assisted migration.',
      priceMultiplier: null,
      isCustomContactSales: true,
      seatDelta: null,
      deviceDelta: null,
      facilityDelta: null,
      definedLimitsNote: 'Custom user, facility, and device limits scoped via Sales Engineering.',
      highlights: [
        'Custom entity, plant, and telemetry volume limits',
        'Dedicated PostgreSQL / MQTT topology guidance',
        'Custom commercial contract & SLA',
      ],
    },
  ],
  addons: [
    {
      addonCode: 'ERP_FINANCE_VOUCHERS',
      parentProduct: 'ERP',
      name: 'Advanced Finance Vouchers & Statements',
      description: 'Receipt, Payment, Contra, Journal, Settlement, P&L, and Balance Sheet workflows.',
      scopeType: 'FEATURE_MODULE',
      isStandaloneEligible: false,
      monthlyPriceInr: 1499,
      annualPriceInr: 14990,
      quotaDelta: {},
    },
    {
      addonCode: 'CMMS_PREVENTIVE_PM',
      parentProduct: 'CMMS',
      name: 'Preventive PM Schedules & Approval Pack',
      description: 'Recurring PM calendars, checkpoint audits, notifications, and WO approval gates.',
      scopeType: 'FEATURE_MODULE',
      isStandaloneEligible: false,
      monthlyPriceInr: 999,
      annualPriceInr: 9990,
      quotaDelta: {},
    },
    {
      addonCode: 'IOT_GATEWAY_PACK_25',
      parentProduct: 'IOT_SCADA',
      name: '+25 Connected IoT Devices Pack',
      description: 'Expands active telemetry gateway & PLC device quota by +25 connected machines.',
      scopeType: 'QUOTA_PACK',
      isStandaloneEligible: false,
      monthlyPriceInr: 1999,
      annualPriceInr: 19990,
      quotaDelta: { devices: 25 },
    },
    {
      addonCode: 'MULTI_PLANT_EXPANSION',
      parentProduct: 'CMMS',
      name: 'Multi-Facility Expansion (+5 Facilities)',
      description: 'Expands facility & plant workspace allowance by +5 locations across your suite.',
      scopeType: 'QUOTA_PACK',
      isStandaloneEligible: true,
      monthlyPriceInr: 1499,
      annualPriceInr: 14990,
      quotaDelta: { facilities: 5 },
    },
  ],
  comparisonMatrix: [
    {
      category: 'Business & Commercial Operations',
      rows: [
        { feature: 'Purchase Orders, GRN & Purchase Invoices', erp: true, cmms: 'Via Integration', iot: false, suite: true },
        { feature: 'Sales Orders, Delivery Challans & Tax Invoices', erp: true, cmms: false, iot: false, suite: true },
        { feature: 'Inventory Stock Ledger & Low-Stock Tracking', erp: true, cmms: 'Spare Parts Stock', iot: false, suite: true },
        { feature: 'Accounting Vouchers (Receipt/Payment/Journal/Contra)', erp: true, cmms: false, iot: false, suite: true },
        { feature: 'Department, Shift, Cost Centre & Asset Masters', erp: true, cmms: 'Employee & Designations', iot: false, suite: true },
      ],
    },
    {
      category: 'Maintenance & Reliability',
      rows: [
        { feature: 'Machine Registry, Specs & Facility Hierarchy', erp: 'Asset Link', cmms: true, iot: 'Machine Telemetry Link', suite: true },
        { feature: 'Preventive Maintenance Schedules & Checklists', erp: false, cmms: true, iot: false, suite: true },
        { feature: 'Work Order Lifecycle & Multi-Stage Approvals', erp: 'Work Order Hub', cmms: true, iot: false, suite: true },
        { feature: 'Spare Parts Issue & Supplier Sync', erp: true, cmms: true, iot: false, suite: true },
      ],
    },
    {
      category: 'Industrial IoT & SCADA',
      rows: [
        { feature: 'MQTT Gateway Connection & Status Monitoring', erp: 'Status View', cmms: 'Machine Tab', iot: true, suite: true },
        { feature: 'PLC Register Definition & Real-Time Socket.IO Stream', erp: false, cmms: false, iot: true, suite: true },
        { feature: 'Threshold Alert Rules & Escalation Ladders', erp: 'Alert Summary', cmms: true, iot: true, suite: true },
        { feature: 'Web Push & Mobile App Notifications', erp: false, cmms: true, iot: true, suite: true },
      ],
    },
    {
      category: 'Platform, Security & Administration',
      rows: [
        { feature: 'Granular Module & Action-Level RBAC', erp: '54-Node Matrix', cmms: 'Designation + User', iot: 'Scoped Resources', suite: true },
        { feature: 'HMAC Service-to-Service Security & Audit Logs', erp: true, cmms: true, iot: true, suite: true },
        { feature: 'Multi-Language Support (EN / HI / MR)', erp: true, cmms: 'EN Core', iot: 'EN Core', suite: true },
        { feature: 'Automated Provisioning & Multi-Org Switcher', erp: 'Phase 2+ Roadmap', cmms: 'Phase 2+ Roadmap', iot: 'Phase 2+ Roadmap', suite: 'Planned Phase 2+' },
      ],
    },
  ],
  industrySolutions: [
    {
      id: 'discrete-mfg',
      industry: 'Discrete & Automotive Manufacturing',
      headline: 'Unify shop-floor reliability with ERP procurement and costing.',
      recommendedProducts: ['ERP', 'CMMS', 'IOT_SCADA'],
      challenges: [
        'Unplanned CNC/press downtime inflating production scrap and spare costs',
        'Disconnected spare requests slowing procurement cycles',
      ],
      outcomes: [
        'Link machine downtime & SCADA alerts directly to Work Orders and ERP Assets',
        'Trigger ERP Purchase Orders seamlessly when CMMS spare stock runs low',
      ],
    },
    {
      id: 'process-utilities',
      industry: 'Process Plants, Food & Chemicals',
      headline: 'Monitor continuous utilities and enforce strict preventive schedules.',
      recommendedProducts: ['CMMS', 'IOT_SCADA'],
      challenges: [
        'Missed chillers/boiler parameter drifts outside operating thresholds',
        'Manual inspection checklists and delayed escalation during night shifts',
      ],
      outcomes: [
        'Continuous MQTT telemetry with register threshold alarms & escalation ladders',
        'Scheduled preventive maintenance checkpoints tracked per plant facility',
      ],
    },
    {
      id: 'distribution-trading',
      industry: 'Commercial Trading & Distribution',
      headline: 'Streamline purchasing, GST invoicing, inventory, and finance.',
      recommendedProducts: ['ERP'],
      challenges: [
        'Multi-warehouse stock discrepancies and slow invoice reconciliation',
        'Need for role-scoped access across accounting, sales, and purchase staff',
      ],
      outcomes: [
        'End-to-end PO -> GRN -> Purchase Invoice & Sales Order -> Challan -> Invoice flows',
        '54-node module permission matrix with financial voucher controls',
      ],
    },
    {
      id: 'facility-ops',
      industry: 'Multi-Site Facilities & Campus Operations',
      headline: 'Standardize building assets, vendors, and maintenance SLAs.',
      recommendedProducts: ['CMMS'],
      challenges: [
        'Fragmented machine records, warranties, and contractor work orders',
        'Limited visibility into preventive schedule compliance across buildings',
      ],
      outcomes: [
        'Facility -> Building -> Machine hierarchy with document & specification vaults',
        'Work order assignment, completion logs, and spare consumption history',
      ],
    },
    {
      id: 'oem-telemetry',
      industry: 'OEM Machine Builders & Telemetry Centers',
      headline: 'Deliver connected equipment monitoring at scale.',
      recommendedProducts: ['IOT_SCADA'],
      challenges: [
        'No real-time visibility into field equipment operating status after installation',
        'Slow response to critical PLC fault registers across remote sites',
      ],
      outcomes: [
        'MQTT gateway ingestion paired with low-latency Socket.IO live dashboards',
        'Configurable alert escalation rules with web-push and mobile alerts',
      ],
    },
  ],
};

export function sanitizeProductList(products) {
  if (!Array.isArray(products)) return ['ERP'];
  const ordered = PRODUCT_ORDER.filter((code) => products.includes(code));
  return ordered.length > 0 ? ordered : ['ERP'];
}

export function normalizeProductCombination(catalog, products) {
  const activeCatalog = catalog || DEFAULT_SAAS_CATALOG;
  const ordered = sanitizeProductList(products);
  const key =
    ordered.length === 1
      ? ordered[0]
      : ordered.length === 3
        ? 'ERP_CMMS_IOT'
        : ordered.includes('ERP') && ordered.includes('CMMS')
          ? 'ERP_CMMS'
          : ordered.includes('ERP') && ordered.includes('IOT_SCADA')
            ? 'ERP_IOT'
            : 'CMMS_IOT';
  return activeCatalog.combinations[key];
}

export function isAddonEligible(catalog, addonCode, selectedProducts) {
  const activeCatalog = catalog || DEFAULT_SAAS_CATALOG;
  const addon = (activeCatalog.addons || []).find((a) => a.addonCode === addonCode);
  if (!addon) return false;
  return addon.isStandaloneEligible || selectedProducts.includes(addon.parentProduct);
}

export function computeCatalogQuote(catalog, selection) {
  const activeCatalog = catalog || DEFAULT_SAAS_CATALOG;
  const products = sanitizeProductList(selection?.products);
  const combination = normalizeProductCombination(activeCatalog, products);
  const requestedTier = selection?.planTier || 'STANDARD';
  const planTier =
    (activeCatalog.planTiers || []).find((tier) => tier.code === requestedTier) ||
    activeCatalog.planTiers[1] ||
    activeCatalog.planTiers[0];
  const billingCycle =
    activeCatalog.billingCycles[selection?.billingCycle] || activeCatalog.billingCycles.MONTHLY;
  const currency =
    activeCatalog.currencies[selection?.currency] || activeCatalog.currencies.INR;

  const validAddons = Array.from(new Set(selection?.addonCodes || []))
    .filter((code) => isAddonEligible(activeCatalog, code, combination.products))
    .map((code) => activeCatalog.addons.find((a) => a.addonCode === code));

  const extraSeats = Math.max(0, Math.floor(Number(selection?.extraSeats || 0)));
  const extraDevices = combination.products.includes('IOT_SCADA')
    ? Math.max(0, Math.floor(Number(selection?.extraDevices || 0)))
    : 0;

  let baseSeats = 0;
  let baseDevices = 0;
  let baseFacilities = 0;

  for (const productCode of combination.products) {
    const product = activeCatalog.products.find((p) => p.code === productCode);
    if (!product) continue;
    baseSeats = Math.max(baseSeats, product.baseLimits?.seats || 0);
    baseDevices += product.baseLimits?.devices || 0;
    baseFacilities = Math.max(baseFacilities, product.baseLimits?.facilities || 0);
  }

  const addonSeats = validAddons.reduce((sum, a) => sum + (a.quotaDelta?.seats || 0), 0);
  const addonDevices = validAddons.reduce((sum, a) => sum + (a.quotaDelta?.devices || 0), 0);
  const addonFacilities = validAddons.reduce((sum, a) => sum + (a.quotaDelta?.facilities || 0), 0);

  const limits = planTier.isCustomContactSales
    ? { seats: 'Custom', devices: 'Custom', facilities: 'Custom' }
    : {
        seats: Math.max(1, baseSeats + (planTier.seatDelta ?? 0) + addonSeats + extraSeats),
        devices: combination.products.includes('IOT_SCADA')
          ? Math.max(1, baseDevices + (planTier.deviceDelta ?? 0) + addonDevices + extraDevices)
          : 0,
        facilities: Math.max(1, baseFacilities + (planTier.facilityDelta ?? 0) + addonFacilities),
      };

  const toDisplayCurrency = (inrAmount) =>
    currency.code === 'INR' ? Math.round(inrAmount) : Math.round(inrAmount * currency.exchangeRate);

  if (planTier.isCustomContactSales) {
    return {
      isCustomQuote: true,
      combination,
      planTier: planTier.code,
      planTierName: planTier.name,
      billingCycle: billingCycle.code,
      currency,
      lines: [],
      subtotal: null,
      bundleDiscountPct: combination.bundleDiscountPct,
      discountAmount: null,
      taxableAmount: null,
      taxRatePct: activeCatalog.tax.ratePct,
      taxLabel: activeCatalog.tax.label,
      taxAmount: null,
      total: null,
      limits,
      addonCodes: validAddons.map((a) => a.addonCode),
      extraSeats,
      extraDevices,
    };
  }

  const multiplier = planTier.priceMultiplier ?? 1;
  const isAnnual = billingCycle.code === 'ANNUAL';
  const lines = [];

  for (const productCode of combination.products) {
    const product = activeCatalog.products.find((p) => p.code === productCode);
    if (!product) continue;
    const rawInr =
      planTier.code === 'FREE_TRIAL'
        ? 0
        : Math.round(
            (isAnnual ? product.annualBasePriceInr : product.monthlyBasePriceInr) * multiplier,
          );
    const amount = toDisplayCurrency(rawInr);
    lines.push({
      code: product.code,
      label: `${product.name} (${planTier.name} - ${billingCycle.label})`,
      quantity: 1,
      unitAmount: amount,
      amount,
    });
  }

  const productsSubtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  const discountAmount =
    planTier.code === 'FREE_TRIAL'
      ? 0
      : Math.round((productsSubtotal * combination.bundleDiscountPct) / 100);

  if (planTier.code !== 'FREE_TRIAL') {
    for (const addon of validAddons) {
      const amount = toDisplayCurrency(isAnnual ? addon.annualPriceInr : addon.monthlyPriceInr);
      lines.push({
        code: addon.addonCode,
        label: addon.name,
        quantity: 1,
        unitAmount: amount,
        amount,
      });
    }

    if (extraSeats > 0) {
      const unit = toDisplayCurrency(
        activeCatalog.capacityPricingInrMonthly.extraSeatMonthlyInr * billingCycle.multiplierMonths,
      );
      lines.push({
        code: 'EXTRA_SEATS',
        label: `Additional Users (${extraSeats})`,
        quantity: extraSeats,
        unitAmount: unit,
        amount: unit * extraSeats,
      });
    }

    if (extraDevices > 0) {
      const unit = toDisplayCurrency(
        activeCatalog.capacityPricingInrMonthly.extraDeviceMonthlyInr * billingCycle.multiplierMonths,
      );
      lines.push({
        code: 'EXTRA_IOT_DEVICES',
        label: `Additional IoT Devices (${extraDevices})`,
        quantity: extraDevices,
        unitAmount: unit,
        amount: unit * extraDevices,
      });
    }
  }

  const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = activeCatalog.tax?.enabled
    ? Math.round((taxableAmount * activeCatalog.tax.ratePct) / 100)
    : 0;
  const total = taxableAmount + taxAmount;

  return {
    isCustomQuote: false,
    combination,
    planTier: planTier.code,
    planTierName: planTier.name,
    billingCycle: billingCycle.code,
    currency,
    lines,
    subtotal,
    bundleDiscountPct: planTier.code === 'FREE_TRIAL' ? 0 : combination.bundleDiscountPct,
    discountAmount,
    taxableAmount,
    taxRatePct: activeCatalog.tax?.ratePct ?? 0,
    taxLabel: activeCatalog.tax?.label ?? 'Tax',
    taxAmount,
    total,
    limits,
    addonCodes: validAddons.map((a) => a.addonCode),
    extraSeats,
    extraDevices,
  };
}

export function formatCatalogMoney(amount, currency) {
  if (amount === null || amount === undefined) return 'Custom Quote';
  const symbol = currency?.symbol || '₹';
  const code = currency?.code || 'INR';
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  return `${symbol}${Number(amount).toLocaleString(locale)}`;
}

