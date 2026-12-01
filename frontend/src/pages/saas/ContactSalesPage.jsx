import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Mail,
  PhoneCall,
  Send,
  ShieldCheck,
} from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import { ROUTES } from '../../constants/routes';
import { PRODUCT_ORDER, sanitizeProductList } from '../../config/saasCatalog.config';
import { useSaasSelection } from '../../context/saasSelectionContext';
import {
  fetchCheckoutSessionApi,
  submitContactSalesApi,
} from '../../services/saasCatalogService';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function ContactSalesPage() {
  const [searchParams] = useSearchParams();
  const { catalog, selection, setCombination } = useSaasSelection();

  useDocumentMeta({
    title: 'Contact Sales & Enterprise Quote',
    description:
      'Discuss Gmark ERP, CMMS, and Industrial IoT/SCADA deployments, multi-plant architecture, and enterprise plans.',
  });

  const [form, setForm] = useState({
    fullName: '',
    workEmail: '',
    companyName: '',
    phone: '',
    teamSize: '25-100 employees',
    inquiryNotes: '',
  });
  const [selectedProducts, setSelectedProducts] = useState(() =>
    sanitizeProductList(selection.products),
  );
  const [sessionToken, setSessionToken] = useState(
    () => searchParams.get('token') || selection.checkoutSession?.token || '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);

  useEffect(() => {
    const rawProducts = searchParams.get('products');
    const tokenParam = searchParams.get('token');
    const sessionParam = searchParams.get('session');

    if (sessionParam && tokenParam) {
      fetchCheckoutSessionApi(sessionParam, tokenParam)
        .then((res) => {
          if (res?.quote?.combination?.products) {
            setSelectedProducts(res.quote.combination.products);
            setCombination(res.quote.combination.products, {
              planTier: res.quote.planTier,
              billingCycle: res.quote.billingCycle,
            });
            setSessionToken(tokenParam);
          }
        })
        .catch(() => {
          // Non-fatal fallback to URL/stored selection
        });
    } else if (rawProducts) {
      const parsed = sanitizeProductList(rawProducts.split(',').map((s) => s.trim()));
      setSelectedProducts(parsed);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleInquiryProduct = (code) => {
    setSelectedProducts((prev) => {
      if (prev.includes(code) && prev.length === 1) return prev;
      return prev.includes(code) ? prev.filter((p) => p !== code) : [...prev, code];
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.fullName.trim() || !form.workEmail.trim() || !form.companyName.trim() || !form.inquiryNotes.trim()) {
      setError('Please complete all required contact and inquiry fields.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const result = await submitContactSalesApi({
        fullName: form.fullName.trim(),
        workEmail: form.workEmail.trim(),
        companyName: form.companyName.trim(),
        phone: form.phone.trim() || undefined,
        teamSize: form.teamSize,
        products: PRODUCT_ORDER.filter((c) => selectedProducts.includes(c)),
        planTier: selection.planTier === 'FREE_TRIAL' ? 'ENTERPRISE' : selection.planTier,
        billingCycle: selection.billingCycle,
        inquiryNotes: form.inquiryNotes.trim(),
        ...(sessionToken ? { checkoutToken: sessionToken } : {}),
      });
      setReceipt(result);
    } catch (err) {
      if (!err.response) {
        setError(
          'Unable to reach the Gmark backend server (/api/v1/saas/public/contact-sales). Please verify the backend service is running.',
        );
      } else {
        const msg = err.response?.data?.message;
        setError(Array.isArray(msg) ? msg[0] : msg || 'Failed to validate sales inquiry.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SaasLayout showCatalogNotice>
      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Left Context & Assurance */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                <PhoneCall size={13} />
                <span>Sales & Architecture Team</span>
              </span>
              <h1 className="mt-3 font-['Geist_Sans'] text-[34px] font-extrabold leading-tight text-[#073318]">
                Discuss Your Plant, ERP, or SCADA Deployment
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
                Our solutions engineering team helps scope multi-plant rollouts, PLC register
                integration, custom database isolation, and Enterprise contracts.
              </p>
            </div>

            <div className="rounded-2xl border border-[#D1E2D7] bg-white p-5 space-y-3">
              <div className="text-[12px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                What to Expect
              </div>
              <div className="flex items-start gap-2.5 text-[13px] text-[#374151]">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                <span>Live architecture walkthrough across ERP, CMMS, and MQTT telemetry</span>
              </div>
              <div className="flex items-start gap-2.5 text-[13px] text-[#374151]">
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                <span>Custom Enterprise pricing & deployment scoping across plant locations</span>
              </div>
              <div className="flex items-start gap-2.5 text-[13px] text-[#374151]">
                <ShieldCheck size={16} className="mt-0.5 shrink-0 text-[#0B3D2E]" />
                <span>Migration guidance from standalone spreadsheets or legacy ERPs</span>
              </div>
            </div>

            <div className="rounded-2xl bg-[#073318] p-5 text-white text-[13px] space-y-2">
              <div className="font-bold text-[#B2D534] flex items-center gap-2">
                <Mail size={15} />
                <span>Selected Product Context Carried Over</span>
              </div>
              <p className="text-emerald-100/90">
                Any products or plan choices you configured in Pricing or the Combination Builder are
                attached cleanly to your sales inquiry.
              </p>
              <Link to={ROUTES.PRICING} className="inline-block font-bold text-white underline pt-1">
                Adjust selection in Pricing Calculator
              </Link>
            </div>
          </div>

          {/* Right Form or Honest Validation Receipt */}
          <div className="lg:col-span-7">
            {receipt ? (
              <div className="rounded-3xl border border-emerald-200 bg-white p-8 shadow-sm space-y-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0B3D2E]">
                  <CheckCircle2 size={26} />
                </div>
                <h2 className="font-['Geist_Sans'] text-[24px] font-bold text-[#073318]">
                  Inquiry Validated & Logged for Sales Review
                </h2>
                <p className="text-[14px] text-[#4B5563]">
                  {receipt.nextActionNote}
                </p>
                <div className="rounded-xl bg-[#F8FAF0] border border-[#E5E7EB] p-4 text-[13px] space-y-1.5">
                  <div>
                    <span className="text-[#6B7280]">Inquiry ID:</span>{' '}
                    <strong className="text-[#111827]">{receipt.inquiryId}</strong>
                  </div>
                  <div>
                    <span className="text-[#6B7280]">Status:</span>{' '}
                    <strong className="text-[#0B3D2E]">{receipt.status}</strong>
                  </div>
                  {receipt.validatedSelection && (
                    <div>
                      <span className="text-[#6B7280]">Validated Stack:</span>{' '}
                      <strong>{receipt.validatedSelection.combinationLabel}</strong>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setReceipt(null)}
                    className="rounded-xl border border-gray-300 px-4 py-2.5 text-[13px] font-semibold text-[#111827] cursor-pointer"
                  >
                    Submit Another Inquiry
                  </button>
                  <Link
                    to={ROUTES.PRODUCTS}
                    className="rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white"
                  >
                    Explore Products
                  </Link>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-sm space-y-5"
              >
                <h2 className="font-['Geist_Sans'] text-[22px] font-bold text-[#111827]">
                  Request Custom Architecture & Commercial Proposal
                </h2>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-[13px] font-medium text-red-700"
                  >
                    <AlertCircle size={16} className="mt-0.5 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <div>
                  <span className="block text-[13px] font-semibold text-[#374151] mb-2">
                    Products of Interest *
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(catalog.products || []).map((p) => {
                      const active = selectedProducts.includes(p.code);
                      return (
                        <button
                          key={p.code}
                          type="button"
                          aria-pressed={active}
                          onClick={() => toggleInquiryProduct(p.code)}
                          className={`rounded-lg border px-3.5 py-2 text-[12px] font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#0B3D2E] bg-[#0B3D2E] text-white'
                              : 'border-gray-200 bg-[#F8FAF0] text-[#374151]'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-fullName" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-fullName"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="Aarav Deshmukh"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-email" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Work Email <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-email"
                      type="email"
                      required
                      value={form.workEmail}
                      onChange={(e) => setForm((f) => ({ ...f, workEmail: e.target.value }))}
                      placeholder="aarav@company.com"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="contact-company" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Company / Plant Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="contact-company"
                      type="text"
                      required
                      value={form.companyName}
                      onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                      placeholder="Precision Auto Components Pvt. Ltd."
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="contact-phone" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Phone Number
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-size" className="block text-[13px] font-semibold text-[#374151] mb-1">
                    Estimated Users & Plants
                  </label>
                  <select
                    id="contact-size"
                    value={form.teamSize}
                    onChange={(e) => setForm((f) => ({ ...f, teamSize: e.target.value }))}
                    className="w-full rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                  >
                    <option value="1-25 employees">1 - 25 users (Single plant)</option>
                    <option value="25-100 employees">25 - 100 users (1-3 plants)</option>
                    <option value="100-500 employees">100 - 500 users (Multi-plant)</option>
                    <option value="500+ enterprise">500+ users / Custom PLC fleet</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="contact-notes" className="block text-[13px] font-semibold text-[#374151] mb-1">
                    Deployment Requirements <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="contact-notes"
                    rows={4}
                    required
                    value={form.inquiryNotes}
                    onChange={(e) => setForm((f) => ({ ...f, inquiryNotes: e.target.value }))}
                    placeholder="Share target products, PLC/MQTT device count, or ERP workflows needed..."
                    className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-6 py-3.5 text-[15px] font-bold text-white hover:bg-[#073318] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <Send size={16} />
                  <span>{submitting ? 'Validating Request...' : 'Submit Sales Request'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </SaasLayout>
  );
}

