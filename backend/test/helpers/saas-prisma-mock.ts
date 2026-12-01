import * as crypto from 'node:crypto';

function matchValue(actual: any, cond: any): boolean {
  if (cond === undefined) return true;
  if (cond === null || typeof cond !== 'object' || cond instanceof Date) {
    if (actual instanceof Date && cond instanceof Date) {
      return actual.getTime() === cond.getTime();
    }
    return actual === cond;
  }
  if ('in' in cond) return Array.isArray(cond.in) && cond.in.includes(actual);
  if ('not' in cond) return actual !== cond.not;
  if ('gt' in cond) {
    const a = actual instanceof Date ? actual.getTime() : actual;
    const b = cond.gt instanceof Date ? cond.gt.getTime() : cond.gt;
    return a > b;
  }
  if ('gte' in cond) {
    const a = actual instanceof Date ? actual.getTime() : actual;
    const b = cond.gte instanceof Date ? cond.gte.getTime() : cond.gte;
    return a >= b;
  }
  if ('contains' in cond) {
    const needle = String(cond.contains ?? '');
    const haystack = String(actual ?? '');
    return cond.mode === 'insensitive'
      ? haystack.toLowerCase().includes(needle.toLowerCase())
      : haystack.includes(needle);
  }
  return false;
}

function matchWhere(row: any, where: any): boolean {
  if (!where) return true;
  for (const [k, v] of Object.entries(where)) {
    if (k === 'OR' && Array.isArray(v)) {
      if (!v.some((sub) => matchWhere(row, sub))) return false;
      continue;
    }
    if (k === 'AND' && Array.isArray(v)) {
      if (!v.every((sub) => matchWhere(row, sub))) return false;
      continue;
    }
    if (k === 'organizationId_accountId' && v && typeof v === 'object') {
      if (row.organizationId !== (v as any).organizationId || row.accountId !== (v as any).accountId) return false;
      continue;
    }
    if (k === 'organizationId_productCode' && v && typeof v === 'object') {
      if (row.organizationId !== (v as any).organizationId || row.productCode !== (v as any).productCode) return false;
      continue;
    }
    if (k === 'organizationId_service' && v && typeof v === 'object') {
      if (row.organizationId !== (v as any).organizationId || row.service !== (v as any).service) return false;
      continue;
    }
    if (k === 'service_externalTenantId' && v && typeof v === 'object') {
      if (row.service !== (v as any).service || row.externalTenantId !== (v as any).externalTenantId) return false;
      continue;
    }
    if (k === 'planId_featureKey' && v && typeof v === 'object') {
      if (row.planId !== (v as any).planId || row.featureKey !== (v as any).featureKey) return false;
      continue;
    }
    if (k === 'tenantId_entityType_erpEntityId' && v && typeof v === 'object') {
      if (
        row.tenantId !== (v as any).tenantId ||
        row.entityType !== (v as any).entityType ||
        row.erpEntityId !== (v as any).erpEntityId
      ) {
        return false;
      }
      continue;
    }
    if (!matchValue(row?.[k], v)) return false;
  }
  return true;
}

function sortRows(rows: any[], orderBy?: any): any[] {
  if (!orderBy) return rows;
  const specs = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      for (const [k, dir] of Object.entries(spec)) {
        const av = a[k] instanceof Date ? a[k].getTime() : a[k] ?? 0;
        const bv = b[k] instanceof Date ? b[k].getTime() : b[k] ?? 0;
        if (av === bv) continue;
        return dir === 'desc' ? (bv > av ? 1 : -1) : av > bv ? 1 : -1;
      }
    }
    return 0;
  });
}

function applyUpdateData(row: any, data: any) {
  const next = { ...row };
  for (const [k, v] of Object.entries(data || {})) {
    if (v && typeof v === 'object' && 'increment' in (v as any)) {
      next[k] = Number(next[k] || 0) + Number((v as any).increment);
    } else if (v !== undefined) {
      next[k] = v;
    }
  }
  next.updatedAt = new Date();
  return next;
}

