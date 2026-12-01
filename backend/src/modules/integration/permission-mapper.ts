export interface ErpPermissionFlags {
  canAdd: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canView: boolean;
  canPrint: boolean;
  canImport: boolean;
  canExport: boolean;
}

export interface CmmsMappedPermission {
  moduleId: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canImport: boolean;
  canExport: boolean;
  canPrint: boolean;
}

export interface RoleMappingResult {
  cmmsRole: 'SUPER_ADMIN' | 'SOCIETY_ADMIN' | 'OPERATOR' | 'VIEWER';
  isCompanyAdmin: boolean;
  isPlatformOwner: boolean;
}

/** Maps ERP user roles to tenant-scoped CMMS roles without privilege escalation. */
export function mapErpRoleToCmms(role: string): RoleMappingResult {
  const upper = (role || '').toUpperCase();
  if (upper === 'SUPERADMIN') {
    return {
      cmmsRole: 'SUPER_ADMIN',
      isCompanyAdmin: true,
      isPlatformOwner: true,
    };
  }
  if (upper === 'SELLER' || upper === 'ADMIN' || upper === 'ADMINISTRATOR') {
    return {
      cmmsRole: 'SUPER_ADMIN',
      isCompanyAdmin: true,
      isPlatformOwner: false,
    };
  }
  if (upper === 'OPERATOR' || upper === 'USER') {
    return {
      cmmsRole: 'OPERATOR',
      isCompanyAdmin: false,
      isPlatformOwner: false,
    };
  }
  return {
    cmmsRole: 'VIEWER',
    isCompanyAdmin: false,
    isPlatformOwner: false,
  };
}

/** Converts ERP ModulesMaster permissions into CMMS module permission tuples. */
export function mapErpModulesToCmms(
  erpPermissions: Record<string, ErpPermissionFlags>,
  isAdminOrOwner: boolean,
): CmmsMappedPermission[] {
  const allCmmsModules = [
    'dashboard',
    'dashboard_iot',
    'assets',
    'machine_management',
    'facility_management',
    'master_employee',
    'spares',
    'suppliers',
    'work_orders',
    'wo_edit',
    'wo_assign',
    'wo_approve',
    'wo_reject',
    'wo_delete',
    'schedules',
    'manage_access',
    'user_management',
  ];

  if (isAdminOrOwner) {
    return allCmmsModules.map((moduleId) => ({
      moduleId,
      canView: true,
      canCreate: true,
      canEdit: true,
      canDelete: true,
      canImport: true,
      canExport: true,
      canPrint: true,
    }));
  }

  const get = (key: string): ErpPermissionFlags | undefined =>
    erpPermissions[key];

  const mergeFlags = (
    keys: string[],
  ): Omit<CmmsMappedPermission, 'moduleId'> => {
    const acc = {
      canView: false,
      canCreate: false,
      canEdit: false,
      canDelete: false,
      canImport: false,
      canExport: false,
      canPrint: false,
    };
    for (const k of keys) {
      const f = get(k);
      if (!f) continue;
      acc.canView = acc.canView || Boolean(f.canView);
      acc.canCreate = acc.canCreate || Boolean(f.canAdd);
      acc.canEdit = acc.canEdit || Boolean(f.canEdit);
      acc.canDelete = acc.canDelete || Boolean(f.canDelete);
      acc.canImport = acc.canImport || Boolean(f.canImport);
      acc.canExport = acc.canExport || Boolean(f.canExport);
      acc.canPrint = acc.canPrint || Boolean(f.canPrint);
    }
    return acc;
  };

  const woBase = mergeFlags(['WORK_ORDERS', 'WORK_ORDERS_MANAGE']);
  const woApprove = get('WORK_ORDERS_APPROVE');
  const woReport = mergeFlags(['WORK_ORDERS_REPORT', 'REPORT']);

  const mapped: CmmsMappedPermission[] = [
    { moduleId: 'dashboard', ...mergeFlags(['DASHBOARD']) },
    {
      moduleId: 'dashboard_iot',
      ...mergeFlags(['SCADA_IOT', 'SCADA_DEVICES', 'SCADA_ALERTS', 'DASHBOARD']),
    },
    { moduleId: 'assets', ...mergeFlags(['MASTER_ASSET']) },
    { moduleId: 'machine_management', ...mergeFlags(['MASTER_ASSET']) },
    { moduleId: 'facility_management', ...mergeFlags(['MASTER_COST_CENTRE', 'MASTER_VERTICAL']) },
    { moduleId: 'master_employee', ...mergeFlags(['MASTER_EMPLOYEE']) },
    { moduleId: 'spares', ...mergeFlags(['MASTER_PRODUCT', 'INVENTORY']) },
    { moduleId: 'suppliers', ...mergeFlags(['MASTER_ACCOUNT', 'PURCHASE_ORDER']) },
    {
      moduleId: 'work_orders',
      ...woBase,
      canExport: woBase.canExport || woReport.canExport || woReport.canView,
      canPrint: woBase.canPrint || woReport.canPrint,
    },
    { moduleId: 'wo_edit', ...woBase },
    { moduleId: 'wo_assign', ...woBase },
    {
      moduleId: 'wo_approve',
      canView: Boolean(woApprove?.canView || woBase.canView),
      canCreate: Boolean(woApprove?.canAdd || woApprove?.canEdit),
      canEdit: Boolean(woApprove?.canEdit || woApprove?.canAdd || woBase.canEdit),
      canDelete: false,
      canImport: false,
      canExport: false,
      canPrint: false,
    },
    {
      moduleId: 'wo_reject',
      canView: Boolean(woApprove?.canView || woBase.canView),
      canCreate: Boolean(woApprove?.canAdd || woApprove?.canEdit),
      canEdit: Boolean(woApprove?.canEdit || woApprove?.canAdd || woBase.canEdit),
      canDelete: false,
      canImport: false,
      canExport: false,
      canPrint: false,
    },
    { moduleId: 'wo_delete', ...woBase },
    { moduleId: 'schedules', ...woBase },
    { moduleId: 'manage_access', ...mergeFlags(['SETTINGS_USER_ACCESS']) },
    { moduleId: 'user_management', ...mergeFlags(['SETTINGS_USER_ACCESS']) },
  ];

  return mapped;
}

