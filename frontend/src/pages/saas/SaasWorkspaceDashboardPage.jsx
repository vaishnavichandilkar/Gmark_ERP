import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Bell,
  Building2,
  CheckCircle2,
  Cpu,
  CreditCard,
  Layers,
  Lock,
  LogOut,
  Package,
  Plus,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import toast from 'react-hot-toast';
import SaasLayout from '../../components/saas/SaasLayout';
import { ROUTES } from '../../constants/routes';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';
import {
  getStoredSaasActiveOrgId,
  getStoredSaasToken,
  launchEntitledProductApi,
  performUnifiedLogout,
  saasCancelSubscriptionApi,
  saasCreateCheckoutApi,
  saasCreateOrgApi,
  saasDowngradeProductsApi,
  saasGetBillingInvoicesApi,
  saasGetBillingTransactionsApi,
  saasGetMeApi,
  saasGetOrgDashboardApi,
  saasInviteMemberApi,
  saasListMembersApi,
  saasLoginApi,
  saasRemoveMemberApi,
  saasRetryProvisioningJobApi,
  saasRunProvisioningApi,
  saasStartTrialApi,
  saasSwitchOrgApi,
  saasUpdateMemberRoleApi,
  saasUpdateProductAccessApi,
  saasUpgradeProductsApi,
} from '../../services/saasWorkspaceService';

const PRODUCT_META = {
  ERP: {
    title: 'Gmark ERP',
    subtitle: 'Inventory, Purchase, Sales, GST Finance & 54-Node RBAC',
    ctaLabel: 'Open ERP',
    Icon: Package,
    accent: 'text-[#0B3D2E] bg-[#ECFDF5]',
  },
  CMMS: {
    title: 'Gmark CMMS',
    subtitle: 'Assets, Maintenance Schedules, Work Orders & Spare Parts',
    ctaLabel: 'Open Maintenance',
    Icon: Wrench,
    accent: 'text-[#1E3A8A] bg-[#EFF6FF]',
  },
  IOT_SCADA: {
    title: 'Industrial IoT / SCADA',
    subtitle: 'MQTT Telemetry, Real-Time Pump Monitoring & Escalation Alerts',
    ctaLabel: 'Open Monitoring',
    Icon: Cpu,
    accent: 'text-[#0F766E] bg-[#F0FDFA]',
  },
};

const STATUS_BADGE = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TRIAL: 'bg-blue-50 text-blue-700 border-blue-200',
  PAST_DUE: 'bg-amber-50 text-amber-800 border-amber-200',
  SUSPENDED: 'bg-red-50 text-red-700 border-red-200',
  CANCELLED: 'bg-amber-50 text-amber-800 border-amber-200',
  EXPIRED: 'bg-gray-100 text-gray-600 border-gray-200',
  NOT_SUBSCRIBED: 'bg-gray-100 text-gray-600 border-gray-200',
  PENDING: 'bg-amber-50 text-amber-800 border-amber-200',
};

const TABS = [
  { id: 'overview', label: 'Workspace & Products', Icon: Layers },
  { id: 'upgrades', label: 'Add Products & Plans', Icon: Sparkles },
  { id: 'billing', label: 'Billing & Invoices', Icon: CreditCard },
  { id: 'team', label: 'Members & Product Access', Icon: Users },
];

