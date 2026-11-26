import { createContext, useContext, useMemo } from 'react';
import { getSafeUser } from '../utils/user';

export const PermissionContext = createContext(null);

const ACTION_ALIAS_MAP = {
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
};

export const normalizePermissionActionKey = (action = 'view') => {
  return ACTION_ALIAS_MAP[action] || 'canView';
};

export const usePermission = (moduleKey, action = 'view') => {
  const ctx = useContext(PermissionContext);

  const safeCtx = useMemo(() => {
    if (ctx) return ctx;
    const safeUser = getSafeUser();
    const role = (safeUser.role || '').toUpperCase();
    const isAdmin = role === 'ADMIN' || role === 'SELLER' || role === 'SUPERADMIN';
    return {
      loading: false,
      isAdmin,
      isAccessActive: true,
      employeeId: null,
      permissions: {},
      legacyPermissions: safeUser.permissions || {},
      hasPermission: () => isAdmin,
      refreshPermissions: async () => {},
    };
  }, [ctx]);

  const allowed = useMemo(
    () => (moduleKey ? safeCtx.hasPermission(moduleKey, action) : true),
    [safeCtx, moduleKey, action],
  );

  return {
    ...safeCtx,
    allowed,
  };
};

export default usePermission;
