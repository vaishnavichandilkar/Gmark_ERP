import React, { useCallback, useEffect, useMemo, useState } from 'react';
import accessControlService from '../../services/accessControlService';
import { getSafeUser } from '../../utils/user';
import {
  PermissionContext,
  normalizePermissionActionKey,
  usePermission,
} from '../../hooks/usePermission';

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
    (moduleKey, action = 'view') => {
      if (state.isAdmin) return true;
      if (!state.isAccessActive) return false;
      if (!moduleKey) return true;

      const flagName = normalizePermissionActionKey(action);
      const exactMod = state.permissions?.[moduleKey];
      if (exactMod && exactMod[flagName] === true) {
        return true;
      }

      if (
        Object.keys(state.permissions || {}).length === 0 &&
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
    },
    [state],
  );

  const value = useMemo(
    () => ({
      ...state,
      hasPermission,
      refreshPermissions,
    }),
    [state, hasPermission, refreshPermissions],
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
