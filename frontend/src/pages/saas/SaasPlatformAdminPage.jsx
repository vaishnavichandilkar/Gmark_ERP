import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  CreditCard,
  FileSearch,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import toast from 'react-hot-toast';
import SaasLayout from '../../components/saas/SaasLayout';
import { ROUTES } from '../../constants/routes';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';
import { performUnifiedLogout, saasGetMeApi } from '../../services/saasWorkspaceService';
import {
  getStoredSaasUser,
  saasAdminGetCatalogApi,
  saasAdminGetOverviewApi,
  saasAdminListAuditLogsApi,
  saasAdminListPaymentsApi,
  saasAdminListProvisioningJobsApi,
  saasAdminLoginApi,
  saasAdminReconcileWebhookApi,
  saasAdminRetryProvisioningJobApi,
  saasAdminSearchOrganizationsApi,
  saasAdminUpdatePlanApi,
  saasAdminUpdateProductApi,
  saasAdminUpdateSubscriptionStatusApi,
  saasAdminUpdateTrialConfigApi,
} from '../../services/saasSuperAdminService';

const TABS = [
  { id: 'orgs', label: 'Organizations & Subscriptions', Icon: Building2 },
  { id: 'catalog', label: 'Catalog, Pricing & Trials', Icon: Sliders },
  { id: 'ops', label: 'Provisioning & Webhooks', Icon: CreditCard },
  { id: 'health', label: 'System Health & Audit Logs', Icon: Activity },
];

const STATUS_COLORS = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TRIAL: 'bg-blue-50 text-blue-700 border-blue-200',
  PAST_DUE: 'bg-amber-50 text-amber-800 border-amber-200',
  SUSPENDED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-amber-50 text-amber-800 border-amber-200',
  EXPIRED: 'bg-gray-100 text-gray-600 border-gray-200',
  PENDING: 'bg-slate-100 text-slate-700 border-slate-200',
};

