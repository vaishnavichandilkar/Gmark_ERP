import { createContext, useContext } from 'react';
import { DEFAULT_SAAS_CATALOG, sanitizeProductList } from '../config/saasCatalog.config.js';

export const SAAS_SELECTION_STORAGE_KEY = 'gmark_saas_selection_v1';

export const DEFAULT_SELECTION_STATE = {
  products: ['ERP'],
  planTier: 'STANDARD',
  billingCycle: 'ANNUAL',
  currency: 'INR',
  addonCodes: [],
  extraSeats: 0,
  extraDevices: 0,
  intent: 'trial',
  checkoutSession: null,
};

export function loadStoredSelection() {
  try {
    if (typeof window === 'undefined') return { ...DEFAULT_SELECTION_STATE };
    const raw = window.sessionStorage.getItem(SAAS_SELECTION_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SELECTION_STATE };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SELECTION_STATE,
      ...parsed,
      products: sanitizeProductList(parsed?.products),
      addonCodes: Array.isArray(parsed?.addonCodes) ? parsed.addonCodes : [],
      extraSeats: Math.max(0, Number(parsed?.extraSeats || 0)),
      extraDevices: Math.max(0, Number(parsed?.extraDevices || 0)),
    };
  } catch {
    return { ...DEFAULT_SELECTION_STATE };
  }
}

export function buildSelectionSearchParams(selection, extraParams = {}) {
  const params = new URLSearchParams();
  params.set('products', sanitizeProductList(selection.products).join(','));
  if (selection.planTier) params.set('tier', selection.planTier);
  if (selection.billingCycle) params.set('cycle', selection.billingCycle);
  if (selection.currency) params.set('currency', selection.currency);
  if (selection.addonCodes?.length > 0) params.set('addons', selection.addonCodes.join(','));
  if (selection.extraSeats > 0) params.set('seats', String(selection.extraSeats));
  if (selection.extraDevices > 0) params.set('devices', String(selection.extraDevices));
  if (selection.intent) params.set('intent', selection.intent);
  if (extraParams.sessionId) params.set('session', extraParams.sessionId);
  if (extraParams.token) params.set('token', extraParams.token);
  return params.toString();
}

export const SaasSelectionContext = createContext({
  catalog: DEFAULT_SAAS_CATALOG,
  catalogSource: 'config_preview',
  catalogLoading: false,
  catalogError: null,
  selection: DEFAULT_SELECTION_STATE,
  quote: null,
  quoteSource: 'config_preview',
  quoteLoading: false,
  toggleProduct: () => {},
  setCombination: () => {},
  setPlanTier: () => {},
  setBillingCycle: () => {},
  setCurrency: () => {},
  toggleAddon: () => {},
  setExtraSeats: () => {},
  setExtraDevices: () => {},
  resetSelection: () => {},
  startConversionFlow: async () => {},
  refreshCatalog: async () => {},
});

export function useSaasSelection() {
  return useContext(SaasSelectionContext);
}

