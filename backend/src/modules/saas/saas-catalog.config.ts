import { BadRequestException } from '@nestjs/common';

export type SaasProductCode = 'ERP' | 'CMMS' | 'IOT_SCADA';

export type SaasCombinationCode =
  | 'ERP'
  | 'CMMS'
  | 'IOT_SCADA'
  | 'ERP_CMMS'
  | 'ERP_IOT'
  | 'CMMS_IOT'
  | 'ERP_CMMS_IOT';

export type SaasBillingCycle = 'MONTHLY' | 'ANNUAL';
export type SaasPlanTier = 'FREE_TRIAL' | 'STANDARD' | 'GROWTH' | 'ENTERPRISE';
export type SaasCurrencyCode = 'INR' | 'USD';

export interface SaasQuotaDelta {
  seats?: number;
  devices?: number;
  facilities?: number;
}

export interface SaasQuoteInput {
  products: SaasProductCode[];
  planTier?: SaasPlanTier;
  billingCycle?: SaasBillingCycle;
  addonCodes?: string[];
  extraSeats?: number;
  extraDevices?: number;
  currency?: SaasCurrencyCode;
}

export const PRODUCT_ORDER: readonly SaasProductCode[] = ['ERP', 'CMMS', 'IOT_SCADA'] as const;

