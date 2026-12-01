import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_SAAS_CATALOG,
  computeCatalogQuote,
  isAddonEligible,
  sanitizeProductList,
} from '../config/saasCatalog.config';
import {
  calculateSaasQuoteApi,
  createCheckoutSessionApi,
  fetchSaasCatalogApi,
} from '../services/saasCatalogService';
import {
  DEFAULT_SELECTION_STATE,
  SAAS_SELECTION_STORAGE_KEY,
  SaasSelectionContext,
  buildSelectionSearchParams,
  loadStoredSelection,
} from './saasSelectionContext';

export default function SaasSelectionProvider({ children }) {
  const [catalog, setCatalog] = useState(DEFAULT_SAAS_CATALOG);
  const [catalogSource, setCatalogSource] = useState('config_preview');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState(null);

  const [selection, setSelection] = useState(loadStoredSelection);
  const [serverQuote, setServerQuote] = useState(null);
  const [quoteSource, setQuoteSource] = useState('config_preview');
  const [quoteLoading, setQuoteLoading] = useState(false);

  const quoteAbortRef = useRef(0);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const res = await fetchSaasCatalogApi();
      if (res?.catalog?.products?.length) {
        setCatalog(res.catalog);
        setCatalogSource(res.source || 'backend');
      } else {
        setCatalogSource('config_preview');
      }
    } catch {
      // Backend optional in standalone web preview mode
      setCatalogSource('config_preview');
      setCatalogError('Live pricing API unreachable; displaying verified catalog configuration.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshCatalog();
  }, [refreshCatalog]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(SAAS_SELECTION_STORAGE_KEY, JSON.stringify(selection));
    } catch {
      // Ignore storage quota errors
    }
  }, [selection]);

  const fallbackQuote = useMemo(
    () => computeCatalogQuote(catalog, selection),
    [catalog, selection],
  );

  useEffect(() => {
    if (catalogSource !== 'backend') {
      setServerQuote(null);
      setQuoteSource('config_preview');
      return;
    }

    const requestId = ++quoteAbortRef.current;
    setQuoteLoading(true);
    calculateSaasQuoteApi(selection)
      .then((res) => {
        if (quoteAbortRef.current !== requestId) return;
        if (res?.quote) {
          setServerQuote(res.quote);
          setQuoteSource('backend');
        }
      })
      .catch(() => {
        if (quoteAbortRef.current !== requestId) return;
        setServerQuote(null);
        setQuoteSource('config_preview');
      })
      .finally(() => {
        if (quoteAbortRef.current === requestId) setQuoteLoading(false);
      });
  }, [catalogSource, selection]);

  const normalizeState = useCallback(
    (updater) => {
      setSelection((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        const products = sanitizeProductList(next.products);
        const addonCodes = (next.addonCodes || []).filter((code) =>
          isAddonEligible(catalog, code, products),
        );
        const extraDevices = products.includes('IOT_SCADA')
          ? Math.max(0, Number(next.extraDevices || 0))
          : 0;
        const planTier =
          next.planTier === 'FREE_TRIAL' && !catalog.trialPolicy?.enabled
            ? 'STANDARD'
            : next.planTier || 'STANDARD';
        return {
          ...prev,
          ...next,
          products,
          addonCodes,
          extraDevices,
          planTier,
          checkoutSession: null,
        };
      });
    },
    [catalog],
  );

  const toggleProduct = useCallback(
    (code) => {
      normalizeState((prev) => {
        const exists = prev.products.includes(code);
        if (exists && prev.products.length === 1) {
          return prev; // Always retain at least one selected product
        }
        const nextProducts = exists
          ? prev.products.filter((p) => p !== code)
          : [...prev.products, code];
        return { ...prev, products: nextProducts };
      });
    },
    [normalizeState],
  );

  const setCombination = useCallback(
    (products, options = {}) => {
      normalizeState((prev) => ({
        ...prev,
        ...options,
        products,
      }));
    },
    [normalizeState],
  );

  const setPlanTier = useCallback(
    (planTier) => normalizeState((prev) => ({ ...prev, planTier })),
    [normalizeState],
  );

  const setBillingCycle = useCallback(
    (billingCycle) => normalizeState((prev) => ({ ...prev, billingCycle })),
    [normalizeState],
  );

  const setCurrency = useCallback(
    (currency) => normalizeState((prev) => ({ ...prev, currency })),
    [normalizeState],
  );

  const toggleAddon = useCallback(
    (addonCode) => {
      normalizeState((prev) => {
        if (!isAddonEligible(catalog, addonCode, prev.products)) return prev;
        const exists = prev.addonCodes.includes(addonCode);
        return {
          ...prev,
          addonCodes: exists
            ? prev.addonCodes.filter((c) => c !== addonCode)
            : [...prev.addonCodes, addonCode],
        };
      });
    },
    [catalog, normalizeState],
  );

  const setExtraSeats = useCallback(
    (val) => normalizeState((prev) => ({ ...prev, extraSeats: Math.max(0, Number(val || 0)) })),
    [normalizeState],
  );

  const setExtraDevices = useCallback(
    (val) => normalizeState((prev) => ({ ...prev, extraDevices: Math.max(0, Number(val || 0)) })),
    [normalizeState],
  );

  const resetSelection = useCallback(() => {
    setSelection({ ...DEFAULT_SELECTION_STATE });
  }, []);

  const startConversionFlow = useCallback(
    async ({ intent = 'trial', navigate, overrides = {} }) => {
      const nextSelection = {
        ...selection,
        ...overrides,
        products: sanitizeProductList(overrides.products || selection.products),
        intent,
      };
      nextSelection.addonCodes = (nextSelection.addonCodes || []).filter((code) =>
        isAddonEligible(catalog, code, nextSelection.products),
      );
      if (!nextSelection.products.includes('IOT_SCADA')) {
        nextSelection.extraDevices = 0;
      }

      let sessionInfo = null;
      try {
        const res = await createCheckoutSessionApi(nextSelection);
        if (res?.sessionId && res?.token) {
          sessionInfo = {
            sessionId: res.sessionId,
            token: res.token,
            expiresAt: res.expiresAt,
            source: res.source || 'backend',
          };
        }
      } catch {
        // Fallback when backend checkout API is offline; destination page still re-validates
        sessionInfo = null;
      }

      const finalState = {
        ...nextSelection,
        checkoutSession: sessionInfo,
      };
      setSelection(finalState);

      const query = buildSelectionSearchParams(finalState, {
        sessionId: sessionInfo?.sessionId,
        token: sessionInfo?.token,
      });

      const targetPath =
        intent === 'contact' || finalState.planTier === 'ENTERPRISE'
          ? `/contact?${query}`
          : intent === 'signin'
            ? `/login?${query}`
            : `/create-account?${query}`;

      if (navigate) {
        navigate(targetPath, { state: { fromSaasSelector: true, intent } });
      }
      return finalState;
    },
    [catalog, selection],
  );

  const value = useMemo(
    () => ({
      catalog,
      catalogSource,
      catalogLoading,
      catalogError,
      selection,
      quote: serverQuote || fallbackQuote,
      quoteSource: serverQuote ? quoteSource : 'config_preview',
      quoteLoading,
      toggleProduct,
      setCombination,
      setPlanTier,
      setBillingCycle,
      setCurrency,
      toggleAddon,
      setExtraSeats,
      setExtraDevices,
      resetSelection,
      startConversionFlow,
      refreshCatalog,
    }),
    [
      catalog,
      catalogSource,
      catalogLoading,
      catalogError,
      selection,
      serverQuote,
      fallbackQuote,
      quoteSource,
      quoteLoading,
      toggleProduct,
      setCombination,
      setPlanTier,
      setBillingCycle,
      setCurrency,
      toggleAddon,
      setExtraSeats,
      setExtraDevices,
      resetSelection,
      startConversionFlow,
      refreshCatalog,
    ],
  );

  return (
    <SaasSelectionContext.Provider value={value}>
      {children}
    </SaasSelectionContext.Provider>
  );
}

