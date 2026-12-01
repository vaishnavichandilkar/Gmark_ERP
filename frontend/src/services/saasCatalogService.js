import axiosInstance from './axiosInstance';

const unwrapData = (response) => response?.data?.data ?? response?.data;

export const fetchSaasCatalogApi = async () => {
  const response = await axiosInstance.get('/saas/public/catalog');
  return unwrapData(response);
};

export const calculateSaasQuoteApi = async (selection) => {
  // Never forward untrusted client price or discount fields
  const payload = {
    products: selection.products,
    planTier: selection.planTier,
    billingCycle: selection.billingCycle,
    addonCodes: selection.addonCodes || [],
    extraSeats: Number(selection.extraSeats || 0),
    extraDevices: Number(selection.extraDevices || 0),
    currency: selection.currency || 'INR',
  };
  const response = await axiosInstance.post('/saas/public/quote', payload);
  return unwrapData(response);
};

export const createCheckoutSessionApi = async (selection) => {
  const payload = {
    products: selection.products,
    planTier: selection.planTier,
    billingCycle: selection.billingCycle,
    addonCodes: selection.addonCodes || [],
    extraSeats: Number(selection.extraSeats || 0),
    extraDevices: Number(selection.extraDevices || 0),
    currency: selection.currency || 'INR',
    intent: selection.intent || 'trial',
  };
  const response = await axiosInstance.post('/saas/public/checkout-sessions', payload);
  return unwrapData(response);
};

export const fetchCheckoutSessionApi = async (sessionId, token) => {
  const query = token ? `?token=${encodeURIComponent(token)}` : '';
  const response = await axiosInstance.get(
    `/saas/public/checkout-sessions/${encodeURIComponent(sessionId)}${query}`,
  );
  return unwrapData(response);
};

export const submitRegistrationIntentApi = async (payload) => {
  const response = await axiosInstance.post('/saas/public/register-intent', payload);
  return unwrapData(response);
};

export const submitContactSalesApi = async (payload) => {
  const response = await axiosInstance.post('/saas/public/contact-sales', payload);
  return unwrapData(response);
};

