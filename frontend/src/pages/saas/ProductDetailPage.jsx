import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Layers,
  Package,
  Wrench,
} from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import CombinationBuilder from '../../components/saas/CombinationBuilder';
import { ROUTES } from '../../constants/routes';
import { formatCatalogMoney } from '../../config/saasCatalog.config';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

const PRODUCT_DEEP_CONTENT = {
  ERP: {
    Icon: Package,
    seoTitle: 'Gmark ERP — Business Operations, Inventory & Accounting',
    seoDescription:
      'Gmark ERP handles purchasing, sales, inventory, master data, GST accounting vouchers, and 54-node RBAC.',
    architectureModules: [
      {
        title: 'Purchase & Inbound Supply',
        detail: 'Purchase Orders, Goods Receipt Notes (GRN), Purchase Invoices, and vendor ledger tracking.',
      },
      {
        title: 'Sales & Commercial Invoicing',
        detail: 'Sales Orders, Delivery Challans, Sales Invoices, and customer credit/outstanding reports.',
      },
      {
        title: 'Master Data & Organization',
        detail: 'Account, Product, HSN, Unit, Category, Group, Vertical, Cost Centre, Shift, Department, Employee, and Asset Masters.',
      },
      {
        title: 'Finance Vouchers & Access Control',
        detail: 'Receipt, Payment, Contra, Journal, One-Tab Settlement, Financial Statements, and 54 granular permission nodes.',
      },
    ],
    bundleTip: 'Pair with Gmark CMMS to link spare inventory & trigger Purchase Orders from maintenance work orders.',
  },
  CMMS: {
    Icon: Wrench,
    seoTitle: 'Gmark CMMS — Machine Reliability, PM & Work Orders',
    seoDescription:
      'Gmark CMMS manages facility assets, machines, preventive maintenance schedules, spare parts, and work orders.',
    architectureModules: [
      {
        title: 'Asset & Facility Hierarchy',
        detail: 'Main Facilities, Facilities, Buildings, Machines, Specifications, Technical Documents, and Checkpoints.',
      },
      {
        title: 'Preventive Maintenance Schedules',
        detail: 'Recurring PM intervals, inspection tasks, assigned spare checklists, and notification logs.',
      },
      {
        title: 'Work Order Execution & Approval',
        detail: 'Creation, assignment, completion notes, meter readings, misc costs, revisions, and approval gates.',
      },
      {
        title: 'Spares, Suppliers & Designations',
        detail: 'Spare part master thresholds, supplier management, employee links, and designation-based RBAC.',
      },
    ],
    bundleTip: 'Combine with ERP + IoT / SCADA to connect automated breakdown alarms with spare procurement.',
  },
  IOT_SCADA: {
    Icon: Cpu,
    seoTitle: 'Gmark Industrial IoT / SCADA — MQTT & Real-Time Telemetry',
    seoDescription:
      'Gmark Industrial IoT / SCADA delivers MQTT register ingestion, Socket.IO monitoring, and threshold alert escalation.',
    architectureModules: [
      {
        title: 'Device & Edge Gateway Status',
        detail: 'Onboard industrial gateways and PLC endpoints with real-time online/offline gateway monitoring.',
      },
      {
        title: 'MQTT & 117+ Register Parser',
        detail: 'Structured register definitions supporting real-time ingestion, snapshots, and equipment state persistence.',
      },
      {
        title: 'Real-Time Socket.IO Monitoring',
        detail: 'Live WebSocket telemetry updates across web dashboards without manual browser polling.',
      },
      {
        title: 'Alert Thresholds & Escalation Ladders',
        detail: 'Configurable per-register alert thresholds, multi-level escalation rules, Web Push, and mobile device tokens.',
      },
    ],
    bundleTip: 'Bundle with Gmark CMMS to embed live telemetry directly inside machine maintenance records.',
  },
};

