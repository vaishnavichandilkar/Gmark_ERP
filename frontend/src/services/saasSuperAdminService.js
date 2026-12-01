import {
  clearSaasStorage,
  getStoredSaasToken,
  saasHttp,
  saasLoginApi,
  unwrapData,
} from './saasWorkspaceService';

export const getStoredSaasUser = () => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem('saasUser');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const isPlatformSuperAdminSession = () => {
  const user = getStoredSaasUser();
  return Boolean(getStoredSaasToken() && user?.isPlatformSuperAdmin === true);
};

export const saasAdminLoginApi = saasLoginApi;
export const saasAdminClearSession = clearSaasStorage;

export const saasAdminGetOverviewApi = async () => {
  const res = await saasHttp.get('/saas/superadmin/overview');
  return unwrapData(res);
};

export const saasAdminSearchOrganizationsApi = async ({ search, status, productCode } = {}) => {
  const res = await saasHttp.get('/saas/superadmin/organizations/search', {
    params: {
      ...(search ? { search } : {}),
      ...(status ? { status } : {}),
      ...(productCode ? { productCode } : {}),
    },
  });
  return unwrapData(res);
};

export const saasAdminUpdateSubscriptionStatusApi = async (orgId, payload) => {
  const res = await saasHttp.patch(
    `/saas/superadmin/organizations/${encodeURIComponent(orgId)}/subscription-status`,
    payload,
  );
  return unwrapData(res);
};

export const saasAdminGetCatalogApi = async () => {
  const res = await saasHttp.get('/saas/superadmin/catalog');
  return unwrapData(res);
};

export const saasAdminUpdateProductApi = async (productCode, payload) => {
  const res = await saasHttp.patch(
    `/saas/superadmin/catalog/products/${encodeURIComponent(productCode)}`,
    payload,
  );
  return unwrapData(res);
};

export const saasAdminUpdatePlanApi = async (planCode, payload) => {
  const res = await saasHttp.patch(
    `/saas/superadmin/catalog/plans/${encodeURIComponent(planCode)}`,
    payload,
  );
  return unwrapData(res);
};

export const saasAdminUpdateTrialConfigApi = async (payload) => {
  const res = await saasHttp.put('/saas/superadmin/trial-config', payload);
  return unwrapData(res);
};

export const saasAdminListProvisioningJobsApi = async (orgId) => {
  const res = await saasHttp.get('/saas/superadmin/provisioning-jobs', {
    params: orgId ? { organizationId: orgId } : undefined,
  });
  return unwrapData(res);
};

export const saasAdminRetryProvisioningJobApi = async (jobId) => {
  const res = await saasHttp.post(
    `/saas/superadmin/provisioning-jobs/${encodeURIComponent(jobId)}/retry`,
  );
  return unwrapData(res);
};

export const saasAdminListPaymentsApi = async ({ status, organizationId } = {}) => {
  const res = await saasHttp.get('/saas/superadmin/payments', {
    params: {
      ...(status ? { status } : {}),
      ...(organizationId ? { organizationId } : {}),
    },
  });
  return unwrapData(res);
};

export const saasAdminReconcileWebhookApi = async (eventId, payload) => {
  const res = await saasHttp.post(
    `/saas/superadmin/payments/webhooks/${encodeURIComponent(eventId)}/reconcile`,
    payload,
  );
  return unwrapData(res);
};

export const saasAdminListAuditLogsApi = async (organizationId) => {
  const res = await saasHttp.get('/saas/superadmin/audit-logs', {
    params: organizationId ? { organizationId } : undefined,
  });
  return unwrapData(res);
};
