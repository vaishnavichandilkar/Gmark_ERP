import { useEffect, useState } from 'react';
import {
  getStoredSaasActiveOrgId,
  getStoredSaasToken,
  saasGetMeApi,
  saasGetOrgDashboardApi,
} from '../services/saasWorkspaceService';

export function readStoredEntitlements() {
  try {
    const raw = localStorage.getItem('saasErpEntitlements');
    if (!raw) {
      return { erpEnabled: true, cmmsEnabled: false, iotEnabled: false };
    }
    const parsed = JSON.parse(raw);
    return {
      erpEnabled: parsed.erpEnabled !== false,
      cmmsEnabled: Boolean(parsed.cmmsEnabled),
      iotEnabled: Boolean(parsed.iotEnabled),
    };
  } catch {
    return { erpEnabled: true, cmmsEnabled: false, iotEnabled: false };
  }
}

export function useProductEntitlements() {
  const [entitlements, setEntitlements] = useState(readStoredEntitlements);

  useEffect(() => {
    const handleUpdate = (event) => {
      if (event?.detail) {
        setEntitlements({
          erpEnabled: event.detail.erpEnabled !== false,
          cmmsEnabled: Boolean(event.detail.cmmsEnabled),
          iotEnabled: Boolean(event.detail.iotEnabled),
        });
        return;
      }
      setEntitlements(readStoredEntitlements());
    };
    const handleStorage = (event) => {
      if (event.key === 'saasErpEntitlements') {
        setEntitlements(readStoredEntitlements());
      }
    };

    window.addEventListener('gmark:entitlements-updated', handleUpdate);
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('gmark:entitlements-updated', handleUpdate);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  useEffect(() => {
    if (!getStoredSaasToken()) return undefined;
    let cancelled = false;

    (async () => {
      try {
        let targetOrgId = getStoredSaasActiveOrgId();
        if (!targetOrgId) {
          const me = await saasGetMeApi();
          targetOrgId =
            me?.activeOrganizationId ||
            me?.organizations?.[0]?.organizationId ||
            '';
        }
        if (!targetOrgId || cancelled) return;
        const dash = await saasGetOrgDashboardApi(targetOrgId);
        if (cancelled) return;
        const cards = Array.isArray(dash?.products) ? dash.products : [];
        if (cards.length > 0) {
          const next = {
            saasManaged: true,
            erpEnabled: Boolean(cards.find((p) => p.productCode === 'ERP')?.isEnabled),
            cmmsEnabled: Boolean(cards.find((p) => p.productCode === 'CMMS')?.isEnabled),
            iotEnabled: Boolean(cards.find((p) => p.productCode === 'IOT_SCADA')?.isEnabled),
          };
          localStorage.setItem('saasErpEntitlements', JSON.stringify(next));
          setEntitlements(next);
        }
      } catch {
        // Keep stored entitlements fallback
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return entitlements;
}

export default useProductEntitlements;
