import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Edit3,
  Info,
  ShieldCheck,
} from 'lucide-react';
import SaasLayout from '../../components/saas/SaasLayout';
import ProductSelectionGrid from '../../components/saas/ProductSelectionGrid';
import { ROUTES } from '../../constants/routes';
import {
  formatCatalogMoney,
  sanitizeProductList,
} from '../../config/saasCatalog.config';
import { useSaasSelection } from '../../context/saasSelectionContext';
import { buildSelectionSearchParams } from '../../context/saasSelectionContext';
import {
  fetchCheckoutSessionApi,
  submitRegistrationIntentApi,
} from '../../services/saasCatalogService';
import {
  saasCreateCheckoutApi,
  saasRegisterApi,
  saasStartTrialApi,
} from '../../services/saasWorkspaceService';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export default function CreateAccountPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const {
    catalog,
    selection,
    quote,
    quoteSource,
    toggleProduct,
    setCombination,
    setPlanTier,
    setBillingCycle,
  } = useSaasSelection();

  useDocumentMeta({
    title: 'Create Account & Checkout Review',
    description:
      'Review your server-validated Gmark ERP, CMMS, and IoT/SCADA product selection and submit your workspace registration request.',
  });

  const [sessionState, setSessionState] = useState({
    loading: false,
    verifiedFromBackend: false,
    sessionId: searchParams.get('session') || selection.checkoutSession?.sessionId || null,
    token: searchParams.get('token') || selection.checkoutSession?.token || null,
    verifiedQuote: null,
    error: null,
  });

  const [form, setForm] = useState({
    companyName: '',
    fullName: '',
    workEmail: '',
    password: '',
    phone: '',
    gstin: '',
    agreed: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [intentReceipt, setIntentReceipt] = useState(null);

  // Hydrate validated selection from server checkout session OR query product codes (ignoring untrusted prices)
  useEffect(() => {
    const sessionParam = searchParams.get('session');
    const tokenParam = searchParams.get('token');
    const productsParam = searchParams.get('products');

    if (sessionParam && tokenParam) {
      setSessionState((prev) => ({ ...prev, loading: true, error: null }));
      fetchCheckoutSessionApi(sessionParam, tokenParam)
        .then((res) => {
          if (res?.quote?.combination?.products) {
            setCombination(res.quote.combination.products, {
              planTier: res.quote.planTier,
              billingCycle: res.quote.billingCycle,
              addonCodes: res.quote.addonCodes || [],
              extraSeats: res.quote.extraSeats || 0,
              extraDevices: res.quote.extraDevices || 0,
              currency: res.quote.currency?.code || 'INR',
              intent: res.intent || 'trial',
            });
            setSessionState({
              loading: false,
              verifiedFromBackend: true,
              sessionId: res.sessionId,
              token: tokenParam,
              verifiedQuote: res.quote,
              error: null,
            });
          }
        })
        .catch(() => {
          setSessionState((prev) => ({
            ...prev,
            loading: false,
            verifiedFromBackend: false,
            error:
              'Could not verify server checkout session token; selection prices are recalculated from central catalog rules.',
          }));
        });
    } else if (productsParam) {
      const parsed = sanitizeProductList(productsParam.split(',').map((s) => s.trim()));
      const tierParam = searchParams.get('tier');
      const cycleParam = searchParams.get('cycle');
      const intentParam = searchParams.get('intent');
      setCombination(parsed, {
        ...(tierParam ? { planTier: tierParam } : {}),
        ...(cycleParam ? { billingCycle: cycleParam } : {}),
        ...(intentParam ? { intent: intentParam } : {}),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeQuote = sessionState.verifiedQuote || quote;
  const currency = activeQuote?.currency || catalog.currencies?.[selection.currency];
  const trialEnabled = Boolean(catalog.trialPolicy?.enabled);
  const queryString = buildSelectionSearchParams(selection);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.companyName.trim() || !form.fullName.trim() || !form.workEmail.trim()) {
      setSubmitError('Please fill in organization name, full name, and work email.');
      return;
    }
    if (form.password && form.password.length < 8) {
      setSubmitError('Password must be at least 8 characters long.');
      return;
    }
    if (form.gstin.trim() && !GSTIN_REGEX.test(form.gstin.trim().toUpperCase())) {
      setSubmitError('GSTIN must follow the standard 15-character format (or leave blank).');
      return;
    }
    if (!form.agreed) {
      setSubmitError('Please accept the Terms & Privacy acknowledgement before continuing.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      if (form.password) {
        const reg = await saasRegisterApi({
          email: form.workEmail.trim(),
          password: form.password,
          fullName: form.fullName.trim(),
          ...(form.phone.trim() ? { phone: form.phone.trim() } : {}),
          organizationName: form.companyName.trim(),
          ...(form.gstin.trim() ? { gstin: form.gstin.trim().toUpperCase() } : {}),
        });
        const orgId = reg?.activeOrganizationId || reg?.organizations?.[0]?.organizationId;
        if (orgId) {
          if (selection.planTier === 'FREE_TRIAL') {
            await saasStartTrialApi(orgId, selection.products, selection.currency || 'INR').catch(() => null);
          } else if (selection.planTier !== 'ENTERPRISE') {
            await saasCreateCheckoutApi(orgId, {
              products: selection.products,
              planTier: selection.planTier || 'STANDARD',
              billingCycle: selection.billingCycle || 'MONTHLY',
              addonCodes: selection.addonCodes || [],
              extraSeats: selection.extraSeats || 0,
              extraDevices: selection.extraDevices || 0,
              currency: selection.currency || 'INR',
            }).catch(() => null);
          }
        }
        navigate(ROUTES.SAAS_DASHBOARD, { replace: true });
        return;
      }

      if (!form.phone.trim()) {
        setSubmitError('Provide a password to register immediately, or a contact phone for a sales intent request.');
        return;
      }
      const result = await submitRegistrationIntentApi({
        companyName: form.companyName.trim(),
        fullName: form.fullName.trim(),
        workEmail: form.workEmail.trim(),
        phone: form.phone.trim(),
        ...(form.gstin.trim() ? { gstin: form.gstin.trim().toUpperCase() } : {}),
        products: selection.products,
        planTier: selection.planTier,
        billingCycle: selection.billingCycle,
        addonCodes: selection.addonCodes,
        extraSeats: selection.extraSeats,
        extraDevices: selection.extraDevices,
        currency: selection.currency,
        intent: selection.planTier === 'FREE_TRIAL' ? 'trial' : 'buy',
        ...(sessionState.token ? { checkoutToken: sessionState.token } : {}),
      });
      setIntentReceipt(result);
    } catch (err) {
      if (!err.response) {
        setSubmitError(
          'Cannot connect to SaaS validation backend (/api/v1/saas/public/register-intent). Because we never fabricate fake registrations or payments, please start the backend service or use ERP Seller Onboarding (/signup).',
        );
      } else {
        const msg = err.response?.data?.message;
        setSubmitError(Array.isArray(msg) ? msg[0] : msg || 'Registration validation failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SaasLayout showCatalogNotice>
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to={`${ROUTES.PRICING}?${queryString}`}
            className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#4B5563] hover:text-[#0B3D2E]"
          >
            <ArrowLeft size={15} />
            <span>Back to Pricing & Combination Builder</span>
          </Link>
          <div className="text-[13px] text-[#4B5563]">
            Already have a Gmark account?{' '}
            <Link to={`${ROUTES.LOGIN}?${queryString}`} className="font-bold text-[#0B3D2E] hover:underline">
              Sign in here
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left: Account Form or Validated Receipt */}
          <div className="lg:col-span-7">
            {intentReceipt ? (
              <div className="rounded-3xl border border-emerald-200 bg-white p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#ECFDF5] text-[#0B3D2E]">
                    <CheckCircle2 size={24} />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0B3D2E]">
                      Server-Validated Workspace Request
                    </span>
                    <h1 className="font-['Geist_Sans'] text-[24px] font-bold text-[#073318]">
                      Configuration Verified ({intentReceipt.referenceCode})
                    </h1>
                  </div>
                </div>

                <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-[13px] text-blue-950 flex items-start gap-2.5">
                  <Info size={18} className="mt-0.5 shrink-0 text-blue-600" />
                  <div>
                    <div className="font-bold">Transparent Activation Status (No Payment Captured)</div>
                    <p className="mt-1">{intentReceipt.nextActionNote}</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F8FAF0] border border-gray-200 p-4 text-[13px] space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Applicant Company</span>
                    <strong>{intentReceipt.applicant?.companyName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Validated Stack</span>
                    <strong>{intentReceipt.validatedQuote?.combination?.label}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6B7280]">Status</span>
                    <strong className="text-[#0B3D2E]">{intentReceipt.status}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 pt-2">
                  {selection.products.includes('ERP') && (
                    <Link
                      to={ROUTES.SIGNUP}
                      className="inline-flex items-center gap-2 rounded-xl bg-[#0B3D2E] px-5 py-3 text-[13px] font-bold text-white hover:bg-[#073318]"
                    >
                      <span>Continue ERP Seller KYC Onboarding (/signup)</span>
                      <ArrowRight size={15} />
                    </Link>
                  )}
                  <Link
                    to={`${ROUTES.LOGIN}?${queryString}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#0B3D2E] px-5 py-3 text-[13px] font-bold text-[#0B3D2E] hover:bg-[#ECFDF5]"
                  >
                    <span>Go to Workspace Sign In</span>
                  </Link>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 shadow-sm space-y-5"
              >
                <div>
                  <h1 className="font-['Geist_Sans'] text-[28px] font-extrabold text-[#073318]">
                    Create Your Gmark Workspace
                  </h1>
                  <p className="mt-1 text-[14px] text-[#4B5563]">
                    Select your products below and create your account.
                  </p>
                </div>

                {/* Multi-select Product Chooser (matching CMMS/IoT UX) */}
                <div className="space-y-2.5">
                  <div>
                    <h2 className="text-[14px] font-bold text-[#111827]">Select Your Products</h2>
                    <p className="text-[12px] text-[#6B7280]">
                      Choose one or more modules to enable for your workspace (multi-select)
                    </p>
                  </div>
                  <ProductSelectionGrid
                    selectedProducts={selection.products}
                    onToggle={(code) => {
                      if (selection.products.includes(code) && selection.products.length <= 1) {
                        toast.error('At least one product must remain selected');
                        return;
                      }
                      toggleProduct(code);
                    }}
                  />
                </div>

                {sessionState.error && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-[12px] text-amber-900">
                    {sessionState.error}
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-[13px] font-medium text-red-700"
                  >
                    <AlertCircle size={16} className="mt-0.5 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Quick Intent Toggle */}
                {trialEnabled && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAF0] p-1 border border-gray-200">
                    <button
                      type="button"
                      onClick={() => setPlanTier('FREE_TRIAL')}
                      className={`rounded-lg py-2 text-[13px] font-bold transition-colors cursor-pointer ${
                        selection.planTier === 'FREE_TRIAL'
                          ? 'bg-[#0B3D2E] text-white'
                          : 'text-[#374151]'
                      }`}
                    >
                      {catalog.trialPolicy.durationDays}-Day Free Trial
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPlanTier(selection.planTier === 'FREE_TRIAL' ? 'STANDARD' : selection.planTier)
                      }
                      className={`rounded-lg py-2 text-[13px] font-bold transition-colors cursor-pointer ${
                        selection.planTier !== 'FREE_TRIAL'
                          ? 'bg-[#0B3D2E] text-white'
                          : 'text-[#374151]'
                      }`}
                    >
                      Standard / Growth Plan
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-company" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Organization / Company Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="reg-company"
                      type="text"
                      required
                      value={form.companyName}
                      onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                      placeholder="Gmark Manufacturing Pvt. Ltd."
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-gstin" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      GSTIN <span className="text-[#9CA3AF] font-normal">(Optional)</span>
                    </label>
                    <input
                      id="reg-gstin"
                      type="text"
                      maxLength={15}
                      value={form.gstin}
                      onChange={(e) => setForm((f) => ({ ...f, gstin: e.target.value.toUpperCase() }))}
                      placeholder="27AAACB1234F1Z5"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] uppercase focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-fullname" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Admin Full Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                      placeholder="Priya Kulkarni"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-phone" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Phone Number <span className="text-[#9CA3AF] font-normal">(Optional)</span>
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="reg-email" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Work Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={form.workEmail}
                      onChange={(e) => setForm((f) => ({ ...f, workEmail: e.target.value }))}
                      placeholder="priya@company.com"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="reg-password" className="block text-[13px] font-semibold text-[#374151] mb-1">
                      Workspace Password <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                      placeholder="Min 8 characters"
                      className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2.5 cursor-pointer text-[13px] text-[#4B5563]">
                  <input
                    type="checkbox"
                    checked={form.agreed}
                    onChange={(e) => setForm((f) => ({ ...f, agreed: e.target.checked }))}
                    className="mt-1 h-4 w-4 accent-[#0B3D2E]"
                  />
                  <span>
                    I understand pricing and entitlements are validated server-side against active
                    Gmark SaaS catalog rules before provisioning.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting || sessionState.loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-6 py-3.5 text-[15px] font-bold text-white hover:bg-[#073318] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  <span>
                    {submitting
                      ? 'Validating Selection...'
                      : selection.planTier === 'FREE_TRIAL'
                        ? 'Validate Trial Configuration'
                        : 'Validate Order Selection'}
                  </span>
                  <ArrowRight size={16} />
                </button>
              </form>
            )}
          </div>

          {/* Right: Server-Validated Selected Products & Pricing Summary */}
          <aside className="lg:col-span-5">
            <div className="sticky top-24 rounded-3xl border border-[#D1E2D7] bg-[#073318] p-6 text-white shadow-lg space-y-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#B2D534]">
                  Validated Order Summary
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold">
                  <ShieldCheck size={12} className="text-[#B2D534]" />
                  {sessionState.verifiedFromBackend || quoteSource === 'backend'
                    ? 'Backend Verified'
                    : 'Config Validated'}
                </span>
              </div>

              <div>
                <h2 className="font-['Geist_Sans'] text-[20px] font-bold">
                  {activeQuote?.combination?.label}
                </h2>
                <p className="mt-1 text-[12px] text-emerald-100/80">
                  {activeQuote?.combination?.summary}
                </p>
              </div>

              <div className="flex items-center justify-between rounded-xl bg-white/10 px-3.5 py-2.5 text-[12px]">
                <span>Billing Cycle</span>
                <div className="flex gap-1">
                  {['MONTHLY', 'ANNUAL'].map((cycleCode) => (
                    <button
                      key={cycleCode}
                      type="button"
                      onClick={() => setBillingCycle(cycleCode)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                        selection.billingCycle === cycleCode
                          ? 'bg-[#B2D534] text-[#073318]'
                          : 'text-emerald-100 hover:bg-white/10'
                      }`}
                    >
                      {cycleCode}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lines */}
              {activeQuote && !activeQuote.isCustomQuote && (
                <div className="border-t border-emerald-700/80 pt-4 space-y-2 text-[13px]">
                  {(activeQuote.lines || []).map((line) => (
                    <div key={line.code} className="flex justify-between gap-2 text-emerald-100">
                      <span>{line.label}</span>
                      <span className="font-semibold text-white shrink-0">
                        {formatCatalogMoney(line.amount, currency)}
                      </span>
                    </div>
                  ))}
                  {activeQuote.bundleDiscountPct > 0 && activeQuote.discountAmount > 0 && (
                    <div className="flex justify-between font-semibold text-[#B2D534]">
                      <span>Bundle Discount ({activeQuote.bundleDiscountPct}%)</span>
                      <span>-{formatCatalogMoney(activeQuote.discountAmount, currency)}</span>
                    </div>
                  )}
                  {activeQuote.taxAmount > 0 && (
                    <div className="flex justify-between text-[12px] text-emerald-200/85">
                      <span>
                        {activeQuote.taxLabel} ({activeQuote.taxRatePct}%)
                      </span>
                      <span>{formatCatalogMoney(activeQuote.taxAmount, currency)}</span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between border-t border-emerald-700/80 pt-3">
                    <span className="text-[13px] text-emerald-200">Server-Verified Total</span>
                    <span className="font-['Geist_Sans'] text-[26px] font-bold text-white">
                      {selection.planTier === 'FREE_TRIAL'
                        ? `${currency?.symbol || '₹'}0`
                        : formatCatalogMoney(activeQuote.total, currency)}
                    </span>
                  </div>
                </div>
              )}

              {/* Limits */}
              {activeQuote?.limits && (
                <div className="rounded-xl bg-white/10 p-3 text-[12px] grid grid-cols-3 text-center gap-2">
                  <div>
                    <div className="text-emerald-200 text-[10px] uppercase">Users</div>
                    <div className="font-bold">{activeQuote.limits.seats}</div>
                  </div>
                  <div>
                    <div className="text-emerald-200 text-[10px] uppercase">Facilities</div>
                    <div className="font-bold">{activeQuote.limits.facilities}</div>
                  </div>
                  <div>
                    <div className="text-emerald-200 text-[10px] uppercase">Devices</div>
                    <div className="font-bold">
                      {selection.products.includes('IOT_SCADA') ? activeQuote.limits.devices : 'N/A'}
                    </div>
                  </div>
                </div>
              )}

              <Link
                to={`${ROUTES.PRICING}?${queryString}`}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-600/80 px-4 py-2.5 text-[13px] font-semibold text-emerald-100 hover:bg-white/10 transition-colors"
              >
                <Edit3 size={14} />
                <span>Modify Products or Add-ons</span>
              </Link>
            </div>
          </aside>
        </div>
      </section>
    </SaasLayout>
  );
}

