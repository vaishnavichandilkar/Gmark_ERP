import React from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { buildSelectionSearchParams } from '../../context/saasSelectionContext';

export default function SaasFooter() {
  const { selection, catalogSource, catalogLoading, refreshCatalog } = useSaasSelection();
  const query = buildSelectionSearchParams(selection);

  return (
    <footer className="border-t border-[#E5E7EB] bg-[#073318] text-emerald-50">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <div className="font-['Geist_Sans'] text-[20px] font-bold text-white">
              Gmark <span className="text-[#B2D534]">Cloud</span>
            </div>
            <p className="text-[13px] leading-relaxed text-emerald-100/80 font-['Plus_Jakarta_Sans']">
              Modular ERP, CMMS, and Industrial IoT/SCADA software built for manufacturing plants,
              warehouses, and multi-site industrial operations.
            </p>
            <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-700/80 bg-emerald-950/60 px-3 py-1.5 text-[12px] text-emerald-100">
              <ShieldCheck size={14} className="text-[#B2D534]" />
              <span>
                {catalogSource === 'backend'
                  ? 'Live Server Catalog Connected'
                  : 'Preview Mode (Central Config)'}
              </span>
              {catalogSource !== 'backend' && (
                <button
                  type="button"
                  onClick={refreshCatalog}
                  disabled={catalogLoading}
                  title="Retry connecting to SaaS catalog backend"
                  className="ml-1 inline-flex items-center text-[#B2D534] hover:underline cursor-pointer"
                >
                  <RefreshCw size={12} className={catalogLoading ? 'animate-spin' : ''} />
                </button>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-[12px] font-bold uppercase tracking-wider text-[#B2D534]">
              Products
            </h3>
            <ul className="space-y-2 text-[13px] text-emerald-100/85">
              <li>
                <Link to={ROUTES.PRODUCTS} className="hover:text-white transition-colors">
                  Product Catalogue & Selector
                </Link>
              </li>
              <li>
                <Link to={ROUTES.PRODUCT_ERP} className="hover:text-white transition-colors">
                  Gmark ERP
                </Link>
              </li>
              <li>
                <Link to={ROUTES.PRODUCT_CMMS} className="hover:text-white transition-colors">
                  Gmark CMMS
                </Link>
              </li>
              <li>
                <Link to={ROUTES.PRODUCT_IOT} className="hover:text-white transition-colors">
                  Gmark Industrial IoT / SCADA
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-[12px] font-bold uppercase tracking-wider text-[#B2D534]">
              Evaluate & Buy
            </h3>
            <ul className="space-y-2 text-[13px] text-emerald-100/85">
              <li>
                <Link to={ROUTES.SOLUTIONS} className="hover:text-white transition-colors">
                  Solutions by Industry
                </Link>
              </li>
              <li>
                <Link to={ROUTES.PRICING} className="hover:text-white transition-colors">
                  Pricing & Combination Builder
                </Link>
              </li>
              <li>
                <Link to={ROUTES.COMPARE} className="hover:text-white transition-colors">
                  Feature Comparison
                </Link>
              </li>
              <li>
                <Link to={`${ROUTES.CONTACT_SALES}?${query}`} className="hover:text-white transition-colors">
                  Contact Sales
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="mb-3 text-[12px] font-bold uppercase tracking-wider text-[#B2D534]">
              Account & Onboarding
            </h3>
            <ul className="space-y-2 text-[13px] text-emerald-100/85">
              <li>
                <Link to={`${ROUTES.CREATE_ACCOUNT}?${query}`} className="hover:text-white transition-colors">
                  Create Workspace Account
                </Link>
              </li>
              <li>
                <Link to={`${ROUTES.LOGIN}?${query}`} className="hover:text-white transition-colors">
                  Sign In to Workspace
                </Link>
              </li>
              <li>
                <Link to={ROUTES.SIGNUP} className="hover:text-white transition-colors">
                  ERP Seller KYC Onboarding
                </Link>
              </li>
              <li>
                <Link to={ROUTES.LANDING} className="hover:text-white transition-colors">
                  Legacy Portal Entry
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-emerald-800/80 pt-6 text-[12px] text-emerald-200/70 sm:flex-row sm:items-center">
          <span>
            © {new Date().getFullYear()} Gmark Technologies. Modular Enterprise & Industrial SaaS Platform.
          </span>
          <span>
            Capabilities advertised reflect active ERP, CMMS & SCADA modules; SaaS billing activation in Phase 3+.
          </span>
        </div>
      </div>
    </footer>
  );
}

