import axiosInstance from './axiosInstance';

const accessControlService = {
  getModulesTree: async () => {
    const res = await axiosInstance.get('/access-control/modules-tree');
    return Array.isArray(res.data) ? res.data : [];
  },

  listRoles: async () => {
    const res = await axiosInstance.get('/access-control/roles');
    return res.data;
  },

  getRole: async (roleKey) => {
    const res = await axiosInstance.get(
      `/access-control/roles/${encodeURIComponent(roleKey)}`,
    );
    return res.data;
  },

  createRole: async (payload) => {
    const res = await axiosInstance.post('/access-control/roles', payload);
    return res.data;
  },

  updateRole: async (roleKey, payload) => {
    const res = await axiosInstance.put(
      `/access-control/roles/${encodeURIComponent(roleKey)}`,
      payload,
    );
    return res.data;
  },

  deleteRole: async (roleKey) => {
    const res = await axiosInstance.delete(
      `/access-control/roles/${encodeURIComponent(roleKey)}`,
    );
    return res.data;
  },

  getEmployees: async (status = 'ACTIVE', search = '') => {
    const res = await axiosInstance.get('/employees', {
      params: { status, ...(search ? { search } : {}) },
    });
    return Array.isArray(res.data) ? res.data : [];
  },

  getEmployeePermissions: async (employeeId) => {
    const res = await axiosInstance.get(
      `/access-control/employees/${employeeId}/permissions`,
    );
    return res.data;
  },

  saveEmployeePermissions: async (employeeId, permissions) => {
    const res = await axiosInstance.post(
      `/access-control/employees/${employeeId}/permissions`,
      { permissions },
    );
    return res.data;
  },

  toggleUserAccessStatus: async (employeeId, isActive) => {
    const res = await axiosInstance.patch(
      `/access-control/employees/${employeeId}/status`,
      { isActive },
    );
    return res.data;
  },

  getUsersByStatus: async ({
    status = 'ACTIVE',
    search = '',
    page = 1,
    limit = 15,
  } = {}) => {
    const res = await axiosInstance.get('/access-control/users', {
      params: {
        status,
        page,
        limit,
        ...(search ? { search } : {}),
      },
    });
    return res.data;
  },

  getMyPermissions: async () => {
    const res = await axiosInstance.get('/access-control/me');
    return res.data;
  },

  quickCreateEmployee: async (payload) => {
    const res = await axiosInstance.post('/masters/employee-master', payload);
    return res.data;
  },

  getActiveVerticals: async () => {
    const res = await axiosInstance.get('/masters/department-master');
    const list = Array.isArray(res.data) ? res.data : [];
    return list.filter((d) => d.status === 'ACTIVE' || !d.status);
  },
};

export default accessControlService;
