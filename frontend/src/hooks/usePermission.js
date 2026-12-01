import { createContext, useContext, useMemo } from 'react';
import { getSafeUser } from '../utils/user';
import {
  evaluateAnyPermission,
  normalizePermissionActionKey,
} from '../utils/permissionUtils';

export const PermissionContext = createContext(null);

export { normalizePermissionActionKey };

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
      hasAnyPermission: () => isAdmin,
      refreshPermissions: async () => {},
    };
  }, [ctx]);

  const allowed = useMemo(() => {
    if (!moduleKey) return true;
    if (Array.isArray(moduleKey)) {
      return safeCtx.hasAnyPermission
        ? safeCtx.hasAnyPermission(moduleKey, action)
        : evaluateAnyPermission(safeCtx, moduleKey, action);
    }
    return safeCtx.hasPermission(moduleKey, action);
  }, [safeCtx, moduleKey, action]);

  return {
    ...safeCtx,
    allowed,
  };
};

export default usePermission;
