import axiosInstance, { clearApiCache } from './axiosInstance';
import { CMMS_APP_URL } from '../config/api.config';
import { clearCmmsSession } from './cmmsAxios';
import axios from 'axios';
import { API_BASE_URL } from '../config/api.config';

export const unwrapData = (response) => response?.data?.data ?? response?.data;

export const SAAS_STORAGE_KEYS = {
  ACCESS_TOKEN: 'saasToken',
  REFRESH_TOKEN: 'saasRefreshToken',
  USER: 'saasUser',
  ACTIVE_ORG_ID: 'saasActiveOrgId',
};

export const saasHttp = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'ngrok-skip-browser-warning': 'true',
  },
});

saasHttp.interceptors.request.use((config) => {
  const saasToken = localStorage.getItem(SAAS_STORAGE_KEYS.ACCESS_TOKEN);
  if (saasToken) {
    config.headers.Authorization = `Bearer ${saasToken}`;
  }
  return config;
});

saasHttp.interceptors.response.use(
  (response) => {
    if (
      response.data &&
      typeof response.data === 'object' &&
      response.data.success === true &&
      'data' in response.data
    ) {
      response.data = response.data.data;
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && originalRequest && !originalRequest._saasRetry) {
      const refreshToken = localStorage.getItem(SAAS_STORAGE_KEYS.REFRESH_TOKEN);
      if (refreshToken) {
        originalRequest._saasRetry = true;
        try {
          const refreshRes = await axios.post(`${API_BASE_URL}/saas/auth/refresh`, {
            refreshToken,
          });
          const refreshed = refreshRes?.data?.data ?? refreshRes?.data;
          if (refreshed?.accessToken) {
            persistSaasSession(refreshed);
            originalRequest.headers.Authorization = `Bearer ${refreshed.accessToken}`;
            return saasHttp(originalRequest);
          }
        } catch {
          clearSaasStorage();
        }
      }
    }
    return Promise.reject(error);
  },
);

export function persistSaasSession(authPayload) {
  if (authPayload?.accessToken) {
    localStorage.setItem(SAAS_STORAGE_KEYS.ACCESS_TOKEN, authPayload.accessToken);
  }
  if (authPayload?.refreshToken) {
    localStorage.setItem(SAAS_STORAGE_KEYS.REFRESH_TOKEN, authPayload.refreshToken);
  }
  if (authPayload?.account) {
    localStorage.setItem(SAAS_STORAGE_KEYS.USER, JSON.stringify(authPayload.account));
  }
  if (authPayload?.activeOrganizationId) {
    localStorage.setItem(
      SAAS_STORAGE_KEYS.ACTIVE_ORG_ID,
      authPayload.activeOrganizationId,
    );
  }
}

export function clearSaasStorage() {
  localStorage.removeItem(SAAS_STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(SAAS_STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(SAAS_STORAGE_KEYS.USER);
  localStorage.removeItem(SAAS_STORAGE_KEYS.ACTIVE_ORG_ID);
}

export function getStoredSaasToken() {
  return localStorage.getItem(SAAS_STORAGE_KEYS.ACCESS_TOKEN);
}

export function getStoredSaasActiveOrgId() {
  return localStorage.getItem(SAAS_STORAGE_KEYS.ACTIVE_ORG_ID);
}

/**
 * Consistent unified logout across SaaS Control Plane, ERP Session, and CMMS SSO Session.
 */
export async function performUnifiedLogout(navigate, redirectTo = '/') {
  const saasToken = localStorage.getItem(SAAS_STORAGE_KEYS.ACCESS_TOKEN);
  const erpToken = localStorage.getItem('token');

  await Promise.allSettled([
    saasToken ? saasHttp.post('/saas/auth/logout') : Promise.resolve(),
    erpToken ? axiosInstance.post('/auth/logout') : Promise.resolve(),
  ]);

  clearSaasStorage();
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('user');
  localStorage.removeItem('sessionId');
  localStorage.removeItem('saasErpEntitlements');
  clearCmmsSession();
  clearApiCache();

  if (typeof navigate === 'function') {
    navigate(redirectTo, { replace: true });
  }
}

export const saasRegisterApi = async (payload) => {
  const res = await saasHttp.post('/saas/auth/register', payload);
  const data = unwrapData(res);
  persistSaasSession(data);
  return data;
};

export const saasLoginApi = async (payload) => {
  const res = await saasHttp.post('/saas/auth/login', payload);
  const data = unwrapData(res);
  persistSaasSession(data);
  return data;
};

export const saasGetMeApi = async () => {
  const res = await saasHttp.get('/saas/auth/me');
  const data = unwrapData(res);
  if (data?.activeOrganizationId) {
    localStorage.setItem(SAAS_STORAGE_KEYS.ACTIVE_ORG_ID, data.activeOrganizationId);
  }
  return data;
};

export const saasSwitchOrgApi = async (targetOrganizationId) => {
  const res = await saasHttp.post('/saas/auth/switch-org', { targetOrganizationId });
  const data = unwrapData(res);
  persistSaasSession(data);
  return data;
};

export const saasCreateOrgApi = async (payload) => {
  const res = await saasHttp.post('/saas/orgs', payload);
  return unwrapData(res);
};

export const saasGetOrgDashboardApi = async (orgId) => {
  const res = await saasHttp.get(`/saas/orgs/${encodeURIComponent(orgId)}/dashboard`);
  return unwrapData(res);
};

export const saasStartTrialApi = async (orgId, products, currency = 'INR') => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/subscriptions/trial`,
    { products, currency },
  );
  return unwrapData(res);
};

export const saasUpgradeProductsApi = async (orgId, payload) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/subscriptions/upgrade-products`,
    payload,
  );
  return unwrapData(res);
};

