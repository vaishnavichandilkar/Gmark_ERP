import React from 'react';
import SaasNavbar from './SaasNavbar';
import SaasFooter from './SaasFooter';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default function SaasLayout({ children, showCatalogNotice = false }) {
  const { catalogSource, catalogLoading, catalogError, refreshCatalog } = useSaasSelection();

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAF0] text-[#111827] font-['Plus_Jakarta_Sans']">
      <SaasNavbar />

      {showCatalogNotice && catalogSource !== 'backend' && catalogError && (
        <div
          role="status"
          className="border-b border-amber-200 bg-amber-50/90 px-4 py-2 text-[12px] text-amber-900"
        >
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle size={14} className="shrink-0 text-amber-600" />
              <span>
                <strong>Catalog Preview Mode:</strong> {catalogError} Final pricing is always
                re-validated by the SaaS backend during checkout.
              </span>
            </div>
            <button
              type="button"
              onClick={refreshCatalog}
              disabled={catalogLoading}
              className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer"
            >
              <RefreshCw size={12} className={catalogLoading ? 'animate-spin' : ''} />
              <span>Retry API</span>
            </button>
          </div>
        </div>
      )}

      <main id="saas-main-content" className="flex-1">
        {children}
      </main>

      <SaasFooter />
    </div>
  );
}