export function createInMemorySaasPrisma() {
  let seqId = 100;
  const store: Record<string, any[]> = {
    user: [],
    shopDetail: [],
    session: [],
    sellerDocument: [],
    userProfile: [],
    employeeMaster: [],
    userAccessProfile: [],
    integrationLink: [],
    integrationOutbox: [],
    saasAccount: [],
    saasSession: [],
    saasOrganization: [],
    saasOrganizationMembership: [],
    saasOrganizationInvitation: [],
    saasOrganizationServiceBinding: [],
    saasProduct: [],
    saasProductAddon: [],
    saasSubscriptionPlan: [],
    saasPlanFeatureLimit: [],
    saasTrialConfig: [
      {
        id: crypto.randomUUID(),
        code: 'DEFAULT',
        enabled: true,
        durationDays: 14,
        requiresPaymentMethod: false,
        maxSeats: 5,
        maxDevices: 5,
        maxFacilities: 1,
        allowedProducts: ['ERP', 'CMMS', 'IOT_SCADA'],
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ],
    saasOrganizationSubscription: [],
    saasSubscriptionItem: [],
    saasOrganizationEntitlement: [],
    saasSubscriptionHistory: [],
    saasBillingCustomer: [],
    saasCheckoutSession: [],
    saasInvoice: [],
    saasInvoiceLineItem: [],
    saasPaymentTransaction: [],
    saasPaymentWebhookEvent: [],
    saasProvisioningJob: [],
    saasAuditLog: [],
  };

  const hydrate = (model: string, row: any, include?: any): any => {
    if (!row) return null;
    const out = { ...row };
    if (!include) return out;

    if (model === 'user') {
      if (include.shopDetail) {
        out.shopDetail = store.shopDetail.find((s) => s.userId === row.id) || null;
      }
    }
    if (model === 'saasSession' && include.account) {
      out.account = store.saasAccount.find((a) => a.id === row.accountId) || null;
    }
    if (model === 'saasAccount' && include.memberships) {
      const w = include.memberships?.where;
      let ms = store.saasOrganizationMembership.filter(
        (m) => m.accountId === row.id && (!w || matchWhere(m, w)),
      );
      ms = sortRows(ms, include.memberships?.orderBy);
      if (include.memberships?.take) ms = ms.slice(0, include.memberships.take);
      out.memberships = ms.map((m) => hydrate('saasOrganizationMembership', m, include.memberships?.include));
    }
    if (model === 'saasOrganizationMembership') {
      if (include.account) {
        out.account = store.saasAccount.find((a) => a.id === row.accountId) || null;
      }
      if (include.organization) {
        out.organization = hydrate(
          'saasOrganization',
          store.saasOrganization.find((o) => o.id === row.organizationId) || null,
          include.organization?.include,
        );
      }
    }
    if (model === 'saasOrganizationInvitation' && include.organization) {
      out.organization = store.saasOrganization.find((o) => o.id === row.organizationId) || null;
    }
    if (model === 'saasOrganization') {
      if (include.createdBy) {
        out.createdBy = store.saasAccount.find((a) => a.id === row.createdByAccountId) || null;
      }
      if (include.billingCustomer) {
        out.billingCustomer = store.saasBillingCustomer.find((b) => b.organizationId === row.id) || null;
      }
      if (include.serviceBindings) {
        out.serviceBindings = store.saasOrganizationServiceBinding.filter((b) => b.organizationId === row.id);
      }
      if (include.entitlements) {
        out.entitlements = sortRows(
          store.saasOrganizationEntitlement.filter((e) => e.organizationId === row.id),
          include.entitlements?.orderBy,
        );
      }
      if (include.subscriptions) {
        let subs = sortRows(
          store.saasOrganizationSubscription.filter((s) => s.organizationId === row.id),
          include.subscriptions?.orderBy,
        );
        if (include.subscriptions?.take) subs = subs.slice(0, include.subscriptions.take);
        out.subscriptions = subs.map((s) =>
          hydrate('saasOrganizationSubscription', s, include.subscriptions?.include),
        );
      }
      if (include.memberships) {
        const mw = include.memberships?.where;
        let ms = store.saasOrganizationMembership.filter(
          (m) => m.organizationId === row.id && (!mw || matchWhere(m, mw)),
        );
        ms = sortRows(ms, include.memberships?.orderBy);
        if (include.memberships?.take) ms = ms.slice(0, include.memberships.take);
        out.memberships = ms.map((m) =>
          hydrate('saasOrganizationMembership', m, include.memberships?.include),
        );
      }
      if (include.provisioningJobs) {
        const pw = include.provisioningJobs?.where;
        let jobs = store.saasProvisioningJob.filter(
          (j) => j.organizationId === row.id && (!pw || matchWhere(j, pw)),
        );
        out.provisioningJobs = sortRows(jobs, include.provisioningJobs?.orderBy);
      }
      if (include._count) {
        out._count = {
          memberships: store.saasOrganizationMembership.filter(
            (m) =>
              m.organizationId === row.id &&
              (!include._count.select?.memberships?.where ||
                matchWhere(m, include._count.select.memberships.where)),
          ).length,
          invoices: store.saasInvoice.filter((i) => i.organizationId === row.id).length,
          provisioningJobs: store.saasProvisioningJob.filter((j) => j.organizationId === row.id).length,
        };
      }
    }
    if (model === 'saasOrganizationSubscription' && include.items) {
      out.items = store.saasSubscriptionItem.filter((i) => i.subscriptionId === row.id);
    }
    if (model === 'saasInvoice') {
      if (include.lineItems) {
        out.lineItems = store.saasInvoiceLineItem.filter((li) => li.invoiceId === row.id);
      }
      if (include.payments) {
        out.payments = store.saasPaymentTransaction.filter((p) => p.invoiceId === row.id);
      }
    }
    if (model === 'saasProduct' && include.addons) {
      out.addons = store.saasProductAddon.filter((a) => a.productId === row.id);
    }
    if (model === 'saasSubscriptionPlan' && include.featureLimits) {
      out.featureLimits = store.saasPlanFeatureLimit.filter((f) => f.planId === row.id);
    }
    return out;
  };

  const makeRepo = (model: string, autoNumeric = false) => ({
    findUnique: async ({ where, include, select }: any) => {
      const row = store[model].find((r) => matchWhere(r, where)) || null;
      return hydrate(model, row, include || select);
    },
    findFirst: async ({ where, orderBy, include, select }: any = {}) => {
      let rows = store[model].filter((r) => matchWhere(r, where));
      rows = sortRows(rows, orderBy);
      return hydrate(model, rows[0] || null, include || select);
    },
    findMany: async ({ where, orderBy, take, include, select }: any = {}) => {
      let rows = store[model].filter((r) => matchWhere(r, where));
      rows = sortRows(rows, orderBy);
      if (take) rows = rows.slice(0, take);
      return rows.map((r) => hydrate(model, r, include || select));
    },
    count: async ({ where }: any = {}) =>
      store[model].filter((r) => matchWhere(r, where)).length,
    create: async ({ data, include }: any) => {
      const now = new Date();
      const id = data.id ?? (autoNumeric ? ++seqId : crypto.randomUUID());
      const row: any = {
        ...data,
        id,
        createdAt: data.createdAt || now,
        updatedAt: data.updatedAt || now,
      };
      if (model === 'saasOrganizationEntitlement' && row.version === undefined) {
        row.version = 1;
      }
      if (model === 'saasAccount' && row.tokenVersion === undefined) {
        row.tokenVersion = 1;
      }
      if (model === 'saasAccount' && row.isPlatformSuperAdmin === undefined) {
        row.isPlatformSuperAdmin = false;
      }
      if (model === 'saasProvisioningJob') {
        row.attemptCount = row.attemptCount ?? 0;
        row.maxAttempts = row.maxAttempts ?? 5;
        row.status = row.status ?? 'QUEUED';
      }
      if (model === 'saasInvoice' && data.lineItems?.create) {
        for (const li of data.lineItems.create) {
          store.saasInvoiceLineItem.push({
            id: crypto.randomUUID(),
            invoiceId: id,
            ...li,
          });
        }
        delete row.lineItems;
      }
      store[model].push(row);
      return hydrate(model, row, include);
    },
    update: async ({ where, data, include }: any) => {
      const idx = store[model].findIndex((r) => matchWhere(r, where));
      if (idx < 0) throw new Error(`Record not found in ${model}`);
      const next = applyUpdateData(store[model][idx], data);
      store[model][idx] = next;
      return hydrate(model, next, include);
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      store[model] = store[model].map((r) => {
        if (matchWhere(r, where)) {
          count += 1;
          return applyUpdateData(r, data);
        }
        return r;
      });
      return { count };
    },
    upsert: async ({ where, update, create, include }: any) => {
      const idx = store[model].findIndex((r) => matchWhere(r, where));
      if (idx >= 0) {
        const next = applyUpdateData(store[model][idx], update);
        store[model][idx] = next;
        return hydrate(model, next, include);
      }
      return makeRepo(model, autoNumeric).create({ data: create, include });
    },
    deleteMany: async ({ where }: any = {}) => {
      const before = store[model].length;
      store[model] = store[model].filter((r) => !matchWhere(r, where));
      return { count: before - store[model].length };
    },
  });

  const prisma: any = {
    _store: store,
    $queryRaw: async () => [{ '?column?': 1 }],
    user: makeRepo('user', true),
    shopDetail: makeRepo('shopDetail', true),
    session: makeRepo('session', true),
    sellerDocument: makeRepo('sellerDocument', true),
    userProfile: makeRepo('userProfile', true),
    employeeMaster: makeRepo('employeeMaster', true),
    userAccessProfile: makeRepo('userAccessProfile', true),
    integrationLink: makeRepo('integrationLink', true),
    integrationOutbox: makeRepo('integrationOutbox', true),
    saasAccount: makeRepo('saasAccount'),
    saasSession: makeRepo('saasSession'),
    saasOrganization: makeRepo('saasOrganization'),
    saasOrganizationMembership: makeRepo('saasOrganizationMembership'),
    saasOrganizationInvitation: makeRepo('saasOrganizationInvitation'),
    saasOrganizationServiceBinding: makeRepo('saasOrganizationServiceBinding'),
    saasProduct: makeRepo('saasProduct'),
    saasProductAddon: makeRepo('saasProductAddon'),
    saasSubscriptionPlan: makeRepo('saasSubscriptionPlan'),
    saasPlanFeatureLimit: makeRepo('saasPlanFeatureLimit'),
    saasTrialConfig: makeRepo('saasTrialConfig'),
    saasOrganizationSubscription: makeRepo('saasOrganizationSubscription'),
    saasSubscriptionItem: makeRepo('saasSubscriptionItem'),
    saasOrganizationEntitlement: makeRepo('saasOrganizationEntitlement'),
    saasSubscriptionHistory: makeRepo('saasSubscriptionHistory'),
    saasBillingCustomer: makeRepo('saasBillingCustomer'),
    saasCheckoutSession: makeRepo('saasCheckoutSession'),
    saasInvoice: makeRepo('saasInvoice'),
    saasInvoiceLineItem: makeRepo('saasInvoiceLineItem'),
    saasPaymentTransaction: makeRepo('saasPaymentTransaction'),
    saasPaymentWebhookEvent: makeRepo('saasPaymentWebhookEvent'),
    saasProvisioningJob: makeRepo('saasProvisioningJob'),
    saasAuditLog: makeRepo('saasAuditLog'),
  };

  prisma.$transaction = async (fn: (tx: any) => Promise<any>) => fn(prisma);
  return prisma;
}
