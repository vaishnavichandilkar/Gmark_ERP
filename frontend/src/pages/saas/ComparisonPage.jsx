import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import ProductComparisonTable from '../../components/saas/ProductComparisonTable';
import { ROUTES } from '../../constants/routes';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function ComparisonPage() {
  const navigate = useNavigate();
  const { catalog, selection, startConversionFlow } = useSaasSelection();

  useDocumentMeta({
    title: 'Product Comparison Matrix',
    description:
      'Compare Gmark ERP, Gmark CMMS, Gmark Industrial IoT/SCADA, and Gmark Unified Suite capabilities side-by-side.',
  });

  return (
    <SaasLayout showCatalogNotice>
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
              Capability Comparison
            </span>
            <h1 className="mt-3 font-['Geist_Sans'] text-[34px] font-extrabold tracking-tight text-[#073318] sm:text-[42px]">
              Compare Gmark ERP, CMMS, IoT/SCADA & Unified Suite
            </h1>
            <p className="mt-3 text-[16px] leading-relaxed text-[#4B5563]">
              Every row maps directly to active application modules and Phase 1–4 cross-system
              integrations. Capabilities planned for future control-plane releases are labeled
              explicitly.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
        <ProductComparisonTable comparisonMatrix={catalog.comparisonMatrix || []} />

        <div className="rounded-3xl bg-[#073318] p-6 sm:p-8 text-white flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-wider text-[#B2D534]">
              <CheckCircle2 size={15} />
              <span>Your Selected Stack: {selection.products.join(' + ')}</span>
            </div>
            <h2 className="font-['Geist_Sans'] text-[24px] font-bold">
              Ready to Configure Your Workspace or Talk to Sales?
            </h2>
            <p className="text-[14px] text-emerald-100/85">
              Customize plans in the Combination Builder or carry your selected products straight to
              account setup.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <button
              type="button"
              onClick={() => startConversionFlow({ intent: 'trial', navigate })}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B2D534] px-5 py-3 text-[14px] font-bold text-[#073318] hover:bg-[#c3e34a] cursor-pointer"
            >
              <span>Start With Selected Stack</span>
              <ArrowRight size={16} />
            </button>
            <Link
              to={ROUTES.PRICING}
              className="inline-flex items-center rounded-xl border border-emerald-500 px-5 py-3 text-[14px] font-bold text-white hover:bg-white/10"
            >
              Open Pricing Builder
            </Link>
          </div>
        </div>
      </section>
    </SaasLayout>
  );
}

