import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, CheckCircle2, Cpu, Package, Wrench } from 'lucide-react';
import { ROUTES } from '../../constants/routes';
import { formatCatalogMoney } from '../../config/saasCatalog.config';
import { useSaasSelection } from '../../context/saasSelectionContext';

const ICON_BY_CODE = {
  ERP: Package,
  CMMS: Wrench,
  IOT_SCADA: Cpu,
};

export default function ProductCard({
  product,
  selected = false,
  onToggleSelect,
  selectable = true,
  compact = false,
}) {
  const navigate = useNavigate();
  const { catalog, selection, startConversionFlow } = useSaasSelection();

  const Icon = ICON_BY_CODE[product.code] || Package;
  const currency = catalog.currencies?.[selection.currency] || { code: 'INR', symbol: '₹', exchangeRate: 1 };
  const billingCycle = selection.billingCycle || 'MONTHLY';
  const rawPrice =
    billingCycle === 'ANNUAL' ? product.annualBasePriceInr : product.monthlyBasePriceInr;
  const converted =
    currency.code === 'INR' ? rawPrice : Math.round(rawPrice * (currency.exchangeRate || 1));

  const trialEnabled = Boolean(catalog.trialPolicy?.enabled);
  const visibleCapabilities = compact
    ? (product.capabilities || []).slice(0, 4)
    : product.capabilities || [];

  const handleAction = (intent) => {
    if (intent === 'compare') {
      navigate(`${ROUTES.COMPARE}?products=${product.code}`);
      return;
    }
    startConversionFlow({
      intent,
      navigate,
      overrides: {
        products: [product.code],
        planTier:
          intent === 'trial'
            ? 'FREE_TRIAL'
            : intent === 'contact'
              ? 'ENTERPRISE'
              : 'STANDARD',
      },
    });
  };

  return (
    <article
      className={`group relative flex flex-col justify-between rounded-2xl border bg-white p-6 transition-all duration-200 ${
        selected
          ? 'border-[#0B3D2E] ring-2 ring-[#0B3D2E]/20 shadow-lg bg-[#FCFEFA]'
          : 'border-[#E5E7EB] shadow-sm hover:border-[#A7C0B8] hover:shadow-md'
      }`}
    >
      <div>
        {/* Header & Selection Toggle */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
              style={{ backgroundColor: product.accentColor || '#0B3D2E' }}
            >
              <Icon size={22} />
            </span>
            <div>
              <span className="inline-block rounded-full bg-[#F3F7EA] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#073318]">
                {product.badge}
              </span>
              <h3 className="mt-1 font-['Geist_Sans'] text-[20px] font-bold text-[#111827]">
                {product.name}
              </h3>
            </div>
          </div>

          {selectable && onToggleSelect && (
            <button
              type="button"
              aria-pressed={selected}
              aria-label={selected ? `Deselect ${product.name}` : `Select ${product.name}`}
              onClick={() => onToggleSelect(product.code)}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[12px] font-bold transition-colors cursor-pointer ${
                selected
                  ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white'
                  : 'border-gray-300 bg-white text-[#374151] hover:border-[#0B3D2E]'
              }`}
            >
              {selected && <Check size={14} />}
              <span>{selected ? 'Selected' : 'Select'}</span>
            </button>
          )}
        </div>

        {/* Tagline & Pricing Preview */}
        <p className="mt-3 text-[14px] leading-relaxed text-[#4B5563]">
          {product.tagline}
        </p>

        <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 rounded-xl border border-gray-100 bg-[#F8FAF0] px-4 py-3">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6B7280]">
              Starting From
            </span>
            <div className="font-['Geist_Sans'] text-[22px] font-bold text-[#073318]">
              {formatCatalogMoney(converted, currency)}
              <span className="text-[12px] font-medium text-[#6B7280]">
                /{billingCycle === 'ANNUAL' ? 'yr' : 'mo'}
              </span>
            </div>
          </div>
          {product.baseLimits && (
            <div className="text-right text-[11px] font-medium text-[#4B5563]">
              <div>Up to {product.baseLimits.seats} users</div>
              {product.baseLimits.devices > 0 && <div>{product.baseLimits.devices} IoT devices</div>}
            </div>
          )}
        </div>

        {/* Capabilities */}
        <ul className="mt-4 space-y-2">
          {visibleCapabilities.map((cap) => (
            <li key={cap} className="flex items-start gap-2 text-[13px] text-[#374151]">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
              <span>{cap}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Conversion Workflows (Start trial, Buy now, Compare plans, Contact sales) */}
      <div className="mt-6 border-t border-gray-100 pt-4 space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          {trialEnabled ? (
            <button
              type="button"
              onClick={() => handleAction('trial')}
              className="inline-flex items-center justify-center rounded-lg bg-[#0B3D2E] px-3 py-2 text-[13px] font-semibold text-white hover:bg-[#073318] transition-colors cursor-pointer"
            >
              Start Trial
            </button>
          ) : (
            <Link
              to={product.detailPath}
              className="inline-flex items-center justify-center rounded-lg bg-[#0B3D2E] px-3 py-2 text-[13px] font-semibold text-white hover:bg-[#073318] transition-colors"
            >
              Explore Product
            </Link>
          )}
          <button
            type="button"
            onClick={() => handleAction('buy')}
            className="inline-flex items-center justify-center rounded-lg border border-[#0B3D2E] bg-white px-3 py-2 text-[13px] font-semibold text-[#0B3D2E] hover:bg-[#ECFDF5] transition-colors cursor-pointer"
          >
            Buy Now
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-semibold">
          <button
            type="button"
            onClick={() => handleAction('compare')}
            className="text-[#4B5563] hover:text-[#0B3D2E] hover:underline cursor-pointer"
          >
            Compare plans
          </button>
          <button
            type="button"
            onClick={() => handleAction('contact')}
            className="text-[#4B5563] hover:text-[#0B3D2E] hover:underline cursor-pointer"
          >
            Contact sales
          </button>
          <Link
            to={product.detailPath}
            className="inline-flex items-center gap-1 text-[#0B3D2E] hover:underline"
          >
            <span>Details</span>
            <ArrowRight size={13} />
          </Link>
        </div>
      </div>
    </article>
  );
}

