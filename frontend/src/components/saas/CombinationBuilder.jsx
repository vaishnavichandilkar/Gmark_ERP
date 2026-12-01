import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  Layers,
  Minus,
  Package,
  Plus,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import {
  formatCatalogMoney,
  isAddonEligible,
} from '../../config/saasCatalog.config';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { buildSelectionSearchParams } from '../../context/saasSelectionContext';

const COMBINATION_PRESETS = [
  { key: 'ERP', label: 'ERP Only', products: ['ERP'] },
  { key: 'CMMS', label: 'CMMS Only', products: ['CMMS'] },
  { key: 'IOT_SCADA', label: 'IoT / SCADA Only', products: ['IOT_SCADA'] },
  { key: 'ERP_CMMS', label: 'ERP + CMMS', products: ['ERP', 'CMMS'] },
  { key: 'ERP_IOT', label: 'ERP + IoT', products: ['ERP', 'IOT_SCADA'] },
  { key: 'CMMS_IOT', label: 'CMMS + IoT', products: ['CMMS', 'IOT_SCADA'] },
  { key: 'ERP_CMMS_IOT', label: 'All Three (Unified Suite)', products: ['ERP', 'CMMS', 'IOT_SCADA'] },
];

const ICON_BY_CODE = {
  ERP: Package,
  CMMS: Wrench,
  IOT_SCADA: Cpu,
};

