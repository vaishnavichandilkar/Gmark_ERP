const rawApiUrl = import.meta.env.VITE_API_BASE_URL;
const rawServerUrl = import.meta.env.VITE_SERVER_URL;
const rawCmmsApiUrl = import.meta.env.VITE_CMMS_API_URL;
const rawCmmsAppUrl = import.meta.env.VITE_CMMS_APP_URL;

const getSafeApiBaseUrl = () => {
  if (rawApiUrl && rawApiUrl.startsWith('/')) {
    return rawApiUrl;
  }
  // Prevent Mixed Content error when main site is loaded over HTTPS
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    if (rawApiUrl && rawApiUrl.startsWith('http://')) {
      const currentHost = window.location.hostname;
      if (rawApiUrl.includes(currentHost)) {
        return rawApiUrl.replace('http://', 'https://');
      }
      return '/api/v1';
    }
  }
  return rawApiUrl || '/api/v1';
};

const getSafeServerUrl = () => {
  if (rawServerUrl && rawServerUrl.startsWith('/')) {
    return rawServerUrl;
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'https:') {
    if (rawServerUrl && rawServerUrl.startsWith('http://')) {
      const currentHost = window.location.hostname;
      if (rawServerUrl.includes(currentHost)) {
        return rawServerUrl.replace('http://', 'https://');
      }
      return '';
    }
  }
  return rawServerUrl || '';
};

const getSafeCmmsApiUrl = () => {
  if (rawCmmsApiUrl && rawCmmsApiUrl.startsWith('/')) {
    return rawCmmsApiUrl;
  }
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && rawCmmsApiUrl?.startsWith('http://')) {
    const currentHost = window.location.hostname;
    if (rawCmmsApiUrl.includes(currentHost)) {
      return rawCmmsApiUrl.replace('http://', 'https://');
    }
    return '/cmms-api';
  }
  return rawCmmsApiUrl || '/cmms-api';
};

export const API_BASE_URL = getSafeApiBaseUrl();
export const SERVER_URL = getSafeServerUrl();
export const CMMS_API_BASE_URL = getSafeCmmsApiUrl();
export const CMMS_APP_URL = (() => {
  if (rawCmmsAppUrl && rawCmmsAppUrl.trim()) {
    return rawCmmsAppUrl.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const currentHost = window.location.hostname;
    if (currentHost === 'localhost' || currentHost === '127.0.0.1') {
      return `${window.location.protocol}//${currentHost}:5173`;
    }
    return '/cmms';
  }
  return '/cmms';
})();

