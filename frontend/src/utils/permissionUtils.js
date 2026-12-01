export const ACTION_ALIAS_MAP = {
  add: 'canAdd',
  create: 'canAdd',
  can_add: 'canAdd',
  canAdd: 'canAdd',
  edit: 'canEdit',
  update: 'canEdit',
  can_edit: 'canEdit',
  canEdit: 'canEdit',
  delete: 'canDelete',
  remove: 'canDelete',
  can_delete: 'canDelete',
  canDelete: 'canDelete',
  view: 'canView',
  read: 'canView',
  list: 'canView',
  can_view: 'canView',
  canView: 'canView',
  print: 'canPrint',
  can_print: 'canPrint',
  canPrint: 'canPrint',
  import: 'canImport',
  can_import: 'canImport',
  canImport: 'canImport',
  export: 'canExport',
  can_export: 'canExport',
  canExport: 'canExport',
  approve: 'canApprove',
  can_approve: 'canApprove',
  canApprove: 'canApprove',
  report: 'canReport',
  can_report: 'canReport',
  canReport: 'canReport',
};

const CHILD_TO_PARENT_MODULE_MAP = {
  WORK_ORDERS_MANAGE: 'WORK_ORDERS',
  WORK_ORDERS_APPROVE: 'WORK_ORDERS',
  WORK_ORDERS_REPORT: 'WORK_ORDERS',
  SCADA_DEVICES: 'SCADA_IOT',
  SCADA_ALERTS: 'SCADA_IOT',
  MAINTENANCE_SCHEDULES: 'WORK_ORDERS',
  PURCHASE_ORDER: 'PURCHASE',
  PURCHASE_GRN: 'PURCHASE',
  PURCHASE_INVOICE: 'PURCHASE',
  SALES_ORDER: 'SALES',
  SALES_CHALLAN: 'SALES',
  SALES_INVOICE: 'SALES',
  MASTER_GROUP: 'MASTERS',
  MASTER_VERTICAL: 'MASTERS',
  MASTER_COST_CENTRE: 'MASTERS',
  MASTER_SHIFT: 'MASTERS',
  MASTER_EMPLOYEE: 'MASTERS',
  MASTER_ACCOUNT: 'MASTERS',
  MASTER_UNIT: 'MASTERS',
  MASTER_CATEGORY: 'MASTERS',
  MASTER_HSN: 'MASTERS',
  MASTER_TDS: 'MASTERS',
  MASTER_PRODUCT: 'MASTERS',
  MASTER_PROJECT: 'MASTERS',
  MASTER_ASSET: 'MASTERS',
  FINANCE_LEDGER: 'FINANCE',
  FINANCE_RECEIPT_VOUCHER: 'FINANCE',
  FINANCE_PAYMENT_VOUCHER: 'FINANCE',
  FINANCE_CONTRA_VOUCHER: 'FINANCE',
  FINANCE_JOURNAL_VOUCHER: 'FINANCE',
  FINANCE_SETTLEMENT: 'FINANCE',
  SETTINGS_SYSTEM: 'SETTINGS',
  SETTINGS_USER_ACCESS: 'SETTINGS',
  REPORT_ALL: 'REPORT',
  REPORT_PURCHASE: 'REPORT',
  REPORT_PURCHASE_SUMMARY: 'REPORT_PURCHASE',
  REPORT_PURCHASE_OUTSTANDING: 'REPORT_PURCHASE',
  REPORT_SALES: 'REPORT',
  REPORT_SALES_OVERALL: 'REPORT_SALES',
  REPORT_CUSTOMER_SALES: 'REPORT_SALES',
  REPORT_SALES_OUTSTANDING: 'REPORT_SALES',
  REPORT_FINANCIAL: 'REPORT',
  REPORT_PROFIT_LOSS: 'REPORT_FINANCIAL',
  REPORT_BALANCE_SHEET: 'REPORT_FINANCIAL',
};

const PARENT_TO_CHILD_MODULES_MAP = {
  REPORT: [
    'REPORT_ALL', 'REPORT_PURCHASE', 'REPORT_PURCHASE_SUMMARY', 'REPORT_PURCHASE_OUTSTANDING',
    'REPORT_SALES', 'REPORT_SALES_OVERALL', 'REPORT_CUSTOMER_SALES', 'REPORT_SALES_OUTSTANDING',
    'REPORT_FINANCIAL', 'REPORT_PROFIT_LOSS', 'REPORT_BALANCE_SHEET',
  ],
  MASTERS: [
    'MASTER_GROUP', 'MASTER_VERTICAL', 'MASTER_COST_CENTRE', 'MASTER_SHIFT',
    'MASTER_EMPLOYEE', 'MASTER_ACCOUNT', 'MASTER_UNIT', 'MASTER_CATEGORY',
    'MASTER_HSN', 'MASTER_TDS', 'MASTER_PRODUCT', 'MASTER_PROJECT', 'MASTER_ASSET',
  ],
  PURCHASE: ['PURCHASE_ORDER', 'PURCHASE_GRN', 'PURCHASE_INVOICE'],
  SALES: ['SALES_ORDER', 'SALES_CHALLAN', 'SALES_INVOICE'],
  FINANCE: [
    'FINANCE_LEDGER', 'FINANCE_RECEIPT_VOUCHER', 'FINANCE_PAYMENT_VOUCHER',
    'FINANCE_CONTRA_VOUCHER', 'FINANCE_JOURNAL_VOUCHER', 'FINANCE_SETTLEMENT',
  ],
  SETTINGS: ['SETTINGS_SYSTEM', 'SETTINGS_USER_ACCESS'],
  WORK_ORDERS: ['WORK_ORDERS_MANAGE', 'WORK_ORDERS_APPROVE', 'WORK_ORDERS_REPORT'],
  SCADA_IOT: ['SCADA_DEVICES', 'SCADA_ALERTS'],
  INVENTORY: ['INVENTORY', 'MASTER_PRODUCT', 'PURCHASE_ORDER', 'PURCHASE_GRN'],
};

