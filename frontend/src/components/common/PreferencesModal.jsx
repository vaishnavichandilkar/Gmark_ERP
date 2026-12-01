import React, { useCallback, useEffect, useState } from 'react';
import { Sliders, X } from 'lucide-react';
import toast from 'react-hot-toast';
import ProductSelectionGrid from '../saas/ProductSelectionGrid';
import {
  getStoredSaasActiveOrgId,
  getStoredSaasToken,
  launchEntitledProductApi,
  saasDowngradeProductsApi,
  saasGetMeApi,
  saasGetOrgDashboardApi,
  saasStartTrialApi,
  saasUpgradeProductsApi,
} from '../../services/saasWorkspaceService';
import { CMMS_APP_URL } from '../../config/api.config';
import { ROUTES } from '../../constants/routes';

const ALL_CODES = ['ERP', 'CMMS', 'IOT_SCADA'];

function syncSidebarEntitlements(entitlements) {
  try {
    localStorage.setItem('saasErpEntitlements', JSON.stringify(entitlements));
    window.dispatchEvent(new CustomEvent('gmark:entitlements-updated', { detail: entitlements }));
  } catch {
    // ignore storage/event errors
  }
}

export function ProductPreferencesSection() {
  const hasSaasSession = Boolean(getStoredSaasToken());
  const [loading, setLoading] = useState(hasSaasSession);
  const [busyCode, setBusyCode] = useState(null);
  const [orgId, setOrgId] = useState(getStoredSaasActiveOrgId() || '');
  const [orgName, setOrgName] = useState('');
  const [selectedProducts, setSelectedProducts] = useState(() => {
    try {
      const raw = localStorage.getItem('saasErpEntitlements');
      if (raw) {
        const parsed = JSON.parse(raw);
        const list = [];
        if (parsed.erpEnabled !== false) list.push('ERP');
        if (parsed.cmmsEnabled) list.push('CMMS');
        if (parsed.iotEnabled) list.push('IOT_SCADA');
        if (list.length > 0) return list;
      }
    } catch {
      // ignore storage errors
    }
    return ['ERP'];
  });

  const loadEntitlements = useCallback(async () => {
    if (!getStoredSaasToken()) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const me = await saasGetMeApi();
      const targetOrgId =
        me?.activeOrganizationId ||
        getStoredSaasActiveOrgId() ||
        me?.organizations?.[0]?.organizationId ||
        '';
      setOrgId(targetOrgId);
      if (!targetOrgId) return;

      const dash = await saasGetOrgDashboardApi(targetOrgId);
      setOrgName(dash?.organization?.name || '');
      const productCards = Array.isArray(dash?.products) ? dash.products : [];
      const active = productCards.length > 0
        ? productCards
            .filter((item) => Boolean(item?.isEnabled))
            .map((item) => item.productCode)
            .filter((code) => ALL_CODES.includes(code))
        : ALL_CODES.filter((code) => Boolean(dash?.entitlements?.products?.[code]?.isEnabled));
      setSelectedProducts(active.length > 0 ? active : ['ERP']);

      if (productCards.length > 0) {
        const erpItem = productCards.find((p) => p.productCode === 'ERP');
        const cmmsItem = productCards.find((p) => p.productCode === 'CMMS');
        const iotItem = productCards.find((p) => p.productCode === 'IOT_SCADA');
        syncSidebarEntitlements({
          saasManaged: true,
          erpEnabled: Boolean(erpItem?.isEnabled),
          cmmsEnabled: Boolean(cmmsItem?.isEnabled),
          iotEnabled: Boolean(iotItem?.isEnabled),
        });
      }
    } catch {
      // Keep local fallback when SaaS session is absent or expired
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEntitlements();
  }, [loadEntitlements]);

  const handleToggleProduct = async (code) => {
    const isCurrentlySelected = selectedProducts.includes(code);
    if (isCurrentlySelected && selectedProducts.length <= 1) {
      toast.error('At least one product must remain selected');
      return;
    }

    if (!hasSaasSession || !orgId) {
      const next = isCurrentlySelected
        ? selectedProducts.filter((p) => p !== code)
        : [...selectedProducts, code];
      setSelectedProducts(next);
      syncSidebarEntitlements({
        saasManaged: false,
        erpEnabled: next.includes('ERP'),
        cmmsEnabled: next.includes('CMMS'),
        iotEnabled: next.includes('IOT_SCADA'),
      });
      toast.success('Product preference updated.');
      return;
    }

    setBusyCode(code);
    try {
      if (isCurrentlySelected) {
        await saasDowngradeProductsApi(orgId, {
          removeProducts: [code],
          reason: 'Updated via System Preferences',
        });
        toast.success(`${code === 'IOT_SCADA' ? 'IoT SCADA' : code} disabled`);
      } else {
        const res = await saasUpgradeProductsApi(orgId, {
          addProducts: [code],
          confirmTrialUpgrade: true,
        }).catch(async (err) => {
          if (err?.response?.status === 400 || err?.response?.status === 404) {
            return saasStartTrialApi(orgId, [...selectedProducts, code], 'INR');
          }
          throw err;
        });

        if (res?.status === 'UPGRADE_CHECKOUT_REQUIRED') {
          toast.error('Manage plan billing from your SaaS Workspace to enable additional products.');
          window.location.assign(ROUTES.SAAS_DASHBOARD);
          return;
        }
        toast.success(`${code === 'IOT_SCADA' ? 'IoT SCADA' : code} enabled`);
      }
      await loadEntitlements();
    } catch (err) {
      const msg = err?.response?.data?.message;
      toast.error(Array.isArray(msg) ? msg[0] : msg || 'Failed to update product selection');
    } finally {
      setBusyCode(null);
    }
  };

  const handleOpenProduct = async (code) => {
    if (!hasSaasSession || !orgId) {
      const erpToken = localStorage.getItem('token');
      const url = new URL(`${CMMS_APP_URL.replace(/\/+$/, '')}${code === 'IOT_SCADA' ? '/devices' : '/dashboard'}`);
      if (erpToken) url.searchParams.set('erpToken', erpToken);
      window.open(url.toString(), '_blank', 'noopener,noreferrer');
      return;
    }

    try {
      const res = await launchEntitledProductApi({ organizationId: orgId, targetProduct: code });
      if (res?.url) {
        const win = window.open(res.url, '_blank', 'noopener,noreferrer');
        if (!win) {
          window.location.assign(res.url);
        }
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to open selected product');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-gray-900">Select Your Products</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            {orgName
              ? `Choose one or more modules for ${orgName} (multi-select)`
              : 'Choose one or more modules to enable for your workspace (multi-select)'}
          </p>
        </div>
        {loading && <span className="text-xs text-gray-400">Loading...</span>}
      </div>

      <ProductSelectionGrid
        selectedProducts={selectedProducts}
        onToggle={handleToggleProduct}
        busyCode={busyCode}
        disabled={loading}
        onOpenProduct={handleOpenProduct}
      />
    </div>
  );
}

export default function PreferencesModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/50 backdrop-blur-xs"
      />
      <div className="relative z-10 w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gray-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-[#0B3D2E] border border-emerald-200/70 flex items-center justify-center">
              <Sliders size={16} />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">System Preferences</h2>
              <p className="text-xs text-gray-500">Manage workspace product modules</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-6">
          <ProductPreferencesSection />
        </div>
      </div>
    </div>
  );
}