export const SAAS_CATALOG_CONFIG = {
  version: '2026.11-phase2',
  currencies: {
    INR: { code: 'INR' as const, symbol: '₹', exchangeRate: 1, label: 'INR (₹)' },
    USD: { code: 'USD' as const, symbol: '$', exchangeRate: 0.012, label: 'USD ($)' },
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
    MONTHLY: {
      code: 'MONTHLY' as const,
      label: 'Monthly',
      multiplierMonths: 1,
      savingsBadge: null as string | null,
    },
    ANNUAL: {
      code: 'ANNUAL' as const,
      label: 'Annual',
      multiplierMonths: 10,
      savingsBadge: 'Save 2 Months',
    },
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
      code: 'ERP' as const,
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
      code: 'CMMS' as const,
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
      code: 'IOT_SCADA' as const,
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
    combinationCode: 'ERP_CMMS_IOT' as const,
    products: ['ERP', 'CMMS', 'IOT_SCADA'] as SaasProductCode[],
    sharedIntegrationHighlights: [
      'Cross-service HMAC authentication and tenant identity synchronization',
      'Shared Asset/Machine and Supplier/Account entity mappings without ID collisions',
      'Spare parts stock reservation & automated Purchase Order generation from Work Orders',
      'IoT telemetry alerts & machine health visible inside ERP and CMMS hubs',
    ],
  },
  combinations: {
    ERP: {
      code: 'ERP' as const,
      products: ['ERP'] as SaasProductCode[],
      label: 'ERP Only',
      summary: 'Commercial operations, inventory, purchasing, sales, finance & masters.',
      bundleDiscountPct: 0,
      integrationHighlights: [] as string[],
    },
    CMMS: {
      code: 'CMMS' as const,
      products: ['CMMS'] as SaasProductCode[],
      label: 'CMMS Only',
      summary: 'Plant assets, preventive maintenance schedules, work orders, and spare parts.',
      bundleDiscountPct: 0,
      integrationHighlights: [] as string[],
    },
    IOT_SCADA: {
      code: 'IOT_SCADA' as const,
      products: ['IOT_SCADA'] as SaasProductCode[],
      label: 'Industrial IoT / SCADA Only',
      summary: 'Live MQTT/PLC telemetry ingestion, Socket.IO dashboards & alert escalation.',
      bundleDiscountPct: 0,
      integrationHighlights: [] as string[],
    },
    ERP_CMMS: {
      code: 'ERP_CMMS' as const,
      products: ['ERP', 'CMMS'] as SaasProductCode[],
      label: 'ERP + CMMS Operations Suite',
      summary: 'Connect maintenance work orders and spare parts directly with ERP purchasing & stock.',
      bundleDiscountPct: 10,
      integrationHighlights: [
        'Sync ERP Assets and Suppliers with CMMS Machines and Vendors',
        'Reserve ERP inventory and trigger Purchase Orders directly from Work Orders',
      ],
    },
    ERP_IOT: {
      code: 'ERP_IOT' as const,
      products: ['ERP', 'IOT_SCADA'] as SaasProductCode[],
      label: 'ERP + Industrial IoT Suite',
      summary: 'Pair financial & asset operations with real-time equipment telemetry and alerts.',
      bundleDiscountPct: 10,
      integrationHighlights: [
        'Surface live IoT gateway status and active alerts directly in ERP Operations',
        'Link physical PLC equipment streams to ERP Asset Master records',
      ],
    },
    CMMS_IOT: {
      code: 'CMMS_IOT' as const,
      products: ['CMMS', 'IOT_SCADA'] as SaasProductCode[],
      label: 'Connected Reliability Suite (CMMS + IoT)',
      summary: 'Turn live PLC alerts and machine anomalies into actionable maintenance workflows.',
      bundleDiscountPct: 10,
      integrationHighlights: [
        'Live telemetry tabs embedded directly on every CMMS Machine detail screen',
        'Multi-level SCADA alert escalation alongside CMMS maintenance notifications',
      ],
    },
    ERP_CMMS_IOT: {
      code: 'ERP_CMMS_IOT' as const,
      products: ['ERP', 'CMMS', 'IOT_SCADA'] as SaasProductCode[],
      label: 'Gmark Unified Suite (All 3 Products)',
      summary: 'Complete ERP, CMMS, and Industrial IoT / SCADA interoperability with maximum suite savings.',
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
      code: 'FREE_TRIAL' as const,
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
      code: 'STANDARD' as const,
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
      code: 'GROWTH' as const,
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
      code: 'ENTERPRISE' as const,
      name: 'Enterprise',
      badge: 'Custom Deployment',
      description: 'Tailored limits, dedicated infrastructure, custom SLA, and assisted migration.',
      priceMultiplier: null as number | null,
      isCustomContactSales: true,
      seatDelta: null as number | null,
      deviceDelta: null as number | null,
      facilityDelta: null as number | null,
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
      parentProduct: 'ERP' as const,
      name: 'Advanced Finance Vouchers & Statements',
      description: 'Receipt, Payment, Contra, Journal, Settlement, P&L, and Balance Sheet workflows.',
      scopeType: 'FEATURE_MODULE' as const,
      isStandaloneEligible: false,
      monthlyPriceInr: 1499,
      annualPriceInr: 14990,
      quotaDelta: {} as SaasQuotaDelta,
    },
    {
      addonCode: 'CMMS_PREVENTIVE_PM',
      parentProduct: 'CMMS' as const,
      name: 'Preventive PM Schedules & Approval Pack',
      description: 'Recurring PM calendars, checkpoint audits, notifications, and WO approval gates.',
      scopeType: 'FEATURE_MODULE' as const,
      isStandaloneEligible: false,
      monthlyPriceInr: 999,
      annualPriceInr: 9990,
      quotaDelta: {} as SaasQuotaDelta,
    },
    {
      addonCode: 'IOT_GATEWAY_PACK_25',
      parentProduct: 'IOT_SCADA' as const,
      name: '+25 Connected IoT Devices Pack',
      description: 'Expands active telemetry gateway & PLC device quota by +25 connected machines.',
      scopeType: 'QUOTA_PACK' as const,
      isStandaloneEligible: false,
      monthlyPriceInr: 1999,
      annualPriceInr: 19990,
      quotaDelta: { devices: 25 } as SaasQuotaDelta,
    },
    {
      addonCode: 'MULTI_PLANT_EXPANSION',
      parentProduct: 'CMMS' as const,
      name: 'Multi-Facility Expansion (+5 Facilities)',
      description: 'Expands facility & plant workspace allowance by +5 locations across your suite.',
      scopeType: 'QUOTA_PACK' as const,
      isStandaloneEligible: true,
      monthlyPriceInr: 1499,
      annualPriceInr: 14990,
      quotaDelta: { facilities: 5 } as SaasQuotaDelta,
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
      recommendedProducts: ['ERP', 'CMMS', 'IOT_SCADA'] as SaasProductCode[],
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
      recommendedProducts: ['CMMS', 'IOT_SCADA'] as SaasProductCode[],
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
      recommendedProducts: ['ERP'] as SaasProductCode[],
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
      recommendedProducts: ['CMMS'] as SaasProductCode[],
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
      recommendedProducts: ['IOT_SCADA'] as SaasProductCode[],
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

export function normalizeProductCombination(products: SaasProductCode[]) {
  const uniqueOrdered = PRODUCT_ORDER.filter((code) => products.includes(code));
  if (uniqueOrdered.length === 0) {
    throw new BadRequestException('Select at least one product (ERP, CMMS, or IOT_SCADA).');
  }

  const combinationKey: SaasCombinationCode =
    uniqueOrdered.length === 1
      ? uniqueOrdered[0]
      : uniqueOrdered.length === 3
        ? 'ERP_CMMS_IOT'
        : uniqueOrdered.includes('ERP') && uniqueOrdered.includes('CMMS')
          ? 'ERP_CMMS'
          : uniqueOrdered.includes('ERP') && uniqueOrdered.includes('IOT_SCADA')
            ? 'ERP_IOT'
            : 'CMMS_IOT';

  return SAAS_CATALOG_CONFIG.combinations[combinationKey];
}

export function computeAuthoritativeQuote(input: SaasQuoteInput) {
  const combination = normalizeProductCombination(input.products || []);
  const planTierCode: SaasPlanTier = input.planTier || 'STANDARD';
  const billingCycleCode: SaasBillingCycle = input.billingCycle || 'MONTHLY';
  const currencyCode: SaasCurrencyCode = input.currency || 'INR';

  const planTier = SAAS_CATALOG_CONFIG.planTiers.find((tier) => tier.code === planTierCode);
  if (!planTier) {
    throw new BadRequestException(`Unsupported plan tier: ${planTierCode}`);
  }
  if (planTier.code === 'FREE_TRIAL' && !SAAS_CATALOG_CONFIG.trialPolicy.enabled) {
    throw new BadRequestException('Free trial plan is currently disabled.');
  }

  const billingCycle = SAAS_CATALOG_CONFIG.billingCycles[billingCycleCode];
  if (!billingCycle) {
    throw new BadRequestException(`Unsupported billing cycle: ${billingCycleCode}`);
  }

  const currency = SAAS_CATALOG_CONFIG.currencies[currencyCode];
  if (!currency) {
    throw new BadRequestException(`Unsupported currency: ${currencyCode}`);
  }

  const addonCodes = Array.from(new Set(input.addonCodes || []));
  const selectedAddons = addonCodes.map((code) => {
    const found = SAAS_CATALOG_CONFIG.addons.find((item) => item.addonCode === code);
    if (!found) {
      throw new BadRequestException(`Unknown add-on code: ${code}`);
    }
    if (!found.isStandaloneEligible && !combination.products.includes(found.parentProduct)) {
      throw new BadRequestException(
        `Add-on "${found.name}" requires "${found.parentProduct}" to be included in the selection.`,
      );
    }
    return found;
  });

  const extraSeats = Math.max(0, Math.floor(Number(input.extraSeats || 0)));
  const extraDevices = Math.max(0, Math.floor(Number(input.extraDevices || 0)));
  if (extraDevices > 0 && !combination.products.includes('IOT_SCADA')) {
    throw new BadRequestException('Extra IoT device packs require IOT_SCADA to be selected.');
  }

  let baseSeats = 0;
  let baseDevices = 0;
  let baseFacilities = 0;

  for (const productCode of combination.products) {
    const product = SAAS_CATALOG_CONFIG.products.find((p) => p.code === productCode)!;
    baseSeats = Math.max(baseSeats, product.baseLimits.seats);
    baseDevices += product.baseLimits.devices;
    baseFacilities = Math.max(baseFacilities, product.baseLimits.facilities);
  }

  const addonSeats = selectedAddons.reduce((s, a) => s + (a.quotaDelta?.seats || 0), 0);
  const addonDevices = selectedAddons.reduce((s, a) => s + (a.quotaDelta?.devices || 0), 0);
  const addonFacilities = selectedAddons.reduce((s, a) => s + (a.quotaDelta?.facilities || 0), 0);

  const limits = planTier.isCustomContactSales
    ? { seats: 'Custom', devices: 'Custom', facilities: 'Custom' }
    : {
        seats: Math.max(1, baseSeats + (planTier.seatDelta ?? 0) + addonSeats + extraSeats),
        devices: combination.products.includes('IOT_SCADA')
          ? Math.max(1, baseDevices + (planTier.deviceDelta ?? 0) + addonDevices + extraDevices)
          : 0,
        facilities: Math.max(1, baseFacilities + (planTier.facilityDelta ?? 0) + addonFacilities),
      };

  const toDisplayCurrency = (inrAmount: number) =>
    currency.code === 'INR'
      ? Math.round(inrAmount)
      : Math.round(inrAmount * currency.exchangeRate);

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
      taxRatePct: SAAS_CATALOG_CONFIG.tax.ratePct,
      taxLabel: SAAS_CATALOG_CONFIG.tax.label,
      taxAmount: null,
      total: null,
      limits,
      addonCodes,
      extraSeats,
      extraDevices,
    };
  }

  const multiplier = planTier.priceMultiplier ?? 1;
  const isAnnual = billingCycle.code === 'ANNUAL';
  const lines: Array<{
    code: string;
    label: string;
    quantity: number;
    unitAmount: number;
    amount: number;
  }> = [];

  for (const productCode of combination.products) {
    const product = SAAS_CATALOG_CONFIG.products.find((p) => p.code === productCode)!;
    const rawInr =
      planTier.code === 'FREE_TRIAL'
        ? 0
        : Math.round((isAnnual ? product.annualBasePriceInr : product.monthlyBasePriceInr) * multiplier);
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
    for (const addon of selectedAddons) {
      const unitInr = isAnnual ? addon.annualPriceInr : addon.monthlyPriceInr;
      const amount = toDisplayCurrency(unitInr);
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
        SAAS_CATALOG_CONFIG.capacityPricingInrMonthly.extraSeatMonthlyInr *
          billingCycle.multiplierMonths,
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
        SAAS_CATALOG_CONFIG.capacityPricingInrMonthly.extraDeviceMonthlyInr *
          billingCycle.multiplierMonths,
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
  const taxAmount = SAAS_CATALOG_CONFIG.tax.enabled
    ? Math.round((taxableAmount * SAAS_CATALOG_CONFIG.tax.ratePct) / 100)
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
    taxRatePct: SAAS_CATALOG_CONFIG.tax.ratePct,
    taxLabel: SAAS_CATALOG_CONFIG.tax.label,
    taxAmount,
    total,
    limits,
    addonCodes,
    extraSeats,
    extraDevices,
  };
}

