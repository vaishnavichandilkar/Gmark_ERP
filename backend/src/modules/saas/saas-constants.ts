import { BadRequestException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import type {
  SaasMembershipRole,
  SaasProductCode,
  SaasSubscriptionStatus,
} from '@prisma/client';

export const ORG_ROLE_RANK: Record<SaasMembershipRole, number> = {
  OWNER: 50,
  ADMIN: 40,
  BILLING_MANAGER: 30,
  MEMBER: 20,
  VIEWER: 10,
};

/**
 * Explicit directed state graph controlling valid subscription lifecycle transitions.
 */
export const ALLOWED_SUBSCRIPTION_TRANSITIONS: Record<
  SaasSubscriptionStatus,
  readonly SaasSubscriptionStatus[]
> = {
  PENDING: ['TRIAL', 'ACTIVE', 'CANCELLED', 'EXPIRED'],
  TRIAL: ['ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'],
  ACTIVE: ['ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'],
  PAST_DUE: ['ACTIVE', 'SUSPENDED', 'CANCELLED', 'EXPIRED'],
  SUSPENDED: ['ACTIVE', 'CANCELLED', 'EXPIRED'],
  CANCELLED: ['ACTIVE', 'EXPIRED'],
  EXPIRED: ['ACTIVE', 'TRIAL'],
};

export interface SubscriptionAccessEvaluation {
  accessAllowed: boolean;
  readOnlyWarning: boolean;
  billingActionRequired: boolean;
  effectiveAccessStatus: SaasSubscriptionStatus;
  reason: string;
}

export function assertValidSubscriptionTransition(
  from: SaasSubscriptionStatus,
  to: SaasSubscriptionStatus,
) {
  const allowed = ALLOWED_SUBSCRIPTION_TRANSITIONS[from] || [];
  if (!allowed.includes(to)) {
    throw new BadRequestException(
      `Invalid subscription status transition from "${from}" to "${to}".`,
    );
  }
}

export function evaluateSubscriptionAccess(sub: {
  status: SaasSubscriptionStatus;
  trialEndsAt?: Date | null;
  currentPeriodEnd?: Date | null;
  graceEndsAt?: Date | null;
  cancelAtPeriodEnd?: boolean;
}, now = new Date()): SubscriptionAccessEvaluation {
  switch (sub.status) {
    case 'ACTIVE':
      return {
        accessAllowed: true,
        readOnlyWarning: false,
        billingActionRequired: false,
        effectiveAccessStatus: 'ACTIVE',
        reason: 'Subscription is active.',
      };
    case 'TRIAL': {
      if (sub.trialEndsAt && sub.trialEndsAt.getTime() <= now.getTime()) {
        return {
          accessAllowed: false,
          readOnlyWarning: false,
          billingActionRequired: true,
          effectiveAccessStatus: 'EXPIRED',
          reason: 'Trial period has expired.',
        };
      }
      return {
        accessAllowed: true,
        readOnlyWarning: false,
        billingActionRequired: false,
        effectiveAccessStatus: 'TRIAL',
        reason: 'Trial evaluation active.',
      };
    }
    case 'PAST_DUE': {
      const withinGrace = Boolean(sub.graceEndsAt && sub.graceEndsAt.getTime() > now.getTime());
      return {
        accessAllowed: withinGrace,
        readOnlyWarning: true,
        billingActionRequired: true,
        effectiveAccessStatus: withinGrace ? 'PAST_DUE' : 'SUSPENDED',
        reason: withinGrace
          ? 'Subscription payment is past due; temporary grace window active.'
          : 'Past-due grace period expired; settle invoice to restore access.',
      };
    }
    case 'CANCELLED': {
      const stillInPaidPeriod = Boolean(
        sub.cancelAtPeriodEnd &&
          sub.currentPeriodEnd &&
          sub.currentPeriodEnd.getTime() > now.getTime(),
      );
      return {
        accessAllowed: stillInPaidPeriod,
        readOnlyWarning: stillInPaidPeriod,
        billingActionRequired: !stillInPaidPeriod,
        effectiveAccessStatus: stillInPaidPeriod ? 'CANCELLED' : 'EXPIRED',
        reason: stillInPaidPeriod
          ? 'Subscription scheduled for cancellation at period end.'
          : 'Cancelled subscription term has ended.',
      };
    }
    case 'PENDING':
      return {
        accessAllowed: false,
        readOnlyWarning: false,
        billingActionRequired: true,
        effectiveAccessStatus: 'PENDING',
        reason: 'Awaiting verified payment settlement before granting entitlements.',
      };
    case 'SUSPENDED':
      return {
        accessAllowed: false,
        readOnlyWarning: false,
        billingActionRequired: true,
        effectiveAccessStatus: 'SUSPENDED',
        reason: 'Subscription suspended due to billing or administrative hold.',
      };
    case 'EXPIRED':
    default:
      return {
        accessAllowed: false,
        readOnlyWarning: false,
        billingActionRequired: true,
        effectiveAccessStatus: 'EXPIRED',
        reason: 'Subscription has expired.',
      };
  }
}

export const PRODUCT_DEFAULT_MODULES: Record<SaasProductCode, string[]> = {
  ERP: [
    'DASHBOARD',
    'REPORT',
    'REPORT_ALL',
    'REPORT_INVENTORY',
    'MASTERS',
    'MASTER_PRODUCT',
    'MASTER_ACCOUNT',
    'MASTER_ASSET',
    'PURCHASE',
    'PURCHASE_ORDER',
    'PURCHASE_GRN',
    'PURCHASE_INVOICE',
    'SALES',
    'SALES_ORDER',
    'SALES_CHALLAN',
    'SALES_INVOICE',
    'INVENTORY',
    'SETTINGS',
    'SETTINGS_USER_ACCESS',
  ],
  CMMS: [
    'dashboard',
    'assets',
    'facility_management',
    'machine_management',
    'spares',
    'suppliers',
    'work_orders',
    'wo_edit',
    'wo_assign',
  ],
  IOT_SCADA: [
    'SCADA_IOT',
    'SCADA_DEVICES',
    'SCADA_ALERTS',
    'dashboard_iot',
    'machine_tab_iot',
  ],
};

export const ADDON_MODULE_GRANTS: Record<
  string,
  { parentProduct: SaasProductCode; modules: string[] }
> = {
  ERP_FINANCE_VOUCHERS: {
    parentProduct: 'ERP',
    modules: [
      'FINANCE',
      'FINANCE_LEDGER',
      'FINANCE_RECEIPT_VOUCHER',
      'FINANCE_PAYMENT_VOUCHER',
      'FINANCE_CONTRA_VOUCHER',
      'FINANCE_JOURNAL_VOUCHER',
      'FINANCE_SETTLEMENT',
      'REPORT_FINANCIAL',
      'REPORT_PROFIT_LOSS',
      'REPORT_BALANCE_SHEET',
    ],
  },
  CMMS_PREVENTIVE_PM: {
    parentProduct: 'CMMS',
    modules: ['schedules', 'wo_approve', 'wo_reject', 'WORK_ORDERS_APPROVE'],
  },
};

export function resolveEffectiveModulesForProduct(
  productCode: SaasProductCode,
  addonCodes: string[],
): string[] {
  const mods = new Set(PRODUCT_DEFAULT_MODULES[productCode] || []);
  for (const code of addonCodes) {
    const grant = ADDON_MODULE_GRANTS[code];
    if (grant && grant.parentProduct === productCode) {
      grant.modules.forEach((m) => mods.add(m));
    }
  }
  return Array.from(mods);
}

export function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function slugifyOrgName(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base || 'org'}-${suffix}`;
}