export const saasDowngradeProductsApi = async (orgId, payload) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/subscriptions/downgrade`,
    payload,
  );
  return unwrapData(res);
};

export const saasCancelSubscriptionApi = async (orgId, payload) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/subscriptions/cancel`,
    payload,
  );
  return unwrapData(res);
};

export const saasCreateCheckoutApi = async (orgId, payload) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/checkout`,
    payload,
  );
  return unwrapData(res);
};

export const saasGetBillingInvoicesApi = async (orgId) => {
  const res = await saasHttp.get(
    `/saas/orgs/${encodeURIComponent(orgId)}/billing/invoices`,
  );
  return unwrapData(res);
};

export const saasGetBillingTransactionsApi = async (orgId) => {
  const res = await saasHttp.get(
    `/saas/orgs/${encodeURIComponent(orgId)}/billing/transactions`,
  );
  return unwrapData(res);
};

export const saasListMembersApi = async (orgId) => {
  const res = await saasHttp.get(`/saas/orgs/${encodeURIComponent(orgId)}/members`);
  return unwrapData(res);
};

export const saasInviteMemberApi = async (orgId, payload) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/invitations`,
    payload,
  );
  return unwrapData(res);
};

export const saasUpdateMemberRoleApi = async (orgId, memberId, role) => {
  const res = await saasHttp.patch(
    `/saas/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(memberId)}/role`,
    { role },
  );
  return unwrapData(res);
};

export const saasRemoveMemberApi = async (orgId, memberId) => {
  const res = await saasHttp.delete(
    `/saas/orgs/${encodeURIComponent(orgId)}/members/${encodeURIComponent(memberId)}`,
  );
  return unwrapData(res);
};

export const saasRunProvisioningApi = async (orgId) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/provisioning/run`,
  );
  return unwrapData(res);
};

export const saasRetryProvisioningJobApi = async (orgId, jobId) => {
  const res = await saasHttp.post(
    `/saas/orgs/${encodeURIComponent(orgId)}/provisioning/${encodeURIComponent(jobId)}/retry`,
  );
  return unwrapData(res);
};

export const saasUpdateProductAccessApi = async (orgId, payload) => {
  const res = await saasHttp.patch(
    `/saas/orgs/${encodeURIComponent(orgId)}/products/access`,
    payload,
  );
  return unwrapData(res);
};

/**
 * Mints a short-lived, single-audience launch assertion after verifying entitlement, then:
 * - For `ERP`: exchanges assertion into a scoped ERP session & returns internal route (`/seller/reports` or `/admin/reports`)
 * - For `CMMS` / `IOT_SCADA`: returns external launch URL carrying short-lived `?launchToken=...` (zero service secrets exposed!)
 */
export const launchEntitledProductApi = async ({ organizationId, targetProduct }) => {
  const launchRes = await saasHttp.post('/saas/auth/launch-token', {
    organizationId,
    targetProduct,
  });
  const launchData = unwrapData(launchRes);

  if (targetProduct === 'ERP') {
    const erpRes = await axiosInstance.post('/saas/auth/exchange-erp', {
      launchToken: launchData.launchToken,
    });
    const erpData = unwrapData(erpRes);
    if (erpData?.accessToken) {
      localStorage.setItem('token', erpData.accessToken);
    }
    if (erpData?.refreshToken) {
      localStorage.setItem('refreshToken', erpData.refreshToken);
    }
    if (erpData?.user) {
      localStorage.setItem('user', JSON.stringify(erpData.user));
    }
    if (erpData?.entitlements) {
      localStorage.setItem(
        'saasErpEntitlements',
        JSON.stringify(erpData.entitlements),
      );
      window.dispatchEvent(
        new CustomEvent('gmark:entitlements-updated', { detail: erpData.entitlements }),
      );
    }
    clearApiCache();
    const roleUpper = String(erpData?.user?.role || '').toUpperCase();
    return {
      mode: 'internal',
      route: roleUpper === 'ADMIN' ? '/admin/reports' : '/seller/reports',
      erpData,
    };
  }

  const base = CMMS_APP_URL.replace(/\/+$/, '');
  const rawPath = launchData.launchPath || '/dashboard';
  const cleanPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const normalizedPath =
    base.endsWith('/cmms') && cleanPath.startsWith('/cmms/')
      ? cleanPath.slice(5)
      : cleanPath;
  const originBase =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  const url =
    base.startsWith('http://') || base.startsWith('https://')
      ? new URL(`${base}${normalizedPath}`)
      : new URL(`${base}${normalizedPath}`, originBase);
  url.searchParams.set('launchToken', launchData.launchToken);
  return {
    mode: 'external',
    url: url.toString(),
    launchData,
  };
};
