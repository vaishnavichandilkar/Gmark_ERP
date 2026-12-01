import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers, ShieldCheck } from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import ProductCard from '../../components/saas/ProductCard';
import CombinationBuilder from '../../components/saas/CombinationBuilder';
import { ROUTES } from '../../constants/routes';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function ProductsOverviewPage() {
  const { catalog, selection, toggleProduct, setCombination } = useSaasSelection();

  useDocumentMeta({
    title: 'Products Catalogue',
    description:
      'Explore Gmark ERP, Gmark CMMS, Gmark Industrial IoT/SCADA, and Gmark Unified Suite.',
  });

  return (
    <SaasLayout showCatalogNotice>
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
              <Layers size={13} />
              <span>Gmark Product Catalogue</span>
            </span>
            <h1 className="mt-3 font-['Geist_Sans'] text-[34px] font-extrabold tracking-tight text-[#073318] sm:text-[42px]">
              Modular Software Engineered for Industrial Operations
            </h1>
            <p className="mt-3 text-[16px] leading-relaxed text-[#4B5563]">
              Start with any single Gmark application or compose a connected stack across business
              accounting, asset reliability, and real-time SCADA telemetry.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {(catalog.products || []).map((product) => (
            <ProductCard
              key={product.code}
              product={product}
              selected={selection.products.includes(product.code)}
              onToggleSelect={toggleProduct}
            />
          ))}
        </div>

        {/* All 7 Valid Combinations Showcase */}
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
            <div>
              <h2 className="font-['Geist_Sans'] text-[24px] font-bold text-[#111827]">
                Supported Product Combinations
              </h2>
              <p className="text-[14px] text-[#4B5563]">
                Every customer workspace supports single-product, dual-product, or full Unified
                Suite subscriptions configured without duplicating business services.
              </p>
            </div>
            <Link
              to={ROUTES.COMPARE}
              className="inline-flex items-center gap-1 text-[13px] font-bold text-[#0B3D2E] hover:underline"
            >
              <span>Compare feature matrix</span>
              <ArrowRight size={14} />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Object.values(catalog.combinations || {}).map((combo) => (
              <div
                key={combo.code}
                className="flex flex-col justify-between rounded-2xl border border-gray-200 bg-[#F8FAF0] p-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                      {combo.products.length} {combo.products.length === 1 ? 'Product' : 'Products'}
                    </span>
                    {combo.bundleDiscountPct > 0 && (
                      <span className="rounded-full bg-[#B2D534] px-2 py-0.5 text-[10px] font-extrabold text-[#073318]">
                        Save {combo.bundleDiscountPct}%
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 font-['Geist_Sans'] text-[16px] font-bold text-[#111827]">
                    {combo.label}
                  </h3>
                  <p className="mt-1 text-[12px] text-[#4B5563]">{combo.summary}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCombination(combo.products);
                    const el = document.getElementById('combination-builder');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="mt-4 inline-flex items-center gap-1 text-[12px] font-bold text-[#0B3D2E] hover:underline cursor-pointer"
                >
                  <ShieldCheck size={14} />
                  <span>Load in Combination Builder</span>
                </button>
              </div>
            ))}
          </div>
        </div>

        <CombinationBuilder />
      </section>
    </SaasLayout>
  );
}