export default function SaasPlatformAdminPage() {
  const navigate = useNavigate();
  useDocumentMeta({
    title: 'Gmark Platform Super Admin Portal',
    description:
      'Restricted Gmark platform control plane for organization governance, catalog pricing, webhook reconciliation, provisioning recovery, and audit inspection.',
  });

  const [authState, setAuthState] = useState(() => {
    const cached = getStoredSaasUser();
    if (!cached) return 'unauthenticated';
    return cached.isPlatformSuperAdmin === true ? 'authorized' : 'forbidden';
  });
  const [adminAccount, setAdminAccount] = useState(() => getStoredSaasUser());
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginBusy, setLoginBusy] = useState(false);

  const [activeTab, setActiveTab] = useState('orgs');
  const [loading, setLoading] = useState(false);
  const [overview, setOverview] = useState(null);
  const [orgsData, setOrgsData] = useState({ organizations: [], total: 0 });
  const [filters, setFilters] = useState({ search: '', status: '', productCode: '' });

  const [catalog, setCatalog] = useState({ products: [], plans: [], trialConfig: null });
  const [trialDraft, setTrialDraft] = useState(null);
  const [editingPrice, setEditingPrice] = useState({});

  const [jobs, setJobs] = useState([]);
  const [paymentsData, setPaymentsData] = useState({
    invoices: [],
    transactions: [],
    webhookEvents: [],
    reconciliationAlerts: [],
  });
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditOrgFilter, setAuditOrgFilter] = useState('');

  const [statusModalOrg, setStatusModalOrg] = useState(null);
  const [statusReason, setStatusReason] = useState('');
  const [targetStatus, setTargetStatus] = useState('SUSPENDED');
  const [busyKey, setBusyKey] = useState('');

  const loadAllPlatformData = useCallback(async () => {
    setLoading(true);
    try {
      const me = await saasGetMeApi();
      setAdminAccount(me.account);
      if (me.account?.isPlatformSuperAdmin !== true) {
        setAuthState('forbidden');
        return;
      }
      setAuthState('authorized');

      const [ov, orgRes, catRes, jobRes, payRes, logRes] = await Promise.all([
        saasAdminGetOverviewApi(),
        saasAdminSearchOrganizationsApi(filters),
        saasAdminGetCatalogApi(),
        saasAdminListProvisioningJobsApi(),
        saasAdminListPaymentsApi(),
        saasAdminListAuditLogsApi(auditOrgFilter || undefined),
      ]);

      setOverview(ov);
      setOrgsData(orgRes);
      setCatalog(catRes);
      setTrialDraft(catRes.trialConfig);
      setJobs(jobRes.provisioningJobs || []);
      setPaymentsData(payRes);
      setAuditLogs(logRes.auditLogs || []);
    } catch (err) {
      if (err?.response?.status === 401) {
        setAuthState('unauthenticated');
      } else if (err?.response?.status === 403) {
        setAuthState('forbidden');
      } else {
        toast.error(err?.response?.data?.message || 'Failed to load platform control-plane data.');
      }
    } finally {
      setLoading(false);
    }
  }, [filters, auditOrgFilter]);

  useEffect(() => {
    const cached = getStoredSaasUser();
    if (cached) {
      loadAllPlatformData();
    }
  }, [loadAllPlatformData]);

  const handleAdminSignIn = async (e) => {
    e.preventDefault();
    setLoginBusy(true);
    try {
      const res = await saasAdminLoginApi(loginForm);
      setAdminAccount(res.account);
      if (res.account?.isPlatformSuperAdmin !== true) {
        setAuthState('forbidden');
        toast.error('Signed in, but this account does not hold Platform Super Admin privileges.');
        return;
      }
      setAuthState('authorized');
      toast.success('Authenticated as Gmark Platform Super Admin.');
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Platform Super Admin sign-in failed.');
    } finally {
      setLoginBusy(false);
    }
  };

  const handleOrgSearchSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await saasAdminSearchOrganizationsApi(filters);
      setOrgsData(res);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Organization search failed.');
    }
  };

  const handleConfirmStatusChange = async (e) => {
    e.preventDefault();
    if (!statusModalOrg) return;
    setBusyKey(`status-${statusModalOrg.id}`);
    try {
      await saasAdminUpdateSubscriptionStatusApi(statusModalOrg.id, {
        status: targetStatus,
        reason: statusReason || `Operator status transition to ${targetStatus}.`,
      });
      toast.success(`${statusModalOrg.name} subscription updated to ${targetStatus} (audit logged).`);
      setStatusModalOrg(null);
      setStatusReason('');
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Status update failed.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSaveProductPrice = async (product) => {
    const monthly = Number(
      editingPrice[`prod-m-${product.code}`] ?? product.monthlyPricePaise / 100,
    );
    const annual = Number(
      editingPrice[`prod-a-${product.code}`] ?? product.annualPricePaise / 100,
    );
    setBusyKey(`prod-${product.code}`);
    try {
      await saasAdminUpdateProductApi(product.code, {
        monthlyPricePaise: Math.round(monthly * 100),
        annualPricePaise: Math.round(annual * 100),
      });
      toast.success(`Updated pricing for ${product.code}.`);
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Product update failed.');
    } finally {
      setBusyKey('');
    }
  };

  const handleToggleProductActive = async (product) => {
    setBusyKey(`prod-act-${product.code}`);
    try {
      await saasAdminUpdateProductApi(product.code, { isActive: !product.isActive });
      toast.success(`${product.code} ${product.isActive ? 'disabled' : 'enabled'} in catalog.`);
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Product update failed.');
    } finally {
      setBusyKey('');
    }
  };

  const handleUpdatePlanDiscount = async (plan) => {
    const discount = Number(
      editingPrice[`plan-disc-${plan.code}`] ?? plan.bundleDiscountPct,
    );
    setBusyKey(`plan-${plan.code}`);
    try {
      await saasAdminUpdatePlanApi(plan.code, { bundleDiscountPct: discount });
      toast.success(`Updated bundle discount for ${plan.code}.`);
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Plan update failed.');
    } finally {
      setBusyKey('');
    }
  };

  const handleSaveTrialPolicy = async (e) => {
    e.preventDefault();
    if (!trialDraft) return;
    setBusyKey('trial');
    try {
      await saasAdminUpdateTrialConfigApi({
        enabled: Boolean(trialDraft.enabled),
        durationDays: Number(trialDraft.durationDays),
        requiresPaymentMethod: Boolean(trialDraft.requiresPaymentMethod),
        maxSeats: Number(trialDraft.maxSeats),
        maxDevices: Number(trialDraft.maxDevices),
        maxFacilities: Number(trialDraft.maxFacilities),
        allowedProducts: trialDraft.allowedProducts || ['ERP', 'CMMS', 'IOT_SCADA'],
      });
      toast.success('Updated trial policy & limits.');
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Trial policy update failed.');
    } finally {
      setBusyKey('');
    }
  };

  const handleRetryJob = async (jobId) => {
    setBusyKey(`job-${jobId}`);
    try {
      await saasAdminRetryProvisioningJobApi(jobId);
      toast.success('Provisioning job re-executed.');
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Retry failed.');
    } finally {
      setBusyKey('');
    }
  };

  const handleReconcileWebhook = async (eventId, resolution) => {
    setBusyKey(`wh-${eventId}`);
    try {
      const res = await saasAdminReconcileWebhookApi(eventId, {
        resolution,
        note: `Platform Super Admin reconciled with ${resolution}.`,
      });
      toast.success(`Webhook reconciled (${res.processingStatus}).`);
      await loadAllPlatformData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Webhook reconciliation failed.');
    } finally {
      setBusyKey('');
    }
  };

  if (authState === 'unauthenticated') {
    return (
      <SaasLayout>
        <section className="mx-auto max-w-lg px-4 py-16">
          <div className="rounded-3xl border border-amber-200 bg-white p-8 shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-50 p-2.5 text-amber-800">
                <ShieldCheck size={24} />
              </div>
              <div>
                <h1 className="font-['Geist_Sans'] text-[22px] font-bold text-[#073318]">
                  Gmark Platform Super Admin
                </h1>
                <p className="text-[13px] text-[#4B5563]">
                  Restricted SaaS operations portal — separated from customer workspaces.
                </p>
              </div>
            </div>

            <form onSubmit={handleAdminSignIn} className="space-y-4">
              <div>
                <label className="block text-[12px] font-semibold text-gray-700 mb-1">
                  Operator SaaS Email
                </label>
                <input
                  type="email"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="ops@gmark.io"
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-[14px]"
                />
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-gray-700 mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                  className="w-full rounded-xl border border-gray-300 px-3.5 py-2.5 text-[14px]"
                />
              </div>
              <button
                type="submit"
                disabled={loginBusy}
                className="w-full rounded-xl bg-[#0B3D2E] px-4 py-3 text-[14px] font-bold text-white hover:bg-[#073318] cursor-pointer disabled:opacity-60"
              >
                {loginBusy ? 'Verifying Operator Session...' : 'Sign In to Platform Portal'}
              </button>
            </form>
          </div>
        </section>
      </SaasLayout>
    );
  }

  if (authState === 'forbidden') {
    return (
      <SaasLayout>
        <section className="mx-auto max-w-xl px-4 py-16">
          <div className="rounded-3xl border border-red-200 bg-white p-8 shadow-sm text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-700">
              <Lock size={26} />
            </div>
            <h1 className="font-['Geist_Sans'] text-[22px] font-bold text-gray-900">
              Platform Super Admin Privileges Required (403)
            </h1>
            <p className="text-[14px] text-gray-600">
              Signed in as <strong>{adminAccount?.email}</strong>. Customer organization accounts
              (including workspace Owners and Admins) cannot access Gmark platform administration.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to={ROUTES.SAAS_DASHBOARD}
                className="rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white"
              >
                Go to Customer Workspace Hub
              </Link>
              <button
                type="button"
                onClick={() => performUnifiedLogout(navigate, ROUTES.SAAS_SUPERADMIN)}
                className="rounded-xl border border-gray-300 px-5 py-2.5 text-[13px] font-bold text-gray-700 cursor-pointer"
              >
                Switch Operator Account
              </button>
            </div>
          </div>
        </section>
      </SaasLayout>
    );
  }

  return (
    <SaasLayout>
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Operator Header */}
        <div className="rounded-3xl border border-amber-200 bg-white p-6 shadow-sm flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded-2xl bg-amber-50 p-3 text-amber-800">
              <ShieldAlert size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="font-['Geist_Sans'] text-[22px] font-bold text-[#073318]">
                  Gmark Platform Super Admin Control Plane
                </h1>
                <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                  INTERNAL OPERATOR
                </span>
              </div>
              <p className="text-[13px] text-gray-600 mt-0.5">
                Operator: <strong>{adminAccount?.email}</strong> · Every status override, catalog
                change, and reconciliation is written to immutable audit logs. Customer business data
                is never auto-deleted on expiry or suspension.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAllPlatformData}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-gray-300 px-3.5 py-2 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => performUnifiedLogout(navigate, ROUTES.HOME)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <LogOut size={14} />
              <span>Sign Out</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        {overview && (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <div className="text-[11px] font-bold uppercase text-gray-500">System Status</div>
              <div className="mt-1 flex items-center gap-1.5 text-[18px] font-bold text-[#073318]">
                <CheckCircle2 size={18} className="text-emerald-600" />
                <span>{overview.status}</span>
              </div>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <div className="text-[11px] font-bold uppercase text-gray-500">Organizations</div>
              <div className="mt-1 text-[20px] font-bold text-gray-900">
                {overview.metrics?.organizations ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <div className="text-[11px] font-bold uppercase text-gray-500">Active / Trial</div>
              <div className="mt-1 text-[20px] font-bold text-emerald-700">
                {(overview.metrics?.subscriptions?.ACTIVE || 0) +
                  (overview.metrics?.subscriptions?.TRIAL || 0)}
              </div>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <div className="text-[11px] font-bold uppercase text-gray-500">
                Provisioning Alerts
              </div>
              <div className="mt-1 text-[20px] font-bold text-amber-700">
                {overview.metrics?.failedOrRetryingJobs ?? 0}
              </div>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-4">
              <div className="text-[11px] font-bold uppercase text-gray-500">
                Webhook Reconciliation
              </div>
              <div className="mt-1 text-[20px] font-bold text-rose-700">
                {overview.metrics?.unreconciledWebhooks ?? 0}
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const TabIcon = tab.Icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B3D2E] text-white'
                    : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                }`}
              >
                <TabIcon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: Organizations & Subscriptions */}
        {activeTab === 'orgs' && (
          <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-5">
            <form onSubmit={handleOrgSearchSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <div className="relative md:col-span-2">
                <Search size={15} className="absolute left-3.5 top-3 text-gray-400" />
                <input
                  type="text"
                  value={filters.search}
                  onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                  placeholder="Search organization, slug, or customer email..."
                  className="w-full rounded-xl border border-gray-300 pl-9 pr-3 py-2 text-[13px]"
                />
              </div>
              <select
                value={filters.status}
                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                className="rounded-xl border border-gray-300 px-3 py-2 text-[13px]"
              >
                <option value="">All Subscription States</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="TRIAL">TRIAL</option>
                <option value="PAST_DUE">PAST_DUE</option>
                <option value="SUSPENDED">SUSPENDED</option>
                <option value="CANCELLED">CANCELLED</option>
                <option value="EXPIRED">EXPIRED</option>
              </select>
              <div className="flex gap-2">
                <select
                  value={filters.productCode}
                  onChange={(e) => setFilters((f) => ({ ...f, productCode: e.target.value }))}
                  className="flex-1 rounded-xl border border-gray-300 px-3 py-2 text-[13px]"
                >
                  <option value="">All Products</option>
                  <option value="ERP">ERP</option>
                  <option value="CMMS">CMMS</option>
                  <option value="IOT_SCADA">IOT_SCADA</option>
                </select>
                <button
                  type="submit"
                  className="rounded-xl bg-[#0B3D2E] px-4 py-2 text-[13px] font-bold text-white cursor-pointer"
                >
                  Filter
                </button>
              </div>
            </form>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="border-b border-gray-200 text-[11px] font-bold uppercase text-gray-500">
                  <tr>
                    <th className="py-2.5 pr-4">Organization / Customer</th>
                    <th className="py-2.5 pr-4">Subscription</th>
                    <th className="py-2.5 pr-4">Enabled Products</th>
                    <th className="py-2.5 pr-4">Seats / Invoices</th>
                    <th className="py-2.5 text-right">Governance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {orgsData.organizations.map((org) => {
                    const sub = org.subscriptions?.[0];
                    const enabled = (org.entitlements || []).filter((e) => e.isEnabled);
                    return (
                      <tr key={org.id}>
                        <td className="py-3 pr-4">
                          <div className="font-bold text-gray-900">{org.name}</div>
                          <div className="text-[12px] text-gray-500">
                            {org.slug} · {org.createdBy?.email || org.contactEmail}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                              STATUS_COLORS[sub?.status || 'PENDING'] || 'bg-gray-100'
                            }`}
                          >
                            {sub ? `${sub.status} (${sub.planTier})` : 'NONE'}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex flex-wrap gap-1">
                            {enabled.length === 0 ? (
                              <span className="text-gray-400">None enabled</span>
                            ) : (
                              enabled.map((e) => (
                                <span
                                  key={e.productCode}
                                  className="rounded bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-bold text-[#0B3D2E]"
                                >
                                  {e.productCode}
                                </span>
                              ))
                            )}
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-gray-600">
                          {org._count?.memberships ?? 0} members · {org._count?.invoices ?? 0}{' '}
                          invoices
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex gap-2">
                            {sub?.status !== 'SUSPENDED' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusModalOrg(org);
                                  setTargetStatus('SUSPENDED');
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-[12px] font-bold text-red-700 cursor-pointer"
                              >
                                Suspend
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setStatusModalOrg(org);
                                  setTargetStatus('ACTIVE');
                                }}
                                className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[12px] font-bold text-emerald-700 cursor-pointer"
                              >
                                Reactivate
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setAuditOrgFilter(org.id);
                                setActiveTab('health');
                              }}
                              className="rounded-lg border border-gray-200 px-3 py-1.5 text-[12px] font-semibold text-gray-700 cursor-pointer"
                            >
                              Audit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {orgsData.organizations.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-gray-500">
                        No organizations matched your search filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Modal for Audited Suspend / Reactivate */}
        {statusModalOrg && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <form
              onSubmit={handleConfirmStatusChange}
              className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4 shadow-xl"
            >
              <h3 className="font-['Geist_Sans'] text-[18px] font-bold text-gray-900">
                Confirm Subscription Status Change
              </h3>
              <p className="text-[13px] text-gray-600">
                Organization: <strong>{statusModalOrg.name}</strong> · Customer tenant data remains
                completely intact.
              </p>
              <div>
                <label className="block text-[12px] font-semibold text-gray-700 mb-1">
                  Target Status
                </label>
                <select
                  value={targetStatus}
                  onChange={(e) => setTargetStatus(e.target.value)}
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-[13px]"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="PAST_DUE">PAST_DUE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="EXPIRED">EXPIRED</option>
                </select>
              </div>
              <div>
                <label className="block text-[12px] font-semibold text-gray-700 mb-1">
                  Mandatory Audit Reason
                </label>
                <input
                  type="text"
                  required
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="Billing hold / payment verified / customer request..."
                  className="w-full rounded-xl border border-gray-300 px-3 py-2 text-[13px]"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStatusModalOrg(null)}
                  className="rounded-xl border border-gray-300 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyKey.startsWith('status-')}
                  className="rounded-xl bg-[#0B3D2E] px-4 py-2 text-[13px] font-bold text-white cursor-pointer"
                >
                  Apply & Audit
                </button>
              </div>
            </form>
          </div>
        )}

        {/* TAB 2: Catalog, Pricing & Trials */}
        {activeTab === 'catalog' && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <h2 className="font-['Geist_Sans'] text-[18px] font-bold text-[#073318]">
                Products & Base Pricing (INR / Monthly & Annual)
              </h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {catalog.products.map((prod) => (
                  <div key={prod.id} className="rounded-2xl border border-gray-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-gray-900">{prod.name}</div>
                        <div className="text-[11px] font-bold text-gray-500">{prod.code}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleProductActive(prod)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                          prod.isActive
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-200 text-gray-600'
                        }`}
                      >
                        {prod.isActive ? 'ACTIVE' : 'DISABLED'}
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-semibold text-gray-600">
                          Monthly (INR)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={
                            editingPrice[`prod-m-${prod.code}`] ?? prod.monthlyPricePaise / 100
                          }
                          onChange={(e) =>
                            setEditingPrice((p) => ({
                              ...p,
                              [`prod-m-${prod.code}`]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[13px]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-gray-600">
                          Annual (INR)
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={
                            editingPrice[`prod-a-${prod.code}`] ?? prod.annualPricePaise / 100
                          }
                          onChange={(e) =>
                            setEditingPrice((p) => ({
                              ...p,
                              [`prod-a-${prod.code}`]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[13px]"
                        />
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busyKey === `prod-${prod.code}`}
                      onClick={() => handleSaveProductPrice(prod)}
                      className="w-full rounded-xl bg-[#0B3D2E] px-3 py-2 text-[12px] font-bold text-white cursor-pointer"
                    >
                      Save Product Pricing
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
                <h2 className="font-['Geist_Sans'] text-[18px] font-bold text-[#073318]">
                  Bundle Combination Plans
                </h2>
                <div className="space-y-3">
                  {catalog.plans.map((plan) => (
                    <div
                      key={plan.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-100 p-3.5"
                    >
                      <div>
                        <div className="font-bold text-[13px] text-gray-900">{plan.name}</div>
                        <div className="text-[11px] text-gray-500">
                          {plan.code} · {plan.includedProducts?.join(' + ')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          max="60"
                          value={
                            editingPrice[`plan-disc-${plan.code}`] ?? plan.bundleDiscountPct
                          }
                          onChange={(e) =>
                            setEditingPrice((p) => ({
                              ...p,
                              [`plan-disc-${plan.code}`]: e.target.value,
                            }))
                          }
                          className="w-16 rounded-lg border border-gray-300 px-2 py-1 text-[12px]"
                        />
                        <span className="text-[12px] text-gray-600">% off</span>
                        <button
                          type="button"
                          onClick={() => handleUpdatePlanDiscount(plan)}
                          className="rounded-lg border border-[#0B3D2E] px-3 py-1 text-[12px] font-bold text-[#0B3D2E] cursor-pointer"
                        >
                          Update
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {trialDraft && (
                <form
                  onSubmit={handleSaveTrialPolicy}
                  className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <Settings size={18} className="text-[#0B3D2E]" />
                    <h2 className="font-['Geist_Sans'] text-[18px] font-bold text-[#073318]">
                      Trial Policy & Quotas
                    </h2>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center gap-2 text-[13px] font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(trialDraft.enabled)}
                        onChange={(e) =>
                          setTrialDraft((t) => ({ ...t, enabled: e.target.checked }))
                        }
                      />
                      Trials Enabled
                    </label>
                    <label className="flex items-center gap-2 text-[13px] font-semibold">
                      <input
                        type="checkbox"
                        checked={Boolean(trialDraft.requiresPaymentMethod)}
                        onChange={(e) =>
                          setTrialDraft((t) => ({
                            ...t,
                            requiresPaymentMethod: e.target.checked,
                          }))
                        }
                      />
                      Require Card Upfront
                    </label>
                    <div>
                      <label className="text-[11px] font-semibold text-gray-600">
                        Duration (Days)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={trialDraft.durationDays}
                        onChange={(e) =>
                          setTrialDraft((t) => ({ ...t, durationDays: e.target.value }))
                        }
                        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-gray-600">Max Seats</label>
                      <input
                        type="number"
                        min="1"
                        value={trialDraft.maxSeats}
                        onChange={(e) =>
                          setTrialDraft((t) => ({ ...t, maxSeats: e.target.value }))
                        }
                        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-gray-600">Max Devices</label>
                      <input
                        type="number"
                        min="0"
                        value={trialDraft.maxDevices}
                        onChange={(e) =>
                          setTrialDraft((t) => ({ ...t, maxDevices: e.target.value }))
                        }
                        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[13px]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-gray-600">
                        Max Facilities
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={trialDraft.maxFacilities}
                        onChange={(e) =>
                          setTrialDraft((t) => ({ ...t, maxFacilities: e.target.value }))
                        }
                        className="w-full rounded-lg border border-gray-300 px-2.5 py-1.5 text-[13px]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busyKey === 'trial'}
                    className="rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white cursor-pointer"
                  >
                    Save Trial Policy
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: Provisioning Failures & Webhook Reconciliation */}
        {activeTab === 'ops' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <h2 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                Provisioning Queue & Failures ({jobs.length})
              </h2>
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {jobs.map((job) => (
                  <div key={job.id} className="rounded-2xl border border-gray-100 p-3.5 text-[13px]">
                    <div className="flex items-center justify-between gap-2">
                      <strong>
                        {job.targetService} · {job.jobType}
                      </strong>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          job.status === 'SUCCEEDED'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {job.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-gray-500 mt-1">
                      Org: {job.organization?.name || job.organizationId} · Attempts:{' '}
                      {job.attemptCount}/{job.maxAttempts}
                    </div>
                    {job.lastError && (
                      <div className="text-[12px] text-red-700 mt-1">{job.lastError}</div>
                    )}
                    {job.status !== 'SUCCEEDED' && (
                      <button
                        type="button"
                        disabled={busyKey === `job-${job.id}`}
                        onClick={() => handleRetryJob(job.id)}
                        className="mt-2 rounded-lg bg-[#0B3D2E] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Retry Provisioning Job
                      </button>
                    )}
                  </div>
                ))}
                {jobs.length === 0 && (
                  <p className="text-[13px] text-gray-500">No provisioning jobs recorded.</p>
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <h2 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                Payment Webhooks & Reconciliation ({paymentsData.webhookEvents.length})
              </h2>
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {paymentsData.webhookEvents.map((evt) => {
                  const needsAction = [
                    'UNMATCHED',
                    'AMOUNT_MISMATCH',
                    'REQUIRES_RECONCILIATION',
                    'FAILED',
                  ].includes(evt.processingStatus);
                  return (
                    <div
                      key={evt.id}
                      className={`rounded-2xl border p-3.5 text-[13px] ${
                        needsAction ? 'border-rose-200 bg-rose-50/40' : 'border-gray-100'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong>
                          {evt.providerCode} · {evt.eventType}
                        </strong>
                        <span className="rounded-full bg-white border border-gray-200 px-2.5 py-0.5 text-[11px] font-bold">
                          {evt.processingStatus}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        Event ID: {evt.externalEventId} · Sig Valid:{' '}
                        {evt.signatureValid ? 'Yes' : 'No'}
                      </div>
                      {evt.errorMessage && (
                        <div className="text-[12px] text-rose-800 mt-1 flex items-start gap-1">
                          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                          <span>{evt.errorMessage}</span>
                        </div>
                      )}
                      {needsAction && (
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyKey === `wh-${evt.id}`}
                            onClick={() => handleReconcileWebhook(evt.id, 'ACTIVATE_IF_PAID')}
                            className="rounded-lg bg-[#0B3D2E] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                          >
                            Settle & Activate
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `wh-${evt.id}`}
                            onClick={() => handleReconcileWebhook(evt.id, 'REFUND_REQUIRED')}
                            className="rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-900 cursor-pointer"
                          >
                            Flag Refund
                          </button>
                          <button
                            type="button"
                            disabled={busyKey === `wh-${evt.id}`}
                            onClick={() => handleReconcileWebhook(evt.id, 'MARK_RECONCILED')}
                            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-[11px] font-bold text-gray-700 cursor-pointer"
                          >
                            Mark Reconciled
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
                {paymentsData.webhookEvents.length === 0 && (
                  <p className="text-[13px] text-gray-500">No payment webhook events logged yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: System Health & Audit Logs */}
        {activeTab === 'health' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-4 rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <h2 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                Service & Security Posture
              </h2>
              {overview && (
                <div className="space-y-2.5 text-[13px]">
                  <div className="flex justify-between rounded-xl bg-gray-50 p-3">
                    <span>PostgreSQL Control Plane</span>
                    <strong className="text-emerald-700">
                      {overview.dependencies?.postgres?.status}
                    </strong>
                  </div>
                  <div className="flex justify-between rounded-xl bg-gray-50 p-3">
                    <span>CMMS / IoT Service</span>
                    <strong>{overview.dependencies?.cmmsService?.status}</strong>
                  </div>
                  <div className="pt-2 space-y-1.5 text-[12px]">
                    <div className="font-bold text-gray-700 uppercase">Runtime Security Flags</div>
                    {Object.entries(overview.securityFlags || {}).map(([k, v]) => (
                      <div key={k} className="flex justify-between border-b border-gray-100 py-1">
                        <span className="text-gray-600">{k}</span>
                        <span className="font-bold text-gray-900">{String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-8 rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileSearch size={18} className="text-[#0B3D2E]" />
                  <h2 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                    Immutable Audit Trail ({auditLogs.length})
                  </h2>
                </div>
                {auditOrgFilter && (
                  <button
                    type="button"
                    onClick={() => setAuditOrgFilter('')}
                    className="rounded-lg border border-gray-300 px-3 py-1 text-[12px] font-semibold text-gray-700 cursor-pointer"
                  >
                    Clear Org Filter
                  </button>
                )}
              </div>

              <div className="space-y-2 max-h-[520px] overflow-y-auto">
                {auditLogs.map((log) => (
                  <div key={log.id} className="rounded-xl border border-gray-100 p-3 text-[12px]">
                    <div className="flex flex-wrap justify-between gap-2">
                      <strong className="text-[#073318]">{log.action}</strong>
                      <span className="text-gray-500">
                        {log.createdAt ? new Date(log.createdAt).toLocaleString() : ''}
                      </span>
                    </div>
                    <div className="text-gray-600 mt-0.5">
                      Resource: {log.resourceType || '-'} / {log.resourceId || '-'} · Org:{' '}
                      {log.organizationId || 'PLATFORM'}
                    </div>
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="text-[13px] text-gray-500">No audit records returned.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </section>
    </SaasLayout>
  );
}
