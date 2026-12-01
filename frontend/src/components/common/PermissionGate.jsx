import React, { useCallback, useEffect, useMemo, useState } from 'react';
import accessControlService from '../../services/accessControlService';
import { getSafeUser } from '../../utils/user';
import {
  PermissionContext,
  usePermission,
} from '../../hooks/usePermission';
import {
  evaluateAnyPermission,
  evaluatePermission,
} from '../../utils/permissionUtils';

export const PermissionProvider = ({ children }) => {
  const [state, setState] = useState({
    loading: true,
    isAdmin: false,
    isAccessActive: true,
    employeeId: null,
    permissions: {},
    legacyPermissions: {},
  });

  const refreshPermissions = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      setState({
        loading: false,
        isAdmin: false,
        isAccessActive: false,
        employeeId: null,
        permissions: {},
        legacyPermissions: {},
      });
      return;
    }

    try {
      const data = await accessControlService.getMyPermissions();
      setState({
        loading: false,
        isAdmin: Boolean(data?.isAdmin),
        isAccessActive: data?.isAccessActive !== false,
        employeeId: data?.employeeId || null,
        permissions: data?.permissions || {},
        legacyPermissions: data?.legacyPermissions || {},
      });
    } catch {
      const safeUser = getSafeUser();
      const role = (safeUser.role || '').toUpperCase();
      setState({
        loading: false,
        isAdmin: role === 'ADMIN' || role === 'SELLER' || role === 'SUPERADMIN',
        isAccessActive: true,
        employeeId: null,
        permissions: {},
        legacyPermissions: safeUser.permissions || {},
      });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('token');
    if (!token) return undefined;

    accessControlService
      .getMyPermissions()
      .then((data) => {
        if (!active) return;
        setState({
          loading: false,
          isAdmin: Boolean(data?.isAdmin),
          isAccessActive: data?.isAccessActive !== false,
          employeeId: data?.employeeId || null,
          permissions: data?.permissions || {},
          legacyPermissions: data?.legacyPermissions || {},
        });
      })
      .catch(() => {
        if (!active) return;
        const safeUser = getSafeUser();
        const role = (safeUser.role || '').toUpperCase();
        setState({
          loading: false,
          isAdmin: role === 'ADMIN' || role === 'SELLER' || role === 'SUPERADMIN',
          isAccessActive: true,
          employeeId: null,
          permissions: {},
          legacyPermissions: safeUser.permissions || {},
        });
      });

    return () => {
      active = false;
    };
  }, []);

  const hasPermission = useCallback(
    (moduleKey, action = 'view') => evaluatePermission(state, moduleKey, action),
    [state],
  );

  const hasAnyPermission = useCallback(
    (moduleKeys = [], action = 'view') => evaluateAnyPermission(state, moduleKeys, action),
    [state],
  );

  const value = useMemo(
    () => ({
      ...state,
      hasPermission,
      hasAnyPermission,
      refreshPermissions,
    }),
    [state, hasPermission, hasAnyPermission, refreshPermissions],
  );

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
};

/**
 * Declarative permission wrapper component:
 * <Can module="REPORT_PURCHASE_OUTSTANDING" action="export">
 *   <button>Export</button>
 * </Can>
 */
export const Can = ({
  module,
  action = 'view',
  mode = 'hide',
  fallback = null,
  children,
}) => {
  const { allowed, loading } = usePermission(module, action);

  if (loading && mode === 'hide') {
    return null;
  }

  if (!allowed) {
    if (mode === 'disable' && React.isValidElement(children)) {
      return React.cloneElement(children, {
        disabled: true,
        title:
          children.props?.title || 'You do not have permission for this action',
        className: `${children.props?.className || ''} opacity-50 cursor-not-allowed pointer-events-none`.trim(),
      });
    }
    return fallback;
  }

  return children;
};