export default function CombinationBuilder({ compactHeader = false }) {
  const navigate = useNavigate();
  const {
    catalog,
    selection,
    quote,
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
    startConversionFlow,
  } = useSaasSelection();

  const trialEnabled = Boolean(catalog.trialPolicy?.enabled);
  const visibleTiers = (catalog.planTiers || []).filter(
    (t) => t.code !== 'FREE_TRIAL' || trialEnabled,
  );
  const currency = quote?.currency || catalog.currencies?.[selection.currency] || { code: 'INR', symbol: '₹' };
  const billingCycle = catalog.billingCycles?.[selection.billingCycle] || catalog.billingCycles.MONTHLY;
  const activeCombo = quote?.combination;
  const iotSelected = selection.products.includes('IOT_SCADA');

  return (
    <section
      id="combination-builder"
      aria-labelledby="builder-heading"
      className="rounded-3xl border border-[#D1E2D7] bg-white p-5 sm:p-8 shadow-sm"
    >
      {/* Top Bar */}
      <div className="flex flex-col gap-4 border-b border-gray-100 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
            <Layers size={13} />
            <span>Interactive Product Combination Builder</span>
          </span>
          <h2
            id="builder-heading"
            className={`mt-2 font-['Geist_Sans'] font-bold text-[#111827] ${
              compactHeader ? 'text-[24px] sm:text-[28px]' : 'text-[26px] sm:text-[32px]'
            }`}
          >
            Build the Exact Gmark Stack Your Operations Need
          </h2>
          <p className="mt-1 text-[14px] text-[#4B5563]">
            Select any standalone application or multi-product combination. Multi-product bundle rules
            and pricing are computed from central SaaS catalog configuration.
          </p>
        </div>

        {/* Billing Cycle & Currency Controls */}
        <div className="flex flex-wrap items-center gap-3 self-start lg:self-center">
          <div
            role="group"
            aria-label="Billing cycle"
            className="inline-flex rounded-xl border border-gray-200 bg-[#F8FAF0] p-1"
          >
            {Object.values(catalog.billingCycles || {}).map((cycle) => {
              const active = selection.billingCycle === cycle.code;
              return (
                <button
                  key={cycle.code}
                  type="button"
                  onClick={() => setBillingCycle(cycle.code)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-bold transition-colors cursor-pointer ${
                    active ? 'bg-[#0B3D2E] text-white shadow-xs' : 'text-[#374151] hover:text-[#0B3D2E]'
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
            aria-label="Select display currency"
            value={selection.currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-[12px] font-bold text-[#111827] focus:border-[#0B3D2E] focus:outline-none cursor-pointer"
          >
            {Object.values(catalog.currencies || {}).map((curr) => (
              <option key={curr.code} value={curr.code}>
                {curr.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Quick 7-Combination Preset Pills */}
      <div className="mt-5">
        <div className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
          Quick Select Valid Combinations
        </div>
        <div className="flex flex-wrap gap-2">
          {COMBINATION_PRESETS.map((preset) => {
            const isActive = activeCombo?.code === preset.key;
            const comboMeta = catalog.combinations?.[preset.key];
            return (
              <button
                key={preset.key}
                type="button"
                aria-pressed={isActive}
                onClick={() => setCombination(preset.products)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-semibold transition-all cursor-pointer ${
                  isActive
                    ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white shadow-xs'
                    : 'border-gray-200 bg-[#F9FAFB] text-[#374151] hover:border-[#0B3D2E]'
                }`}
              >
                <span>{preset.label}</span>
                {comboMeta?.bundleDiscountPct > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                      isActive ? 'bg-[#B2D534] text-[#073318]' : 'bg-[#ECFDF5] text-[#0B3D2E]'
                    }`}
                  >
                    -{comboMeta.bundleDiscountPct}%
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Builder Two-Column Layout */}
      <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Product Cards + Tiers + Add-ons */}
        <div className="space-y-6 lg:col-span-7 xl:col-span-8">
          {/* Step 1: Select 1, 2, or all 3 Products */}
          <div>
            <h3 className="text-[14px] font-bold text-[#111827] mb-3">
              1. Choose Your Applications (combine any products)
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {(catalog.products || []).map((prod) => {
                const selected = selection.products.includes(prod.code);
                const Icon = ICON_BY_CODE[prod.code] || Package;
                const unitPriceInr =
                  selection.billingCycle === 'ANNUAL'
                    ? prod.annualBasePriceInr
                    : prod.monthlyBasePriceInr;
                const displayUnit =
                  currency.code === 'INR'
                    ? unitPriceInr
                    : Math.round(unitPriceInr * (currency.exchangeRate || 1));

                return (
                  <button
                    key={prod.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleProduct(prod.code)}
                    className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                      selected
                        ? 'border-[#0B3D2E] bg-[#F8FAF0] ring-2 ring-[#0B3D2E]/20 shadow-sm'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
                          style={{ backgroundColor: prod.accentColor }}
                        >
                          <Icon size={18} />
                        </span>
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white'
                              : 'border-gray-300 bg-white text-transparent'
                          }`}
                        >
                          <Check size={14} />
                        </span>
                      </div>
                      <div className="mt-3 font-['Geist_Sans'] text-[16px] font-bold text-[#111827]">
                        {prod.name}
                      </div>
                      <p className="mt-1 text-[12px] leading-snug text-[#4B5563]">{prod.tagline}</p>
                    </div>
                    <div className="mt-4 border-t border-gray-200/70 pt-2.5 text-[13px] font-bold text-[#073318]">
                      From {formatCatalogMoney(displayUnit, currency)}
                      <span className="font-normal text-[#6B7280]">
                        /{selection.billingCycle === 'ANNUAL' ? 'yr' : 'mo'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Unlocked Cross-Product Synergies when 2+ products selected */}
          {activeCombo?.integrationHighlights?.length > 0 && (
            <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5]/60 p-4">
              <div className="flex items-center gap-2 text-[13px] font-bold text-[#065F46]">
                <Sparkles size={16} className="text-[#0B3D2E]" />
                <span>Cross-Product Workflows Included in {activeCombo.label}</span>
              </div>
              <ul className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {activeCombo.integrationHighlights.map((hl) => (
                  <li key={hl} className="flex items-start gap-2 text-[12px] text-[#064E3B]">
                    <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                    <span>{hl}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Step 2: Select Plan Tier */}
          <div>
            <h3 className="text-[14px] font-bold text-[#111827] mb-3">
              2. Select Plan Tier
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {visibleTiers.map((tier) => {
                const active = selection.planTier === tier.code;
                return (
                  <button
                    key={tier.code}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setPlanTier(tier.code)}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white shadow-sm'
                        : 'border-gray-200 bg-white text-[#111827] hover:border-[#0B3D2E]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-['Geist_Sans'] text-[14px] font-bold">{tier.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          active ? 'bg-[#B2D534] text-[#073318]' : 'bg-gray-100 text-[#4B5563]'
                        }`}
                      >
                        {tier.badge}
                      </span>
                    </div>
                    <p
                      className={`mt-1.5 text-[11px] leading-snug ${
                        active ? 'text-emerald-100' : 'text-[#6B7280]'
                      }`}
                    >
                      {tier.definedLimitsNote}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Optional Add-ons & Additional Quotas */}
          {!quote?.isCustomQuote && (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="rounded-2xl border border-gray-200 p-4">
                <h3 className="text-[13px] font-bold text-[#111827] mb-2.5">
                  3. Optional Feature & Capacity Add-ons
                </h3>
                <div className="space-y-2">
                  {(catalog.addons || []).map((addon) => {
                    const eligible = isAddonEligible(catalog, addon.addonCode, selection.products);
                    const checked = selection.addonCodes.includes(addon.addonCode);
                    const rawAddon =
                      selection.billingCycle === 'ANNUAL'
                        ? addon.annualPriceInr
                        : addon.monthlyPriceInr;
                    const displayAddon =
                      currency.code === 'INR'
                        ? rawAddon
                        : Math.round(rawAddon * (currency.exchangeRate || 1));

                    return (
                      <label
                        key={addon.addonCode}
                        className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors ${
                          !eligible
                            ? 'border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed'
                            : checked
                              ? 'border-[#0B3D2E] bg-[#F8FAF0] cursor-pointer'
                              : 'border-gray-200 bg-white hover:border-gray-300 cursor-pointer'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="checkbox"
                            disabled={!eligible || selection.planTier === 'FREE_TRIAL'}
                            checked={checked && selection.planTier !== 'FREE_TRIAL'}
                            onChange={() => toggleAddon(addon.addonCode)}
                            className="mt-1 h-4 w-4 accent-[#0B3D2E]"
                          />
                          <div>
                            <div className="text-[13px] font-semibold text-[#111827]">{addon.name}</div>
                            <div className="text-[11px] text-[#6B7280]">
                              {!eligible
                                ? `Select ${addon.parentProduct} to enable this add-on`
                                : addon.description}
                            </div>
                          </div>
                        </div>
                        <span className="shrink-0 text-[12px] font-bold text-[#073318]">
                          +{formatCatalogMoney(displayAddon, currency)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-gray-200 p-4 space-y-4">
                <h3 className="text-[13px] font-bold text-[#111827]">
                  4. Adjust Additional Capacity
                </h3>
                <div className="flex items-center justify-between rounded-xl border border-gray-100 bg-[#F8FAF0] px-3.5 py-3">
                  <div>
                    <div className="text-[13px] font-semibold text-[#111827]">Extra User Seats</div>
                    <div className="text-[11px] text-[#6B7280]">
                      Add seats beyond included tier limit
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease extra seats"
                      disabled={selection.extraSeats <= 0 || selection.planTier === 'FREE_TRIAL'}
                      onClick={() => setExtraSeats(selection.extraSeats - 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white text-[#111827] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-[14px] font-bold">
                      {selection.extraSeats}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase extra seats"
                      disabled={selection.planTier === 'FREE_TRIAL'}
                      onClick={() => setExtraSeats(selection.extraSeats + 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white text-[#111827] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>

                <div
                  className={`flex items-center justify-between rounded-xl border px-3.5 py-3 ${
                    iotSelected
                      ? 'border-gray-100 bg-[#F8FAF0]'
                      : 'border-gray-100 bg-gray-50 opacity-60'
                  }`}
                >
                  <div>
                    <div className="text-[13px] font-semibold text-[#111827]">
                      Extra IoT Devices (+5 pack)
                    </div>
                    <div className="text-[11px] text-[#6B7280]">
                      {iotSelected
                        ? 'Expand connected PLC/MQTT endpoints'
                        : 'Select Industrial IoT / SCADA to add devices'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="Decrease extra IoT devices"
                      disabled={!iotSelected || selection.extraDevices <= 0 || selection.planTier === 'FREE_TRIAL'}
                      onClick={() => setExtraDevices(Math.max(0, selection.extraDevices - 5))}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white text-[#111827] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-[14px] font-bold">
                      {selection.extraDevices}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase extra IoT devices"
                      disabled={!iotSelected || selection.planTier === 'FREE_TRIAL'}
                      onClick={() => setExtraDevices(selection.extraDevices + 5)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-gray-300 bg-white text-[#111827] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Sticky Live Selected-Products Summary */}
        <aside className="lg:col-span-5 xl:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-[#0B3D2E]/20 bg-[#073318] p-6 text-white shadow-lg">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#B2D534]">
                Selected Configuration Summary
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-100">
                <ShieldCheck size={12} className="text-[#B2D534]" />
                {quoteSource === 'backend' ? 'Server Verified' : 'Catalog Preview'}
              </span>
            </div>

            <h3 className="mt-2 font-['Geist_Sans'] text-[20px] font-bold text-white">
              {activeCombo?.label}
            </h3>
            <p className="mt-1 text-[12px] text-emerald-100/80">{activeCombo?.summary}</p>

            {/* Selected Product Chips */}
            <div className="mt-4 flex flex-wrap gap-1.5">
              {selection.products.map((code) => (
                <span
                  key={code}
                  className="rounded-md bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white"
                >
                  {code === 'IOT_SCADA' ? 'Industrial IoT / SCADA' : code}
                </span>
              ))}
              <span className="rounded-md bg-[#B2D534] px-2.5 py-1 text-[11px] font-bold text-[#073318]">
                {quote?.planTierName}
              </span>
            </div>

            {/* Defined Plan Limits */}
            {quote?.limits && (
              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-white/10 p-3 text-center">
                <div>
                  <div className="text-[10px] uppercase text-emerald-200">Users</div>
                  <div className="text-[15px] font-bold text-white">{quote.limits.seats}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-emerald-200">Facilities</div>
                  <div className="text-[15px] font-bold text-white">{quote.limits.facilities}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase text-emerald-200">IoT Devices</div>
                  <div className="text-[15px] font-bold text-white">
                    {iotSelected || quote.limits.devices === 'Custom' ? quote.limits.devices : 'N/A'}
                  </div>
                </div>
              </div>
            )}

            {/* Pricing Breakdown */}
            <div className="mt-5 border-t border-emerald-700/80 pt-4 space-y-2 text-[13px]">
              {quote?.isCustomQuote ? (
                <div className="rounded-xl bg-white/10 p-3 text-[13px] text-emerald-50">
                  Enterprise plans are custom-scoped with Sales Engineering based on plants,
                  concurrent users, and PLC telemetry rate.
                </div>
              ) : (
                <>
                  {(quote?.lines || []).map((line) => (
                    <div key={line.code} className="flex items-start justify-between gap-2 text-emerald-100">
                      <span>{line.label}</span>
                      <span className="shrink-0 font-semibold text-white">
                        {formatCatalogMoney(line.amount, currency)}
                      </span>
                    </div>
                  ))}

                  {quote?.bundleDiscountPct > 0 && quote?.discountAmount > 0 && (
                    <div className="flex items-center justify-between text-[#B2D534] font-semibold pt-1">
                      <span>Multi-Product Bundle Discount ({quote.bundleDiscountPct}%)</span>
                      <span>-{formatCatalogMoney(quote.discountAmount, currency)}</span>
                    </div>
                  )}

                  {quote?.taxAmount > 0 && (
                    <div className="flex items-center justify-between text-emerald-200/85 text-[12px]">
                      <span>
                        Estimated {quote.taxLabel} ({quote.taxRatePct}%)
                      </span>
                      <span>{formatCatalogMoney(quote.taxAmount, currency)}</span>
                    </div>
                  )}

                  <div className="mt-2 flex items-baseline justify-between border-t border-emerald-700/80 pt-3">
                    <div>
                      <div className="text-[12px] text-emerald-200">Estimated Total</div>
                      <div className="text-[11px] text-emerald-200/75">
                        Billed {billingCycle.label} ({currency.code})
                      </div>
                    </div>
                    <div className="font-['Geist_Sans'] text-[28px] font-bold text-white">
                      {quoteLoading
                        ? '...'
                        : selection.planTier === 'FREE_TRIAL'
                          ? `${currency.symbol}0`
                          : formatCatalogMoney(quote?.total, currency)}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Action Workflows */}
            <div className="mt-6 space-y-2.5">
              {!quote?.isCustomQuote && trialEnabled && (
                <button
                  type="button"
                  onClick={() =>
                    startConversionFlow({
                      intent: 'trial',
                      navigate,
                      overrides: { planTier: 'FREE_TRIAL' },
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#B2D534] px-4 py-3 text-[14px] font-bold text-[#073318] hover:bg-[#c3e34a] transition-colors cursor-pointer"
                >
                  <span>Start {catalog.trialPolicy.durationDays}-Day Free Trial</span>
                  <ArrowRight size={16} />
                </button>
              )}

              {!quote?.isCustomQuote && (
                <button
                  type="button"
                  onClick={() =>
                    startConversionFlow({
                      intent: 'buy',
                      navigate,
                      overrides: {
                        planTier:
                          selection.planTier === 'FREE_TRIAL' ? 'STANDARD' : selection.planTier,
                      },
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-[14px] font-bold text-[#073318] hover:bg-emerald-50 transition-colors cursor-pointer"
                >
                  <span>Buy Now / Continue to Checkout</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    navigate(`${ROUTES.COMPARE}?${buildSelectionSearchParams(selection)}`)
                  }
                  className="rounded-lg border border-emerald-600/80 px-3 py-2 text-[12px] font-semibold text-emerald-100 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Compare Plans
                </button>
                <button
                  type="button"
                  onClick={() => startConversionFlow({ intent: 'contact', navigate })}
                  className="rounded-lg border border-emerald-600/80 px-3 py-2 text-[12px] font-semibold text-emerald-100 hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Contact Sales
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}

