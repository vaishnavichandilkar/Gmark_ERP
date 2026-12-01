import axiosInstance from './axiosInstance';
import cmmsAxios, { ensureCmmsSession } from './cmmsAxios';
import { CMMS_APP_URL } from '../config/api.config';

export const integrationService = {
  // --- ERP Integration APIs ---
  getContext: async () => {
    const res = await axiosInstance.get('/integration/context');
    return res.data;
  },

  getMyMappedPermissions: async () => {
    const res = await axiosInstance.get('/integration/permissions/me');
    return res.data;
  },

  getAssetsWithLinks: async (params = { page: 1, limit: 25 }) => {
    const res = await axiosInstance.get('/integration/assets', { params });
    return res.data;
  },

  getSuppliersWithLinks: async (params = { page: 1, limit: 50 }) => {
    const res = await axiosInstance.get('/integration/suppliers', { params });
    return res.data;
  },

  getProductsWithLinks: async (params = { page: 1, limit: 25 }) => {
    const res = await axiosInstance.get('/integration/products', { params });
    return res.data;
  },

  getInventoryAvailability: async (params = { page: 1, limit: 50 }) => {
    const res = await axiosInstance.get('/integration/inventory/availability', { params });
    return res.data;
  },

  getInventoryIssues: async (params = { page: 1, limit: 25 }) => {
    const res = await axiosInstance.get('/integration/inventory/issues', { params });
    return res.data;
  },

  listLinks: async (entityType) => {
    const res = await axiosInstance.get('/integration/links', {
      params: entityType ? { entityType } : undefined,
    });
    return Array.isArray(res.data) ? res.data : [];
  },

  upsertLink: async (payload) => {
    const res = await axiosInstance.post('/integration/links', payload);
    return res.data;
  },

  getCmmsWorkOrdersViaErp: async (params = { page: 1, limit: 25 }) => {
    const res = await axiosInstance.get('/integration/cmms/work-orders', { params });
    return res.data;
  },

  createCmmsWorkOrderViaErp: async (payload) => {
    const res = await axiosInstance.post('/integration/cmms/work-orders', payload);
    return res.data;
  },

  getCmmsDevicesViaErp: async () => {
    const res = await axiosInstance.get('/integration/cmms/devices');
    return Array.isArray(res.data) ? res.data : [];
  },

  getCmmsAlertsViaErp: async () => {
    const res = await axiosInstance.get('/integration/cmms/alerts');
    return Array.isArray(res.data) ? res.data : [];
  },

  // --- Direct CMMS + IoT APIs (via exchanged SSO JWT) ---
  ensureCmmsSession,

  buildCmmsSsoUrl: (targetPath = '/dashboard') => {
    const cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    const erpToken = localStorage.getItem('token');
    const url = new URL(`${CMMS_APP_URL}${cleanPath}`);
    if (erpToken) {
      url.searchParams.set('erpToken', erpToken);
    }
    return url.toString();
  },

  getCmmsMachines: async () => {
    const res = await cmmsAxios.get('/machines');
    return Array.isArray(res.data) ? res.data : res.data?.data || [];
  },

  getCmmsWorkOrders: async (params) => {
    const res = await cmmsAxios.get('/work-orders', { params });
    return Array.isArray(res.data) ? res.data : [];
  },

  getCmmsWorkOrderById: async (id) => {
    const res = await cmmsAxios.get(`/work-orders/${id}`);
    return res.data;
  },

  getCmmsWorkOrderMetrics: async () => {
    const res = await cmmsAxios.get('/work-orders/metrics/historical');
    return res.data;
  },

  createCmmsWorkOrder: async (payload) => {
    const res = await cmmsAxios.post('/work-orders', payload);
    return res.data;
  },

  approveCmmsWorkOrder: async (id, payload) => {
    const res = await cmmsAxios.post(`/work-orders/${id}/approve`, payload);
    return res.data;
  },

  rejectCmmsWorkOrder: async (id, rejectionReason) => {
    const res = await cmmsAxios.post(`/work-orders/${id}/reject`, { rejectionReason });
    return res.data;
  },

  completeCmmsWorkOrder: async (id, payload) => {
    const res = await cmmsAxios.post(`/work-orders/${id}/complete`, payload);
    return res.data;
  },

  closeCmmsWorkOrder: async (id) => {
    const res = await cmmsAxios.post(`/work-orders/${id}/close`);
    return res.data;
  },

  getCmmsSchedules: async (params) => {
    const res = await cmmsAxios.get('/schedules', { params });
    return Array.isArray(res.data) ? res.data : [];
  },

  triggerCmmsSchedule: async (id) => {
    const res = await cmmsAxios.post(`/schedules/${id}/trigger`);
    return res.data;
  },

  getCmmsSpares: async () => {
    const res = await cmmsAxios.get('/spare-parts');
    return Array.isArray(res.data) ? res.data : [];
  },

  getCmmsSpareErpAvailability: async (sparePartId) => {
    const res = await cmmsAxios.get(`/integration/spares/${sparePartId}/erp-availability`);
    return res.data;
  },

  getCmmsSuppliers: async (search) => {
    const res = await cmmsAxios.get('/suppliers', { params: search ? { search } : undefined });
    return Array.isArray(res.data) ? res.data : [];
  },

  syncCmmsSuppliersFromErp: async () => {
    const res = await cmmsAxios.post('/integration/suppliers/sync-from-erp');
    return res.data;
  },

  getCmmsUsers: async () => {
    const res = await cmmsAxios.get('/users');
    return Array.isArray(res.data) ? res.data : [];
  },

  linkMachineToAsset: async (machineId, erpAssetId) => {
    const res = await cmmsAxios.post('/integration/assets/link-machine', {
      machineId: Number(machineId),
      erpAssetId: Number(erpAssetId),
    });
    return res.data;
  },

  linkSpareToProduct: async (sparePartId, erpProductId) => {
    const res = await cmmsAxios.post('/integration/spares/link-product', {
      sparePartId: Number(sparePartId),
      erpProductId: Number(erpProductId),
    });
    return res.data;
  },

  linkSupplierToAccount: async (supplierId, erpAccountId) => {
    const res = await cmmsAxios.post('/integration/suppliers/link-account', {
      supplierId: Number(supplierId),
      erpAccountId: Number(erpAccountId),
    });
    return res.data;
  },

  createPurchaseOrderForWorkOrder: async (workOrderId, payload) => {
    const res = await cmmsAxios.post(
      `/integration/work-orders/${workOrderId}/purchase-requisition`,
      payload,
    );
    return res.data;
  },

  getCmmsDevices: async () => {
    const res = await cmmsAxios.get('/devices');
    return Array.isArray(res.data) ? res.data : [];
  },

  getCmmsDeviceDashboard: async (deviceId) => {
    const res = await cmmsAxios.get(`/devices/${deviceId}/dashboard`);
    return res.data;
  },

  getCmmsAlerts: async () => {
    const res = await cmmsAxios.get('/alerts');
    return Array.isArray(res.data) ? res.data : res.data?.alerts || [];
  },
};

export default integrationService;

