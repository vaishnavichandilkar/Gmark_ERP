import React from 'react';
import { Check, Cpu, ExternalLink, Package, Wrench } from 'lucide-react';

export const PRODUCT_OPTIONS = [
  {
    code: 'ERP',
    title: 'ERP',
    badge: 'ERP',
    desc: 'Inventory, purchase, sales, GST finance & masters',
    Icon: Package,
    badgeClass: 'bg-emerald-100 text-emerald-800',
    iconClass: 'bg-emerald-100 text-emerald-700',
  },
  {
    code: 'CMMS',
    title: 'CMMS',
    badge: 'CMMS',
    desc: 'Work orders, maintenance schedules, assets & spares',
    Icon: Wrench,
    badgeClass: 'bg-amber-100 text-amber-800',
    iconClass: 'bg-amber-100 text-amber-700',
  },
  {
    code: 'IOT_SCADA',
    title: 'IoT SCADA',
    badge: 'SCADA',
    desc: 'Live sensor telemetry, machine health & SCADA alerts',
    Icon: Cpu,
    badgeClass: 'bg-blue-100 text-blue-800',
    iconClass: 'bg-blue-100 text-blue-700',
  },
];

/**
 * Multi-select product chooser matching the 4M CMMS/IoT selector UX cleanly across
 * SignUp, System Preferences modal, and Settings without extra banners or chrome.
 */
export default function ProductSelectionGrid({
  selectedProducts = ['ERP'],
  onToggle,
  busyCode = null,
  disabled = false,
  onOpenProduct = null,
}) {
  const activeSet = new Set(selectedProducts);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {PRODUCT_OPTIONS.map((item) => {
        const isSelected = activeSet.has(item.code);
        const isBusy = busyCode === item.code;
        const Icon = item.Icon;

        return (
          <div
            key={item.code}
            role="button"
            tabIndex={disabled ? -1 : 0}
            aria-pressed={isSelected}
            onClick={() => {
              if (!disabled && !isBusy && onToggle) {
                onToggle(item.code);
              }
            }}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !disabled && !isBusy && onToggle) {
                e.preventDefault();
                onToggle(item.code);
              }
            }}
            className={`p-4 rounded-xl border-2 transition-all flex flex-col justify-between select-none ${
              disabled || isBusy ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
            } ${
              isSelected
                ? 'border-[#0B3D2E] bg-emerald-50/60 shadow-sm ring-1 ring-emerald-500/20'
                : 'border-gray-200 bg-white hover:border-gray-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${item.iconClass}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <div
                  className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors ${
                    isSelected
                      ? 'bg-[#0B3D2E] border-[#0B3D2E] text-white'
                      : 'border-gray-300 bg-white'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </div>
              </div>

              <div className="flex items-center justify-between gap-1.5 mb-1">
                <h3 className="text-sm font-bold text-gray-900">{item.title}</h3>
                <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${item.badgeClass}`}>
                  {item.badge}
                </span>
              </div>

              <p className="text-xs text-gray-500 leading-relaxed">{item.desc}</p>
            </div>

            {isSelected && onOpenProduct && item.code !== 'ERP' && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenProduct(item.code);
                }}
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#0B3D2E] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B3D2E] hover:bg-[#0B3D2E] hover:text-white transition-colors self-start cursor-pointer"
              >
                <span>Open {item.title}</span>
                <ExternalLink size={12} />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