export const normalizePermissionActionKey = (action = 'view') => {
  const key = typeof action === 'string' ? action.trim() : 'view';
  return ACTION_ALIAS_MAP[key] || ACTION_ALIAS_MAP[key.toLowerCase()] || 'canView';
};

export const isRoleAllowed = (role, allowedRoles = []) => {
  if (!allowedRoles || allowedRoles.length === 0) return true;
  const normalizedRole = (role || '').toString().toUpperCase();
  return allowedRoles.some((allowed) => {
    const target = (allowed || '').toString().toUpperCase();
    if (target === normalizedRole) return true;
    if ((target === 'ADMIN' || target === 'SELLER') && (normalizedRole === 'ADMIN' || normalizedRole === 'SELLER')) {
      return true;
    }
    if ((target === 'USER' || target === 'OPERATOR') && (normalizedRole === 'USER' || normalizedRole === 'OPERATOR')) {
      return true;
    }
    return false;
  });
};

const checkModFlag = (mod, flagName) => {
  if (!mod) return false;
  if (mod[flagName] === true) return true;
  if (flagName === 'canApprove') {
    return Boolean(mod.canApprove || mod.canEdit || mod.canView || mod.canAdd);
  }
  if (flagName === 'canReport') {
    return Boolean(mod.canReport || mod.canView || mod.canExport || mod.canPrint);
  }
  return false;
};

export const evaluatePermission = (state = {}, moduleKey, action = 'view') => {
  if (state.isAdmin) return true;
  if (state.isAccessActive === false) return false;
  if (!moduleKey) return true;

  const permissions = state.permissions || {};
  const flagName = normalizePermissionActionKey(action);

  if (moduleKey === 'WORK_ORDERS' && flagName === 'canApprove') {
    const woApprove = permissions.WORK_ORDERS_APPROVE;
    if (woApprove) {
      return Boolean(woApprove.canView || woApprove.canEdit || woApprove.canAdd || woApprove.canApprove);
    }
    const wo = permissions.WORK_ORDERS;
    return Boolean(wo?.canApprove || wo?.canEdit);
  }

  if (moduleKey === 'WORK_ORDERS' && flagName === 'canReport') {
    const woReport = permissions.WORK_ORDERS_REPORT;
    if (woReport) {
      return Boolean(woReport.canView || woReport.canExport || woReport.canPrint || woReport.canReport);
    }
    const wo = permissions.WORK_ORDERS;
    return Boolean(wo?.canReport || wo?.canView || wo?.canExport || wo?.canPrint);
  }

  const exactMod = permissions[moduleKey];
  if (exactMod && checkModFlag(exactMod, flagName)) {
    return true;
  }

  // Fallback to parent module only when no explicit sub-module row overrides it
  const parentKey = CHILD_TO_PARENT_MODULE_MAP[moduleKey];
  if (!exactMod && parentKey && permissions[parentKey]) {
    if (checkModFlag(permissions[parentKey], flagName)) {
      return true;
    }
  }

  // Parent section visibility: if any child module under this group grants view, show the group
  const childKeys = PARENT_TO_CHILD_MODULES_MAP[moduleKey];
  if (Array.isArray(childKeys) && flagName === 'canView') {
    for (const childKey of childKeys) {
      if (permissions[childKey] && permissions[childKey].canView === true) {
        return true;
      }
    }
  }

  if (
    Object.keys(permissions).length === 0 &&
    state.legacyPermissions &&
    typeof state.legacyPermissions === 'object'
  ) {
    const lowerKey = moduleKey.toLowerCase();
    const legacyMatch = Object.keys(state.legacyPermissions).find((k) =>
      lowerKey.startsWith(k.toLowerCase().replace(/s$/, '')),
    );
    if (legacyMatch && state.legacyPermissions[legacyMatch]) {
      const legacyFlag =
        flagName === 'canAdd'
          ? 'canCreate'
          : flagName === 'canEdit'
            ? 'canUpdate'
            : flagName;
      return Boolean(state.legacyPermissions[legacyMatch][legacyFlag]);
    }
  }

  return false;
};

export const evaluateAnyPermission = (state = {}, moduleKeys = [], action = 'view') => {
  if (!Array.isArray(moduleKeys) || moduleKeys.length === 0) return true;
  return moduleKeys.some((key) => evaluatePermission(state, key, action));
};
