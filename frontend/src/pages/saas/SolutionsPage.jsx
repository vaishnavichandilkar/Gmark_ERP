import React from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Building2, CheckCircle2 } from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import { ROUTES } from '../../constants/routes';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function SolutionsPage() {
  const navigate = useNavigate();
  const { catalog, setCombination, startConversionFlow } = useSaasSelection();

  useDocumentMeta({
    title: 'Solutions by Industry',
    description:
      'Discover recommended ERP, CMMS, and Industrial IoT/SCADA stacks tailored to manufacturing, utilities, facilities, and distribution.',
  });

  const handleLoadSolution = (products) => {
    setCombination(products, { planTier: 'STANDARD' });
    navigate(ROUTES.PRICING);
  };

  return (
    <SaasLayout showCatalogNotice>
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
              <Building2 size={13} />
              <span>Solutions by Industry</span>
            </span>
            <h1 className="mt-3 font-['Geist_Sans'] text-[34px] font-extrabold tracking-tight text-[#073318] sm:text-[42px]">
              Recommended Product Stacks Across Industrial Verticals
            </h1>
            <p className="mt-3 text-[16px] leading-relaxed text-[#4B5563]">
              Start directly with an industry-matched configuration of ERP, CMMS, and Industrial
              IoT/SCADA modules.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-6">
        {(catalog.industrySolutions || []).map((sol) => (
          <article
            key={sol.id}
            className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-sm"
          >
            <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-4 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-[#F3F7EA] px-3 py-1 text-[12px] font-bold text-[#073318]">
                    {sol.industry}
                  </span>
                  {sol.recommendedProducts.map((code) => (
                    <span
                      key={code}
                      className="rounded-md bg-[#0B3D2E] px-2.5 py-0.5 text-[11px] font-bold text-white"
                    >
                      {code === 'IOT_SCADA' ? 'IoT / SCADA' : code}
                    </span>
                  ))}
                </div>

                <h2 className="font-['Geist_Sans'] text-[22px] font-bold text-[#111827] sm:text-[26px]">
                  {sol.headline}
                </h2>

                <div className="grid grid-cols-1 gap-4 pt-1 md:grid-cols-2">
                  <div className="rounded-2xl bg-amber-50/70 p-4 border border-amber-100">
                    <div className="text-[12px] font-bold uppercase tracking-wider text-amber-900 mb-2">
                      Operational Challenges
                    </div>
                    <ul className="space-y-2">
                      {sol.challenges.map((c) => (
                        <li key={c} className="flex items-start gap-2 text-[13px] text-amber-950">
                          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-amber-600" />
                          <span>{c}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl bg-[#ECFDF5]/60 p-4 border border-emerald-100">
                    <div className="text-[12px] font-bold uppercase tracking-wider text-[#065F46] mb-2">
                      Gmark Capabilities Applied
                    </div>
                    <ul className="space-y-2">
                      {sol.outcomes.map((o) => (
                        <li key={o} className="flex items-start gap-2 text-[13px] text-[#064E3B]">
                          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                          <span>{o}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 lg:w-[230px] shrink-0">
                <button
                  type="button"
                  onClick={() => handleLoadSolution(sol.recommendedProducts)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-4 py-3 text-[13px] font-bold text-white hover:bg-[#073318] transition-colors cursor-pointer"
                >
                  <span>Configure Stack & Price</span>
                  <ArrowRight size={15} />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    startConversionFlow({
                      intent: 'contact',
                      navigate,
                      overrides: { products: sol.recommendedProducts, planTier: 'ENTERPRISE' },
                    })
                  }
                  className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-[13px] font-semibold text-[#374151] hover:border-[#0B3D2E] cursor-pointer"
                >
                  Talk to Industry Specialist
                </button>
              </div>
            </div>
          </article>
        ))}
      </section>
    </SaasLayout>
  );
}

