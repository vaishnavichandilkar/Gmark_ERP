import axios from 'axios';
import { CMMS_API_BASE_URL } from '../config/api.config';

const CMMS_TOKEN_KEY = 'cmmsToken';
const CMMS_REFRESH_KEY = 'cmmsRefreshToken';
const CMMS_USER_KEY = 'cmmsUser';

let exchangePromise = null;

export const getStoredCmmsSession = () => {
  try {
    return {
      accessToken: localStorage.getItem(CMMS_TOKEN_KEY) || null,
      refreshToken: localStorage.getItem(CMMS_REFRESH_KEY) || null,
      user: JSON.parse(localStorage.getItem(CMMS_USER_KEY) || 'null'),
    };
  } catch {
    return { accessToken: null, refreshToken: null, user: null };
  }
};

export const clearCmmsSession = () => {
  localStorage.removeItem(CMMS_TOKEN_KEY);
  localStorage.removeItem(CMMS_REFRESH_KEY);
  localStorage.removeItem(CMMS_USER_KEY);
};

export const ensureCmmsSession = async (forceRefresh = false) => {
  const existing = getStoredCmmsSession();
  if (!forceRefresh && existing.accessToken) {
    return existing;
  }

  const erpToken = localStorage.getItem('token');
  if (!erpToken) {
    throw new Error('ERP session required for CMMS authentication.');
  }

  if (exchangePromise) {
    return exchangePromise;
  }

  exchangePromise = axios
    .post(
      `${CMMS_API_BASE_URL}/auth/erp-exchange`,
      { erpAccessToken: erpToken },
      { timeout: 10000 },
    )
    .then((res) => {
      const payload = res.data?.data ?? res.data;
      if (!payload?.accessToken) {
        throw new Error('CMMS SSO token exchange did not return an access token.');
      }
      localStorage.setItem(CMMS_TOKEN_KEY, payload.accessToken);
      if (payload.refreshToken) {
        localStorage.setItem(CMMS_REFRESH_KEY, payload.refreshToken);
      }
      if (payload.user) {
        localStorage.setItem(
          CMMS_USER_KEY,
          JSON.stringify({
            ...payload.user,
            canonicalIdentityId: payload.canonicalIdentityId,
            erpTenantId: payload.erpTenantId,
            erpUserId: payload.erpUserId,
          }),
        );
      }
      return getStoredCmmsSession();
    })
    .finally(() => {
      exchangePromise = null;
    });

  return exchangePromise;
};

const cmmsAxios = axios.create({
  baseURL: CMMS_API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

cmmsAxios.interceptors.request.use(
  async (config) => {
    const isAuthExchange = config.url?.includes('/auth/erp-exchange');
    if (!isAuthExchange) {
      let token = localStorage.getItem(CMMS_TOKEN_KEY);
      if (!token && localStorage.getItem('token')) {
        try {
          const session = await ensureCmmsSession();
          token = session.accessToken;
        } catch {
          // Allow callers to catch the subsequent 401 or service error gracefully
        }
      }
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  },
  (error) => Promise.reject(error),
);

cmmsAxios.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) return Promise.reject(error);

    if (
      error.response?.status === 401 &&
      !originalRequest._cmmsRetry &&
      !originalRequest.url?.includes('/auth/erp-exchange') &&
      !originalRequest.url?.includes('/auth/refresh')
    ) {
      originalRequest._cmmsRetry = true;
      const cmmsRefresh = localStorage.getItem(CMMS_REFRESH_KEY);

      if (cmmsRefresh) {
        try {
          const refreshRes = await axios.post(`${CMMS_API_BASE_URL}/auth/refresh`, {
            refreshToken: cmmsRefresh,
          });
          const data = refreshRes.data;
          if (data?.accessToken) {
            localStorage.setItem(CMMS_TOKEN_KEY, data.accessToken);
            if (data.refreshToken) {
              localStorage.setItem(CMMS_REFRESH_KEY, data.refreshToken);
            }
            originalRequest.headers.Authorization = `Bearer ${data.accessToken}`;
            return cmmsAxios(originalRequest);
          }
        } catch {
          // Fall back to fresh ERP token exchange below
        }
      }

      if (localStorage.getItem('token')) {
        try {
          const fresh = await ensureCmmsSession(true);
          if (fresh?.accessToken) {
            originalRequest.headers.Authorization = `Bearer ${fresh.accessToken}`;
            return cmmsAxios(originalRequest);
          }
        } catch {
          clearCmmsSession();
        }
      }
    }

    return Promise.reject(error);
  },
);

export default cmmsAxios;