export default function SaasWorkspaceDashboardPage() {
  const navigate = useNavigate();
  useDocumentMeta({
    title: 'Gmark SaaS Workspace Hub',
    description:
      'Manage your multi-product Gmark SaaS organization, subscriptions, team access, invoices, and single sign-on application launches.',
  });

  const [hasSession, setHasSession] = useState(Boolean(getStoredSaasToken()));
  const [loginForm, setLoginForm] = useState({ email: '', password: '' });
  const [loginLoading, setLoginLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [profile, setProfile] = useState(null);
  const [activeOrgId, setActiveOrgId] = useState(getStoredSaasActiveOrgId() || '');
  const [dashboard, setDashboard] = useState(null);
  const [billingData, setBillingData] = useState({ invoices: [], transactions: [] });
  const [membersData, setMembersData] = useState({ members: [], pendingInvitations: [] });

  const [launchingProduct, setLaunchingProduct] = useState(null);
  const [retryingJobId, setRetryingJobId] = useState(null);

  // New org form
  const [showNewOrg, setShowNewOrg] = useState(false);
  const [newOrgForm, setNewOrgForm] = useState({ name: '', gstin: '' });

  // Trial starter / Add-product upgrade state
  const [selectedUpgradeProducts, setSelectedUpgradeProducts] = useState([]);
  const [upgradePreview, setUpgradePreview] = useState(null);
  const [upgradeBusy, setUpgradeBusy] = useState(false);

  // Member invite form
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'MEMBER' });
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  const loadWorkspaceData = useCallback(async (preferredOrgId) => {
    setLoading(true);
    setError('');
    try {
      const me = await saasGetMeApi();
      setProfile(me);
      const targetOrg =
        preferredOrgId ||
        me.activeOrganizationId ||
        me.organizations?.[0]?.organizationId ||
        '';
      setActiveOrgId(targetOrg);

      if (!targetOrg) {
        setDashboard(null);
        return;
      }

      const [dash, invRes, txRes, memRes] = await Promise.all([
        saasGetOrgDashboardApi(targetOrg),
        saasGetBillingInvoicesApi(targetOrg).catch(() => ({ invoices: [] })),
        saasGetBillingTransactionsApi(targetOrg).catch(() => ({ transactions: [] })),
        saasListMembersApi(targetOrg).catch(() => ({ members: [], pendingInvitations: [] })),
      ]);

      setDashboard(dash);
      setBillingData({
        invoices: invRes?.invoices || [],
        transactions: txRes?.transactions || [],
      });
      setMembersData({
        members: memRes?.members || [],
        pendingInvitations: memRes?.pendingInvitations || [],
      });
    } catch (err) {
      if (err?.response?.status === 401) {
        setHasSession(false);
        return;
      }
      setError(
        err?.response?.data?.message ||
          'Failed to load organization workspace details.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasSession) {
      loadWorkspaceData(getStoredSaasActiveOrgId());
    }
  }, [hasSession, loadWorkspaceData]);

  const handleSaasLogin = async (e) => {
    e.preventDefault();
    if (!loginForm.email.trim() || !loginForm.password) return;
    setLoginLoading(true);
    setError('');
    try {
      const res = await saasLoginApi({
        email: loginForm.email.trim(),
        password: loginForm.password,
      });
      setHasSession(true);
      await loadWorkspaceData(res.activeOrganizationId);
      toast.success('Signed in to Gmark SaaS Workspace');
    } catch (err) {
      const msg = err?.response?.data?.message;
      setError(Array.isArray(msg) ? msg[0] : msg || 'SaaS login failed.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSwitchOrg = async (nextOrgId) => {
    if (!nextOrgId || nextOrgId === activeOrgId) return;
    try {
      await saasSwitchOrgApi(nextOrgId);
      setActiveOrgId(nextOrgId);
      setUpgradePreview(null);
      setSelectedUpgradeProducts([]);
      await loadWorkspaceData(nextOrgId);
      toast.success('Switched organization context');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to switch organization');
    }
  };

  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!newOrgForm.name.trim()) return;
    try {
      const created = await saasCreateOrgApi({
        name: newOrgForm.name.trim(),
        ...(newOrgForm.gstin.trim() ? { gstin: newOrgForm.gstin.trim().toUpperCase() } : {}),
      });
      const newId = created?.organization?.id;
      setShowNewOrg(false);
      setNewOrgForm({ name: '', gstin: '' });
      if (newId) {
        await saasSwitchOrgApi(newId);
        await loadWorkspaceData(newId);
      }
      toast.success('New organization workspace created');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not create organization');
    }
  };

  const handleLaunchProduct = async (productCode) => {
    if (!activeOrgId) return;
    setLaunchingProduct(productCode);
    try {
      const launchRes = await launchEntitledProductApi({
        organizationId: activeOrgId,
        targetProduct: productCode,
      });
      if (launchRes.mode === 'internal') {
        navigate(launchRes.route);
      } else {
        window.open(launchRes.url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      toast.error(
        err?.response?.data?.message ||
          `Unable to launch ${PRODUCT_META[productCode]?.title || productCode}`,
      );
    } finally {
      setLaunchingProduct(null);
    }
  };

  const handleRetryProvisioning = async (jobId) => {
    if (!activeOrgId) return;
    setRetryingJobId(jobId || 'all');
    try {
      if (jobId) {
        await saasRetryProvisioningJobApi(activeOrgId, jobId);
      } else {
        await saasRunProvisioningApi(activeOrgId);
      }
      await loadWorkspaceData(activeOrgId);
      toast.success('Provisioning check completed');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Provisioning retry failed');
    } finally {
      setRetryingJobId(null);
    }
  };

  const handleStartTrial = async (products) => {
    if (!activeOrgId || !products?.length) return;
    setUpgradeBusy(true);
    try {
      await saasStartTrialApi(activeOrgId, products, 'INR');
      await loadWorkspaceData(activeOrgId);
      toast.success('Free trial provisioned for selected products');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to start trial');
    } finally {
      setUpgradeBusy(false);
    }
  };

  const handlePreviewUpgrade = async (confirmTrialUpgrade = false) => {
    if (!activeOrgId || selectedUpgradeProducts.length === 0) return;
    setUpgradeBusy(true);
    try {
      const res = await saasUpgradeProductsApi(activeOrgId, {
        addProducts: selectedUpgradeProducts,
        confirmTrialUpgrade,
      });
      setUpgradePreview(res);
      if (res.status === 'UPGRADE_PROVISIONED') {
        setSelectedUpgradeProducts([]);
        setUpgradePreview(null);
        await loadWorkspaceData(activeOrgId);
        toast.success('Products added and linked to your workspace without data loss');
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Upgrade calculation failed');
    } finally {
      setUpgradeBusy(false);
    }
  };

  const handleCreateUpgradeCheckout = async () => {
    if (!activeOrgId || !upgradePreview?.resultingProducts?.length) return;
    setUpgradeBusy(true);
    try {
      await saasCreateCheckoutApi(activeOrgId, {
        products: upgradePreview.resultingProducts,
        planTier: upgradePreview.quote?.planTier || 'STANDARD',
        billingCycle: upgradePreview.quote?.billingCycle || 'MONTHLY',
        currency: upgradePreview.quote?.currency?.code || 'INR',
      });
      await loadWorkspaceData(activeOrgId);
      setActiveTab('billing');
      toast.success('Upgrade invoice & checkout session created. Paid access activates on verified payment settlement.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Checkout creation failed');
    } finally {
      setUpgradeBusy(false);
    }
  };

  const handleToggleProductAccess = async (product) => {
    if (!activeOrgId) return;
    try {
      await saasUpdateProductAccessApi(activeOrgId, {
        productCode: product.productCode,
        isEnabled: !product.isEnabled,
      });
      await loadWorkspaceData(activeOrgId);
      toast.success(`${product.productCode} access updated and synced`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Cannot update product access');
    }
  };

  const handleDowngradeProduct = async (productCode) => {
    if (!activeOrgId) return;
    try {
      await saasDowngradeProductsApi(activeOrgId, {
        removeProducts: [productCode],
        reason: `Customer administrator removed ${productCode} (tenant data preserved).`,
      });
      await loadWorkspaceData(activeOrgId);
      toast.success(`${productCode} removed from subscription; your workspace data remains preserved.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to downgrade product');
    }
  };

  const handleCancelSubscription = async (cancelAtPeriodEnd = true) => {
    if (!activeOrgId) return;
    try {
      await saasCancelSubscriptionApi(activeOrgId, {
        cancelAtPeriodEnd,
        reason: cancelAtPeriodEnd
          ? 'Customer scheduled cancellation at end of current billing period.'
          : 'Customer requested immediate cancellation (business data preserved).',
      });
      await loadWorkspaceData(activeOrgId);
      toast.success(
        cancelAtPeriodEnd
          ? 'Subscription scheduled for cancellation at period end.'
          : 'Subscription cancelled. Business data remains preserved.',
      );
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to cancel subscription');
    }
  };

  const handleInviteMember = async (e) => {
    e.preventDefault();
    if (!activeOrgId || !inviteForm.email.trim()) return;
    setInviteSubmitting(true);
    try {
      await saasInviteMemberApi(activeOrgId, {
        email: inviteForm.email.trim(),
        role: inviteForm.role,
      });
      setInviteForm({ email: '', role: 'MEMBER' });
      await loadWorkspaceData(activeOrgId);
      toast.success('Organization invitation issued');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not send invitation');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleChangeMemberRole = async (memberId, role) => {
    try {
      await saasUpdateMemberRoleApi(activeOrgId, memberId, role);
      await loadWorkspaceData(activeOrgId);
      toast.success('Member role updated');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not update role');
    }
  };

  const handleRemoveMember = async (memberId) => {
    try {
      await saasRemoveMemberApi(activeOrgId, memberId);
      await loadWorkspaceData(activeOrgId);
      toast.success('Member removed from organization');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Could not remove member');
    }
  };

  if (!hasSession) {
    return (
      <SaasLayout>
        <section className="mx-auto max-w-md px-4 py-14">
          <div className="rounded-3xl border border-[#E5E7EB] bg-white p-7 shadow-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#0B3D2E]">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h1 className="font-['Geist_Sans'] text-[22px] font-bold text-[#073318]">
                  Gmark SaaS Hub Sign In
                </h1>
                <p className="text-[12px] text-[#6B7280]">
                  Sign in with your Gmark SaaS account email & password.
                </p>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSaasLogin} className="space-y-4">
              <div>
                <label className="block text-[13px] font-semibold text-[#374151] mb-1">
                  Work Email
                </label>
                <input
                  type="email"
                  required
                  value={loginForm.email}
                  onChange={(e) => setLoginForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="owner@company.com"
                  className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[13px] font-semibold text-[#374151] mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={loginForm.password}
                  onChange={(e) => setLoginForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#D1D5DB] px-3.5 py-2.5 text-[14px] focus:border-[#0B3D2E] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loginLoading}
                className="w-full rounded-xl bg-[#0B3D2E] py-3 text-[14px] font-bold text-white hover:bg-[#073318] cursor-pointer disabled:opacity-60"
              >
                {loginLoading ? 'Signing In...' : 'Open SaaS Workspace'}
              </button>
            </form>

            <div className="border-t border-gray-100 pt-4 text-center text-[13px] text-[#6B7280]">
              New organization?{' '}
              <Link to={ROUTES.CREATE_ACCOUNT} className="font-bold text-[#0B3D2E] hover:underline">
                Create account & select products
              </Link>
            </div>
          </div>
        </section>
      </SaasLayout>
    );
  }

  const org = dashboard?.organization;
  const sub = dashboard?.subscription;
  const accessEval = dashboard?.accessEvaluation;
  const products = dashboard?.products || [];
  const subscribedCodes = products.filter((p) => p.subscribed).map((p) => p.productCode);
  const unsubscribedCodes = products.filter((p) => !p.subscribed).map((p) => p.productCode);

  return (
    <SaasLayout>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        {/* Top Organization Switcher & Session Header */}
        <div className="rounded-3xl border border-[#D1E2D7] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#073318] text-white">
                <Building2 size={22} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-['Geist_Sans'] text-[22px] font-extrabold text-[#073318]">
                    {org?.name || 'Workspace Hub'}
                  </h1>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      STATUS_BADGE[accessEval?.effectiveAccessStatus || 'EXPIRED'] ||
                      STATUS_BADGE.EXPIRED
                    }`}
                  >
                    {sub ? `${sub.status} (${sub.planTier})` : 'NO SUBSCRIPTION'}
                  </span>
                  {dashboard?.viewerRole && (
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-700">
                      Role: {dashboard.viewerRole}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-[#6B7280]">
                  Signed in as <strong>{profile?.account?.email}</strong>
                  {org?.gstin ? ` · GSTIN: ${org.gstin}` : ''}
                  {sub?.trialEndsAt && sub.status === 'TRIAL'
                    ? ` · Trial ends ${sub.trialEndsAt.slice(0, 10)}`
                    : sub?.currentPeriodEnd && sub.status === 'ACTIVE'
                      ? ` · Renews ${sub.currentPeriodEnd.slice(0, 10)}`
                      : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {profile?.organizations?.length > 0 && (
                <select
                  aria-label="Switch active organization"
                  value={activeOrgId}
                  onChange={(e) => handleSwitchOrg(e.target.value)}
                  className="rounded-xl border border-[#D1D5DB] bg-[#F8FAF0] px-3 py-2 text-[13px] font-semibold text-[#111827] focus:border-[#0B3D2E] focus:outline-none"
                >
                  {profile.organizations.map((o) => (
                    <option key={o.organizationId} value={o.organizationId}>
                      {o.name} ({o.role})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => setShowNewOrg((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#0B3D2E] px-3 py-2 text-[13px] font-semibold text-[#0B3D2E] hover:bg-[#ECFDF5] cursor-pointer"
              >
                <Plus size={14} />
                <span>New Organization</span>
              </button>

              <button
                type="button"
                onClick={() => loadWorkspaceData(activeOrgId)}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-xl border border-gray-200 px-3 py-2 text-[13px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                <span>Refresh</span>
              </button>

              <button
                type="button"
                onClick={() => performUnifiedLogout(navigate, ROUTES.HOME)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
              >
                <LogOut size={14} />
                <span>Sign Out</span>
              </button>
            </div>
          </div>

          {showNewOrg && (
            <form
              onSubmit={handleCreateOrg}
              className="mt-4 flex flex-wrap items-end gap-3 rounded-2xl border border-gray-200 bg-[#F8FAF0] p-4"
            >
              <div className="flex-1 min-w-[200px]">
                <label className="block text-[12px] font-semibold text-gray-700 mb-1">
                  New Organization Name
                </label>
                <input
                  type="text"
                  required
                  value={newOrgForm.name}
                  onChange={(e) => setNewOrgForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="North Plant Industries Pvt. Ltd."
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-[13px]"
                />
              </div>
              <div className="w-48">
                <label className="block text-[12px] font-semibold text-gray-700 mb-1">
                  GSTIN (Optional)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={newOrgForm.gstin}
                  onChange={(e) => setNewOrgForm((f) => ({ ...f, gstin: e.target.value }))}
                  placeholder="27AAACB1234F1Z5"
                  className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-[13px] uppercase"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-[#0B3D2E] px-4 py-2 text-[13px] font-bold text-white cursor-pointer"
              >
                Create Organization
              </button>
            </form>
          )}
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-[13px] font-medium text-red-700 flex items-center gap-2">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-bold transition-colors cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-[#0B3D2E] text-white shadow-sm'
                  : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
              }`}
            >
              <tab.Icon size={15} />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab 1: Overview & Product Launch Cards */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            {!sub && activeOrgId && (
              <div className="rounded-3xl border border-emerald-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-[18px] font-bold text-[#073318]">
                    Activate Your First Product Subscription
                  </h2>
                  <p className="text-[13px] text-[#4B5563]">
                    Start a free multi-product trial or select ERP, CMMS, and IoT independently.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={upgradeBusy}
                    onClick={() => handleStartTrial(['ERP', 'CMMS', 'IOT_SCADA'])}
                    className="rounded-xl bg-[#0B3D2E] px-4 py-2.5 text-[13px] font-bold text-white cursor-pointer"
                  >
                    Start Trial (Full Suite)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('upgrades')}
                    className="rounded-xl border border-[#0B3D2E] px-4 py-2.5 text-[13px] font-bold text-[#0B3D2E] cursor-pointer"
                  >
                    Choose Specific Products
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {products.map((product) => {
                const meta = PRODUCT_META[product.productCode] || PRODUCT_META.ERP;
                const Icon = meta.Icon;
                const entitled = Boolean(product.launchAllowed && product.isEnabled);

                return (
                  <div
                    key={product.productCode}
                    className={`rounded-3xl border bg-white p-6 shadow-sm flex flex-col justify-between gap-5 ${
                      entitled ? 'border-emerald-200' : 'border-gray-200'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`flex h-11 w-11 items-center justify-center rounded-2xl ${meta.accent}`}
                        >
                          <Icon size={22} />
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                            STATUS_BADGE[product.status] || STATUS_BADGE.NOT_SUBSCRIBED
                          }`}
                        >
                          {product.status}
                        </span>
                      </div>
                      <div>
                        <h3 className="font-['Geist_Sans'] text-[18px] font-extrabold text-[#073318]">
                          {meta.title}
                        </h3>
                        <p className="mt-1 text-[13px] text-[#4B5563]">{meta.subtitle}</p>
                      </div>

                      {entitled ? (
                        <div className="rounded-2xl bg-[#F8FAF0] p-3 text-[12px] text-[#374151] space-y-1">
                          <div className="flex justify-between">
                            <span>Provisioning</span>
                            <strong
                              className={
                                product.provisioned ? 'text-emerald-700' : 'text-amber-700'
                              }
                            >
                              {product.provisioned ? 'PROVISIONED' : product.provisioningStatus}
                            </strong>
                          </div>
                          <div className="flex justify-between">
                            <span>Seat Quota</span>
                            <strong>{product.limits?.seats || 5} users</strong>
                          </div>
                          {product.productCode === 'IOT_SCADA' && (
                            <div className="flex justify-between">
                              <span>Device Limit</span>
                              <strong>{product.limits?.devices || 0} gateways</strong>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="rounded-2xl bg-gray-50 p-3 text-[12px] text-gray-600 flex items-center gap-2">
                          <Lock size={14} className="shrink-0 text-gray-400" />
                          <span>
                            Not active on current subscription. Upgrade or contact sales to enable access.
                          </span>
                        </div>
                      )}
                    </div>

                    {entitled ? (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={launchingProduct === product.productCode}
                          onClick={() => handleLaunchProduct(product.productCode)}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#0B3D2E] px-4 py-3 text-[13px] font-bold text-white hover:bg-[#073318] cursor-pointer disabled:opacity-60"
                        >
                          <span>
                            {launchingProduct === product.productCode
                              ? 'Issuing Launch Session...'
                              : meta.ctaLabel}
                          </span>
                          <ArrowUpRight size={15} />
                        </button>
                        {(product.provisioningStatus === 'RETRY_SCHEDULED' ||
                          product.provisioningStatus === 'FAILED') && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRetryProvisioning(product.provisioningJobId)
                            }
                            disabled={Boolean(retryingJobId)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] font-bold text-amber-900 cursor-pointer"
                          >
                            <RefreshCw size={13} />
                            <span>Retry Provisioning</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedUpgradeProducts([product.productCode]);
                            setActiveTab('upgrades');
                          }}
                          className="rounded-xl bg-[#0B3D2E] px-3 py-2.5 text-[12px] font-bold text-white hover:bg-[#073318] cursor-pointer"
                        >
                          Add / Upgrade
                        </button>
                        <Link
                          to={`${ROUTES.CONTACT_SALES}?products=${product.productCode}`}
                          className="inline-flex items-center justify-center rounded-xl border border-[#0B3D2E] px-3 py-2.5 text-[12px] font-bold text-[#0B3D2E] hover:bg-[#ECFDF5]"
                        >
                          Contact Sales
                        </Link>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Split: Recent Notifications & Provisioning Health */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell size={18} className="text-[#0B3D2E]" />
                    <h3 className="font-['Geist_Sans'] text-[16px] font-bold text-[#073318]">
                      Recent Workspace Notifications
                    </h3>
                  </div>
                </div>
                {(dashboard?.notifications || []).length === 0 ? (
                  <p className="text-[13px] text-gray-500">No recent workspace notifications.</p>
                ) : (
                  <ul className="space-y-2.5">
                    {dashboard.notifications.map((n) => (
                      <li
                        key={n.id}
                        className="rounded-2xl border border-gray-100 bg-[#F8FAF0] p-3 text-[13px]"
                      >
                        <div className="font-bold text-[#111827]">{n.title}</div>
                        <div className="text-[12px] text-[#4B5563] mt-0.5">{n.detail}</div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 size={18} className="text-[#0B3D2E]" />
                    <h3 className="font-['Geist_Sans'] text-[16px] font-bold text-[#073318]">
                      Product Provisioning Status
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRetryProvisioning(null)}
                    disabled={Boolean(retryingJobId)}
                    className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-[12px] font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer"
                  >
                    <RefreshCw size={12} />
                    <span>Sync Now</span>
                  </button>
                </div>

                {(dashboard?.provisioningJobs || []).length === 0 ? (
                  <p className="text-[13px] text-gray-500">No provisioning jobs queued yet.</p>
                ) : (
                  <div className="space-y-2">
                    {dashboard.provisioningJobs.slice(0, 6).map((job) => (
                      <div
                        key={job.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 px-3 py-2.5 text-[12px]"
                      >
                        <div>
                          <div className="font-bold text-[#111827]">
                            {job.targetService} · {job.jobType}
                          </div>
                          {job.lastError && (
                            <div className="text-rose-600 mt-0.5">{job.lastError}</div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 font-semibold text-gray-700">
                            {job.status}
                          </span>
                          {job.status !== 'SUCCEEDED' && (
                            <button
                              type="button"
                              onClick={() => handleRetryProvisioning(job.id)}
                              disabled={retryingJobId === job.id}
                              className="rounded-lg bg-[#0B3D2E] px-2.5 py-1 text-[11px] font-bold text-white cursor-pointer"
                            >
                              Retry
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Add-Product Upgrade Flow */}
        {activeTab === 'upgrades' && (
          <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-5">
            <div>
              <h2 className="font-['Geist_Sans'] text-[20px] font-bold text-[#073318]">
                Add Products to Organization Workspace
              </h2>
              <p className="text-[13px] text-[#4B5563]">
                Existing workspace data, users, and cross-service mappings are preserved during upgrades.
              </p>
            </div>

            {unsubscribedCodes.length === 0 ? (
              <div className="rounded-2xl border border-emerald-200 bg-[#ECFDF5] p-4 text-[13px] font-semibold text-[#065F46]">
                All three Gmark Unified Suite products (ERP, CMMS, Industrial IoT/SCADA) are already linked to this organization.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {['ERP', 'CMMS', 'IOT_SCADA'].map((code) => {
                    const alreadyActive = subscribedCodes.includes(code);
                    const checked = alreadyActive || selectedUpgradeProducts.includes(code);
                    const meta = PRODUCT_META[code];
                    return (
                      <label
                        key={code}
                        className={`rounded-2xl border p-4 flex items-start gap-3 ${
                          alreadyActive
                            ? 'border-emerald-200 bg-emerald-50/40 cursor-not-allowed'
                            : checked
                              ? 'border-[#0B3D2E] bg-[#F8FAF0] cursor-pointer'
                              : 'border-gray-200 cursor-pointer'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={alreadyActive}
                          checked={checked}
                          onChange={() =>
                            setSelectedUpgradeProducts((prev) =>
                              prev.includes(code)
                                ? prev.filter((item) => item !== code)
                                : [...prev, code],
                            )
                          }
                          className="mt-1 h-4 w-4 accent-[#0B3D2E]"
                        />
                        <div>
                          <div className="font-bold text-[14px] text-[#073318]">
                            {meta.title} {alreadyActive ? '(Active)' : ''}
                          </div>
                          <div className="text-[12px] text-[#6B7280]">{meta.subtitle}</div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={upgradeBusy || selectedUpgradeProducts.length === 0}
                    onClick={() => handlePreviewUpgrade(false)}
                    className="rounded-xl border border-[#0B3D2E] px-4 py-2.5 text-[13px] font-bold text-[#0B3D2E] hover:bg-[#ECFDF5] disabled:opacity-50 cursor-pointer"
                  >
                    Calculate Validated Upgrade Quote
                  </button>
                  {sub?.status === 'TRIAL' && (
                    <button
                      type="button"
                      disabled={upgradeBusy || selectedUpgradeProducts.length === 0}
                      onClick={() => handlePreviewUpgrade(true)}
                      className="rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[#073318] disabled:opacity-50 cursor-pointer"
                    >
                      Add Products to Active Trial Now
                    </button>
                  )}
                  {!sub && (
                    <button
                      type="button"
                      disabled={upgradeBusy || selectedUpgradeProducts.length === 0}
                      onClick={() => handleStartTrial(selectedUpgradeProducts)}
                      className="rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white hover:bg-[#073318] disabled:opacity-50 cursor-pointer"
                    >
                      Start Trial with Selected Products
                    </button>
                  )}
                </div>

                {upgradePreview?.quote && (
                  <div className="rounded-2xl border border-[#D1E2D7] bg-[#F8FAF0] p-5 space-y-3">
                    <div className="flex flex-wrap justify-between gap-2 text-[14px]">
                      <strong>Target Suite: {upgradePreview.quote.combination?.label}</strong>
                      <strong className="text-[#0B3D2E]">
                        {upgradePreview.quote.currency?.symbol}
                        {upgradePreview.quote.total} / {upgradePreview.quote.billingCycle}
                      </strong>
                    </div>
                    <p className="text-[12px] text-[#4B5563]">
                      {upgradePreview.nextAction}
                    </p>
                    <button
                      type="button"
                      disabled={upgradeBusy}
                      onClick={handleCreateUpgradeCheckout}
                      className="rounded-xl bg-[#0B3D2E] px-5 py-2.5 text-[13px] font-bold text-white cursor-pointer"
                    >
                      Create Upgrade Checkout Invoice
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Tab 3: Billing & Invoices */}
        {activeTab === 'billing' && (
          <div className="space-y-6">
            {sub && ['TRIAL', 'ACTIVE', 'PAST_DUE'].includes(sub.status) && (
              <div className="rounded-3xl border border-gray-200 bg-white p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="space-y-1">
                  <h3 className="font-['Geist_Sans'] text-[16px] font-bold text-[#073318]">
                    Subscription Plan Lifecycle & Retention Guarantee
                  </h3>
                  <p className="text-[12px] text-[#4B5563]">
                    Cancelling or removing a product only disables gated module access — your ERP,
                    CMMS, and IoT business records are never deleted automatically.
                  </p>
                  {dashboard?.products?.filter((p) => p.isSubscribed).length > 1 && (
                    <div className="flex flex-wrap gap-2 pt-2">
                      {dashboard.products
                        .filter((p) => p.isSubscribed)
                        .map((p) => (
                          <button
                            key={p.productCode}
                            type="button"
                            onClick={() => handleDowngradeProduct(p.productCode)}
                            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-900 cursor-pointer"
                          >
                            Remove {p.productCode}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sub.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => handleCancelSubscription(true)}
                      className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2 text-[12px] font-bold text-amber-900 cursor-pointer"
                    >
                      Cancel at Period End
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleCancelSubscription(false)}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-[12px] font-bold text-rose-700 cursor-pointer"
                  >
                    Cancel Immediately
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <h3 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                Invoices ({billingData.invoices.length})
              </h3>
              {billingData.invoices.length === 0 ? (
                <p className="text-[13px] text-gray-500">No invoices generated yet.</p>
              ) : (
                <div className="space-y-3">
                  {billingData.invoices.map((inv) => (
                    <div key={inv.id} className="rounded-2xl border border-gray-100 p-4 space-y-1.5">
                      <div className="flex justify-between items-center text-[13px]">
                        <strong>{inv.invoiceNumber}</strong>
                        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-bold">
                          {inv.status}
                        </span>
                      </div>
                      <div className="text-[12px] text-gray-600">
                        Total: {inv.currency} {(inv.totalPaise / 100).toFixed(2)} (Tax:{' '}
                        {(inv.taxPaise / 100).toFixed(2)})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <h3 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                Payment Transactions ({billingData.transactions.length})
              </h3>
              {billingData.transactions.length === 0 ? (
                <p className="text-[13px] text-gray-500">No payment transactions recorded yet.</p>
              ) : (
                <div className="space-y-3">
                  {billingData.transactions.map((tx) => (
                    <div key={tx.id} className="rounded-2xl border border-gray-100 p-4 text-[13px]">
                      <div className="flex justify-between">
                        <strong>{tx.providerCode.toUpperCase()}</strong>
                        <span className="font-bold">{tx.status}</span>
                      </div>
                      <div className="text-[12px] text-gray-600 mt-1">
                        Amount: {tx.currency} {(tx.amountPaise / 100).toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        )}

        {/* Tab 4: Members & Product Access Settings */}
        {activeTab === 'team' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-3xl border border-gray-200 bg-white p-6 space-y-5">
              <h3 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                Organization Members ({membersData.members.length})
              </h3>

              <form onSubmit={handleInviteMember} className="flex flex-wrap gap-2">
                <input
                  type="email"
                  required
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="teammate@company.com"
                  className="flex-1 min-w-[200px] rounded-xl border border-gray-300 px-3 py-2 text-[13px]"
                />
                <select
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm((f) => ({ ...f, role: e.target.value }))}
                  className="rounded-xl border border-gray-300 px-3 py-2 text-[13px]"
                >
                  <option value="ADMIN">Admin</option>
                  <option value="BILLING_MANAGER">Billing Manager</option>
                  <option value="MEMBER">Member</option>
                  <option value="VIEWER">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="rounded-xl bg-[#0B3D2E] px-4 py-2 text-[13px] font-bold text-white cursor-pointer"
                >
                  Invite
                </button>
              </form>

              <div className="space-y-2">
                {membersData.members.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-gray-100 p-3 text-[13px]"
                  >
                    <div>
                      <div className="font-bold text-[#111827]">{m.account?.fullName}</div>
                      <div className="text-[12px] text-gray-500">{m.account?.email}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={m.role}
                        onChange={(e) => handleChangeMemberRole(m.id, e.target.value)}
                        className="rounded-lg border border-gray-200 px-2 py-1 text-[12px]"
                      >
                        <option value="OWNER">OWNER</option>
                        <option value="ADMIN">ADMIN</option>
                        <option value="BILLING_MANAGER">BILLING_MANAGER</option>
                        <option value="MEMBER">MEMBER</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(m.id)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl border border-gray-200 bg-white p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Settings2 size={18} className="text-[#0B3D2E]" />
                <h3 className="font-['Geist_Sans'] text-[17px] font-bold text-[#073318]">
                  Product Access Settings
                </h3>
              </div>
              <p className="text-[12px] text-[#6B7280]">
                Enforced server-side across ERP and CMMS/IoT APIs. Only subscribed products can be enabled.
              </p>

              <div className="space-y-3">
                {products.map((p) => (
                  <div
                    key={p.productCode}
                    className="flex items-center justify-between rounded-2xl border border-gray-100 p-3.5"
                  >
                    <div>
                      <div className="font-bold text-[13px] text-[#111827]">
                        {PRODUCT_META[p.productCode]?.title || p.productCode}
                      </div>
                      <div className="text-[11px] text-gray-500">Status: {p.status}</div>
                    </div>
                    {p.subscribed ? (
                      <button
                        type="button"
                        onClick={() => handleToggleProductAccess(p)}
                        className={`rounded-lg px-3 py-1.5 text-[12px] font-bold cursor-pointer ${
                          p.isEnabled
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-gray-200 text-gray-700'
                        }`}
                      >
                        {p.isEnabled ? 'Enabled' : 'Paused'}
                      </button>
                    ) : (
                      <span className="text-[11px] font-semibold text-gray-400">Not Subscribed</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>
    </SaasLayout>
  );
}
