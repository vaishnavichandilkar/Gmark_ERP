import React, { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Layers } from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import CombinationBuilder from '../../components/saas/CombinationBuilder';
import { ROUTES } from '../../constants/routes';
import {
  computeCatalogQuote,
  formatCatalogMoney,
  sanitizeProductList,
} from '../../config/saasCatalog.config';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function PricingPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    catalog,
    selection,
    setCombination,
    setBillingCycle,
    setCurrency,
    startConversionFlow,
  } = useSaasSelection();

  useDocumentMeta({
    title: 'Pricing & Combination Builder',
    description:
      'Transparent modular SaaS pricing for Gmark ERP, CMMS, and Industrial IoT/SCADA with monthly, annual, add-on, and multi-product bundles.',
  });

  // Allow URL query parameters for product selection/cycle/tier ONLY (ignore tampered prices/discounts)
  useEffect(() => {
    const rawProducts = searchParams.get('products');
    if (rawProducts) {
      const parsed = sanitizeProductList(rawProducts.split(',').map((s) => s.trim()));
      const tierParam = searchParams.get('tier');
      const cycleParam = searchParams.get('cycle');
      setCombination(parsed, {
        ...(tierParam ? { planTier: tierParam } : {}),
        ...(cycleParam ? { billingCycle: cycleParam } : {}),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const trialEnabled = Boolean(catalog.trialPolicy?.enabled);
  const currency = catalog.currencies?.[selection.currency] || catalog.currencies.INR;
  const visibleTiers = (catalog.planTiers || []).filter(
    (t) => t.code !== 'FREE_TRIAL' || trialEnabled,
  );

  return (
    <SaasLayout showCatalogNotice>
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                <Layers size={13} />
                <span>Modular SaaS Pricing</span>
              </span>
              <h1 className="mt-3 font-['Geist_Sans'] text-[34px] font-extrabold tracking-tight text-[#073318] sm:text-[42px]">
                Pay Only for the Products & Limits You Use
              </h1>
              <p className="mt-2 text-[16px] text-[#4B5563]">
                Start with a {catalog.trialPolicy?.enabled ? `${catalog.trialPolicy.durationDays}-day guided trial` : 'flexible plan'},
                choose Monthly or Annual billing, and bundle products cleanly with transparent
                entitlements.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl border border-gray-200 bg-[#F8FAF0] p-1">
                {Object.values(catalog.billingCycles || {}).map((cycle) => {
                  const active = selection.billingCycle === cycle.code;
                  return (
                    <button
                      key={cycle.code}
                      type="button"
                      onClick={() => setBillingCycle(cycle.code)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-[13px] font-bold transition-colors cursor-pointer ${
                        active ? 'bg-[#0B3D2E] text-white' : 'text-[#374151]'
                      }`}
                    >
                      <span>{cycle.label}</span>
                      {cycle.savingsBadge && (
                        <span className="rounded bg-[#B2D534] px-1.5 py-0.5 text-[10px] font-extrabold text-[#073318]">
                          {cycle.savingsBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <select
                aria-label="Pricing currency"
                value={selection.currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-[13px] font-bold text-[#111827] cursor-pointer"
              >
                {Object.values(catalog.currencies || {}).map((curr) => (
                  <option key={curr.code} value={curr.code}>
                    {curr.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Plan Tiers Comparison for Currently Selected Products */}
          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {visibleTiers.map((tier) => {
              const tierQuote = computeCatalogQuote(catalog, {
                ...selection,
                planTier: tier.code,
                addonCodes: [],
                extraSeats: 0,
                extraDevices: 0,
              });
              const isSelectedTier = selection.planTier === tier.code;

              return (
                <div
                  key={tier.code}
                  className={`flex flex-col justify-between rounded-2xl border p-6 transition-all ${
                    isSelectedTier
                      ? 'border-[#0B3D2E] bg-[#F8FAF0] ring-2 ring-[#0B3D2E]/20 shadow-md'
                      : 'border-[#E5E7EB] bg-white shadow-xs'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-['Geist_Sans'] text-[20px] font-bold text-[#111827]">
                        {tier.name}
                      </h2>
                      <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-[11px] font-bold text-[#0B3D2E]">
                        {tier.badge}
                      </span>
                    </div>
                    <p className="mt-2 text-[13px] text-[#4B5563]">{tier.description}</p>

                    <div className="mt-4 border-y border-gray-100 py-4">
                      {tierQuote.isCustomQuote ? (
                        <div className="font-['Geist_Sans'] text-[26px] font-extrabold text-[#073318]">
                          Custom Pricing
                        </div>
                      ) : tier.code === 'FREE_TRIAL' ? (
                        <div className="font-['Geist_Sans'] text-[28px] font-extrabold text-[#073318]">
                          {currency.symbol}0
                          <span className="text-[13px] font-medium text-[#6B7280]">
                            {' '}
                            / {catalog.trialPolicy.durationDays} days
                          </span>
                        </div>
                      ) : (
                        <div>
                          <div className="font-['Geist_Sans'] text-[28px] font-extrabold text-[#073318]">
                            {formatCatalogMoney(tierQuote.taxableAmount, currency)}
                            <span className="text-[13px] font-medium text-[#6B7280]">
                              /{selection.billingCycle === 'ANNUAL' ? 'yr' : 'mo'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#6B7280]">
                            For {tierQuote.combination.label} (+ {tierQuote.taxLabel}{' '}
                            {tierQuote.taxRatePct}%)
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Defined Limits */}
                    <div className="mt-4 rounded-xl bg-gray-50 p-3 text-[12px] text-[#374151] space-y-1">
                      <div className="flex justify-between">
                        <span>User seats limit</span>
                        <strong>{tierQuote.limits.seats}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Facilities limit</span>
                        <strong>{tierQuote.limits.facilities}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>IoT device limit</span>
                        <strong>
                          {selection.products.includes('IOT_SCADA') ||
                          tierQuote.limits.devices === 'Custom'
                            ? tierQuote.limits.devices
                            : 'N/A (Add IoT)'}
                        </strong>
                      </div>
                    </div>

                    <ul className="mt-4 space-y-2">
                      {tier.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2 text-[12px] text-[#374151]">
                          <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-6 pt-2">
                    {tier.isCustomContactSales ? (
                      <button
                        type="button"
                        onClick={() =>
                          startConversionFlow({
                            intent: 'contact',
                            navigate,
                            overrides: { planTier: 'ENTERPRISE' },
                          })
                        }
                        className="w-full rounded-xl bg-[#073318] px-4 py-2.5 text-[13px] font-bold text-white hover:bg-[#0B3D2E] cursor-pointer"
                      >
                        Contact Sales
                      </button>
                    ) : tier.code === 'FREE_TRIAL' ? (
                      <button
                        type="button"
                        onClick={() =>
                          startConversionFlow({
                            intent: 'trial',
                            navigate,
                            overrides: { planTier: 'FREE_TRIAL' },
                          })
                        }
                        className="w-full rounded-xl bg-[#0B3D2E] px-4 py-2.5 text-[13px] font-bold text-white hover:bg-[#073318] cursor-pointer"
                      >
                        Start Free Trial
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          startConversionFlow({
                            intent: 'buy',
                            navigate,
                            overrides: { planTier: tier.code },
                          })
                        }
                        className="w-full rounded-xl border border-[#0B3D2E] bg-white px-4 py-2.5 text-[13px] font-bold text-[#0B3D2E] hover:bg-[#ECFDF5] cursor-pointer"
                      >
                        Choose {tier.name}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Configurator & Add-ons */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-8">
        <CombinationBuilder />

        <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-6 sm:flex-row sm:items-center">
          <div>
            <h3 className="font-['Geist_Sans'] text-[18px] font-bold text-[#111827]">
              Need a full breakdown of modules across ERP, CMMS & SCADA?
            </h3>
            <p className="text-[13px] text-[#4B5563]">
              Inspect our feature matrix covering verified backend and UI capabilities per product.
            </p>
          </div>
          <Link
            to={ROUTES.COMPARE}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[#073318]"
          >
            <span>Open Product Comparison</span>
            <ArrowRight size={15} />
          </Link>
        </div>
      </section>
    </SaasLayout>
  );
}

