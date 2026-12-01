import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Cpu,
  Layers,
  Lock,
  Package,
  Radio,
  Wrench,
} from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import ProductCard from '../../components/saas/ProductCard';
import CombinationBuilder from '../../components/saas/CombinationBuilder';
import { ROUTES } from '../../constants/routes';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function SaasHomePage() {
  const navigate = useNavigate();
  const { catalog, selection, toggleProduct, setCombination, startConversionFlow } =
    useSaasSelection();

  useDocumentMeta({
    title: 'Modular ERP, CMMS & Industrial IoT Platform',
    description:
      'Gmark Cloud brings ERP, CMMS maintenance, and Industrial IoT/SCADA monitoring into one modular SaaS platform.',
  });

  const handleSelectUnifiedSuite = () => {
    setCombination(['ERP', 'CMMS', 'IOT_SCADA'], { planTier: 'STANDARD' });
    const el = document.getElementById('combination-builder');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <SaasLayout showCatalogNotice>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#E5E7EB] bg-gradient-to-b from-[#F8FAF0] via-white to-[#F8FAF0] py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#D1E2D7] bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#073318] shadow-xs">
                <span className="h-2 w-2 rounded-full bg-[#A6D61F]" />
                <span>Modular Industrial SaaS — Purchase Individual Apps or Unified Suite</span>
              </div>

              <h1 className="font-['Geist_Sans'] text-[36px] font-extrabold leading-[1.1] tracking-tight text-[#073318] sm:text-[48px] lg:text-[54px]">
                One Industrial Platform for{' '}
                <span className="underline decoration-[#B2D534] decoration-4 underline-offset-4">
                  ERP, CMMS & Live SCADA
                </span>
              </h1>

              <p className="max-w-2xl text-[16px] leading-relaxed text-[#4B5563] sm:text-[18px]">
                Run purchasing, GST billing, inventory, preventive maintenance, work orders, and
                real-time PLC telemetry independently—or combine them seamlessly without duplicating
                masters or suppliers.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {catalog.trialPolicy?.enabled && (
                  <button
                    type="button"
                    onClick={() => startConversionFlow({ intent: 'trial', navigate })}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0B3D2E] px-6 py-3.5 text-[15px] font-bold text-white shadow-md hover:bg-[#073318] transition-colors cursor-pointer"
                  >
                    <span>Start {catalog.trialPolicy.durationDays}-Day Free Trial</span>
                    <ArrowRight size={17} />
                  </button>
                )}

                <a
                  href="#combination-builder"
                  className="inline-flex items-center gap-2 rounded-xl border border-[#0B3D2E] bg-white px-6 py-3.5 text-[15px] font-bold text-[#0B3D2E] hover:bg-[#ECFDF5] transition-colors"
                >
                  <Layers size={17} />
                  <span>Build Custom Bundle</span>
                </a>

                <Link
                  to={ROUTES.PRODUCTS}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-[14px] font-semibold text-[#374151] hover:text-[#0B3D2E]"
                >
                  <span>Explore Catalogue</span>
                  <ArrowRight size={15} />
                </Link>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-[13px] font-medium text-[#4B5563]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={15} className="text-[#0B3D2E]" />
                  <span>7 Valid Product Combinations</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Lock size={15} className="text-[#0B3D2E]" />
                  <span>HMAC Cross-Service Security</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Radio size={15} className="text-[#0B3D2E]" />
                  <span>MQTT & Socket.IO Telemetry</span>
                </span>
              </div>
            </div>

            {/* UI Preview Diagram Card (explicitly labeled as UI preview) */}
            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-[#D1E2D7] bg-[#073318] p-6 text-white shadow-xl">
                <div className="flex items-center justify-between border-b border-emerald-800 pb-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#B2D534]">
                    Unified Architecture UI Preview
                  </span>
                  <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100">
                    Live Repository Modules
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  <div className="rounded-xl border border-emerald-700/70 bg-white/10 p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-[14px]">
                        <Package size={16} className="text-[#B2D534]" />
                        <span>Gmark ERP Core</span>
                      </div>
                      <span className="text-[11px] text-emerald-200">54 Module Nodes</span>
                    </div>
                    <p className="mt-1 text-[12px] text-emerald-100/80">
                      Purchase Orders, GRN, Sales Challans, GST Invoices, Vouchers & Assets
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-700/70 bg-white/10 p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-[14px]">
                        <Wrench size={16} className="text-[#B2D534]" />
                        <span>Gmark CMMS Operations</span>
                      </div>
                      <span className="text-[11px] text-emerald-200">Linked Spares & Assets</span>
                    </div>
                    <p className="mt-1 text-[12px] text-emerald-100/80">
                      Machines, Facility Hierarchy, Preventive Schedules, Work Orders & Approvals
                    </p>
                  </div>

                  <div className="rounded-xl border border-emerald-700/70 bg-white/10 p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-[14px]">
                        <Cpu size={16} className="text-[#B2D534]" />
                        <span>Industrial IoT / SCADA</span>
                      </div>
                      <span className="text-[11px] text-emerald-200">117+ PLC Registers</span>
                    </div>
                    <p className="mt-1 text-[12px] text-emerald-100/80">
                      MQTT Ingestion, Real-Time Socket.IO Streams, Alert Escalation & Push Alerts
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSelectUnifiedSuite}
                  className="mt-5 flex w-full items-center justify-between rounded-xl bg-[#B2D534] px-4 py-3 text-[13px] font-bold text-[#073318] hover:bg-[#c3e34a] transition-colors cursor-pointer"
                >
                  <span>Configure Gmark Unified Suite</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Primary Products + Unified Suite */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-8">
          <div>
            <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B3D2E]">
              Product Catalogue
            </span>
            <h2 className="mt-1 font-['Geist_Sans'] text-[28px] font-bold text-[#111827] sm:text-[34px]">
              Choose Individual Applications or Bundle Them
            </h2>
          </div>
          <Link
            to={ROUTES.COMPARE}
            className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#0B3D2E] hover:underline"
          >
            <span>Compare all capabilities side-by-side</span>
            <ArrowRight size={15} />
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {(catalog.products || []).map((prod) => (
            <ProductCard
              key={prod.code}
              product={prod}
              compact
              selected={selection.products.includes(prod.code)}
              onToggleSelect={toggleProduct}
            />
          ))}
        </div>

        {/* Unified Suite Spotlight */}
        {catalog.unifiedSuite && (
          <div className="mt-8 rounded-2xl border border-[#D1E2D7] bg-white p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-2 max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#073318] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#B2D534]">
                  <Layers size={13} />
                  <span>Complete Industrial Suite</span>
                </div>
                <h3 className="font-['Geist_Sans'] text-[24px] font-bold text-[#111827]">
                  {catalog.unifiedSuite.name}
                </h3>
                <p className="text-[14px] text-[#4B5563]">{catalog.unifiedSuite.tagline}</p>
                <div className="grid grid-cols-1 gap-2 pt-2 sm:grid-cols-2">
                  {catalog.unifiedSuite.sharedIntegrationHighlights.map((hl) => (
                    <div key={hl} className="flex items-start gap-2 text-[13px] text-[#374151]">
                      <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                      <span>{hl}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    startConversionFlow({
                      intent: 'trial',
                      navigate,
                      overrides: {
                        products: catalog.unifiedSuite.products,
                        planTier: catalog.trialPolicy?.enabled ? 'FREE_TRIAL' : 'STANDARD',
                      },
                    })
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-6 py-3 text-[14px] font-bold text-white hover:bg-[#073318] transition-colors cursor-pointer"
                >
                  <span>Try Unified Suite</span>
                  <ArrowRight size={16} />
                </button>
                <Link
                  to={ROUTES.PRICING}
                  className="inline-flex items-center justify-center rounded-xl border border-gray-300 px-6 py-2.5 text-[13px] font-bold text-[#111827] hover:border-[#0B3D2E] transition-colors"
                >
                  Customize in Pricing
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Interactive Product Combination Builder */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <CombinationBuilder compactHeader />
      </section>

      {/* Industry Solutions Preview */}
      <section className="border-t border-[#E5E7EB] bg-white py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-8">
            <div>
              <span className="text-[12px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                Solutions by Industry
              </span>
              <h2 className="mt-1 font-['Geist_Sans'] text-[28px] font-bold text-[#111827]">
                Tailored Combinations for Industrial Operations
              </h2>
            </div>
            <Link
              to={ROUTES.SOLUTIONS}
              className="inline-flex items-center gap-1.5 text-[14px] font-bold text-[#0B3D2E] hover:underline"
            >
              <span>View all industry workflows</span>
              <ArrowRight size={15} />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {(catalog.industrySolutions || []).slice(0, 3).map((sol) => (
              <div
                key={sol.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-[#F8FAF0] p-6"
              >
                <div>
                  <div className="flex items-center gap-2 text-[#0B3D2E] font-bold text-[12px] uppercase tracking-wider">
                    <Building2 size={14} />
                    <span>{sol.industry}</span>
                  </div>
                  <h3 className="mt-2 font-['Geist_Sans'] text-[18px] font-bold text-[#111827]">
                    {sol.headline}
                  </h3>
                  <ul className="mt-3 space-y-1.5">
                    {sol.outcomes.map((o) => (
                      <li key={o} className="flex items-start gap-2 text-[13px] text-[#374151]">
                        <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                        <span>{o}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCombination(sol.recommendedProducts, { planTier: 'STANDARD' });
                    navigate(ROUTES.PRICING);
                  }}
                  className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-bold text-[#0B3D2E] hover:underline cursor-pointer self-start"
                >
                  <span>Select recommended stack ({sol.recommendedProducts.join(' + ')})</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
    </SaasLayout>
  );
}