export default function ProductDetailPage({ productCode }) {
  const navigate = useNavigate();
  const { catalog, selection, setCombination, startConversionFlow } = useSaasSelection();

  const product =
    (catalog.products || []).find((p) => p.code === productCode) || catalog.products[0];
  const deep = PRODUCT_DEEP_CONTENT[product.code] || PRODUCT_DEEP_CONTENT.ERP;
  const Icon = deep.Icon;

  useDocumentMeta({
    title: deep.seoTitle,
    description: deep.seoDescription,
  });

  const currency = catalog.currencies?.[selection.currency] || { code: 'INR', symbol: '₹', exchangeRate: 1 };
  const billingCycle = selection.billingCycle || 'MONTHLY';
  const rawPrice =
    billingCycle === 'ANNUAL' ? product.annualBasePriceInr : product.monthlyBasePriceInr;
  const displayPrice =
    currency.code === 'INR' ? rawPrice : Math.round(rawPrice * (currency.exchangeRate || 1));

  return (
    <SaasLayout showCatalogNotice>
      {/* Hero */}
      <section className="border-b border-[#E5E7EB] bg-white py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Link
            to={ROUTES.PRODUCTS}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#4B5563] hover:text-[#0B3D2E] mb-6"
          >
            <ArrowLeft size={15} />
            <span>Back to All Products</span>
          </Link>

          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-2xl text-white"
                  style={{ backgroundColor: product.accentColor }}
                >
                  <Icon size={24} />
                </span>
                <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-[12px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                  {product.badge}
                </span>
              </div>

              <h1 className="font-['Geist_Sans'] text-[34px] font-extrabold tracking-tight text-[#073318] sm:text-[44px]">
                {product.name}
              </h1>
              <p className="max-w-2xl text-[17px] leading-relaxed text-[#4B5563]">
                {product.tagline}
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                {catalog.trialPolicy?.enabled && (
                  <button
                    type="button"
                    onClick={() =>
                      startConversionFlow({
                        intent: 'trial',
                        navigate,
                        overrides: { products: [product.code], planTier: 'FREE_TRIAL' },
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-3 text-[14px] font-bold text-white hover:bg-[#073318] transition-colors cursor-pointer"
                  >
                    <span>Start Trial</span>
                    <ArrowRight size={16} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    startConversionFlow({
                      intent: 'buy',
                      navigate,
                      overrides: { products: [product.code], planTier: 'STANDARD' },
                    })
                  }
                  className="rounded-xl border border-[#0B3D2E] bg-white px-5 py-3 text-[14px] font-bold text-[#0B3D2E] hover:bg-[#ECFDF5] transition-colors cursor-pointer"
                >
                  Buy Now
                </button>

                <Link
                  to={`${ROUTES.COMPARE}?products=${product.code}`}
                  className="inline-flex items-center rounded-xl border border-gray-300 px-5 py-3 text-[14px] font-semibold text-[#374151] hover:border-[#0B3D2E]"
                >
                  Compare Plans
                </Link>

                <button
                  type="button"
                  onClick={() =>
                    startConversionFlow({
                      intent: 'contact',
                      navigate,
                      overrides: { products: [product.code], planTier: 'ENTERPRISE' },
                    })
                  }
                  className="rounded-xl px-4 py-3 text-[14px] font-semibold text-[#0B3D2E] hover:underline cursor-pointer"
                >
                  Contact Sales
                </button>
              </div>
            </div>

            {/* Pricing Summary Card */}
            <div className="lg:col-span-4 rounded-2xl border border-[#D1E2D7] bg-[#F8FAF0] p-6">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
                Standalone Standard Plan
              </div>
              <div className="mt-2 font-['Geist_Sans'] text-[34px] font-extrabold text-[#073318]">
                {formatCatalogMoney(displayPrice, currency)}
                <span className="text-[14px] font-medium text-[#6B7280]">
                  /{billingCycle === 'ANNUAL' ? 'yr' : 'mo'}
                </span>
              </div>
              <p className="mt-2 text-[13px] text-[#4B5563]">
                Base limits: up to <strong>{product.baseLimits?.seats} users</strong>,{' '}
                <strong>{product.baseLimits?.facilities} facilities</strong>
                {product.baseLimits?.devices > 0 && (
                  <>
                    , and <strong>{product.baseLimits.devices} IoT devices</strong>
                  </>
                )}
                .
              </p>
              <button
                type="button"
                onClick={() => {
                  setCombination([product.code], { planTier: 'STANDARD' });
                  const el = document.getElementById('combination-builder');
                  if (el) el.scrollIntoView({ behavior: 'smooth' });
                }}
                className="mt-4 w-full rounded-xl bg-[#073318] px-4 py-2.5 text-[13px] font-bold text-white hover:bg-[#0B3D2E] transition-colors cursor-pointer"
              >
                Add to Custom Combination Below
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities & Architecture Grid */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {deep.architectureModules.map((mod) => (
            <div
              key={mod.title}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-6 shadow-xs"
            >
              <h2 className="font-['Geist_Sans'] text-[18px] font-bold text-[#111827]">
                {mod.title}
              </h2>
              <p className="mt-2 text-[14px] leading-relaxed text-[#4B5563]">{mod.detail}</p>
            </div>
          ))}
        </div>

        <div className="rounded-2xl border border-[#D1E2D7] bg-white p-6 sm:p-8">
          <h2 className="font-['Geist_Sans'] text-[22px] font-bold text-[#111827] mb-4">
            Verified Functional Capabilities in {product.name}
          </h2>
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(product.capabilities || []).map((cap) => (
              <li key={cap} className="flex items-start gap-2.5 text-[14px] text-[#374151]">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                <span>{cap}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-col gap-3 rounded-xl bg-[#ECFDF5] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 text-[13px] font-semibold text-[#065F46]">
              <Layers size={18} className="shrink-0 text-[#0B3D2E]" />
              <span>{deep.bundleTip}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setCombination(['ERP', 'CMMS', 'IOT_SCADA']);
                const el = document.getElementById('combination-builder');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="shrink-0 rounded-lg bg-[#0B3D2E] px-4 py-2 text-[12px] font-bold text-white hover:bg-[#073318] cursor-pointer"
            >
              Try Full Unified Suite
            </button>
          </div>
        </div>

        <CombinationBuilder compactHeader />
      </section>
    </SaasLayout>
  );
}

