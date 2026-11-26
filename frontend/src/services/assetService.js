import axiosInstance from './axiosInstance';

const API_PATH = '/masters/asset-master';

export const getAssets = async (params) => {
    const response = await axiosInstance.get(API_PATH, { params });
    return response.data;
};

export const getAssetById = async (id) => {
    const response = await axiosInstance.get(`${API_PATH}/${id}`);
    return response.data;
};

export const createAsset = async (data) => {
    const response = await axiosInstance.post(API_PATH, data);
    return response.data;
};

export const updateAsset = async (id, data) => {
    const response = await axiosInstance.put(`${API_PATH}/${id}`, data);
    return response.data;
};

export const deleteAsset = async (id) => {
    const response = await axiosInstance.delete(`${API_PATH}/${id}`);
    return response.data;
};

export const toggleStatus = async (id, status) => {
    const response = await axiosInstance.patch(`${API_PATH}/${id}/status`, { status });
    return response.data;
};

export const getEmployeesDropdown = async () => {
    const response = await axiosInstance.get(`${API_PATH}/dropdown/employees`);
    return response.data;
};

export const getDepartmentsDropdown = async () => {
    const response = await axiosInstance.get(`${API_PATH}/dropdown/departments`);
    return response.data;
};

export const getCostCentresDropdown = async () => {
    const response = await axiosInstance.get(`${API_PATH}/dropdown/cost-centres`);
    return response.data;
};

export const getUomsDropdown = async () => {
    const response = await axiosInstance.get(`${API_PATH}/dropdown/uoms`);
    return response.data;
};

export const getHsnDropdown = async () => {
    const response = await axiosInstance.get(`${API_PATH}/dropdown/hsn`);
    return response.data;
};

export const getTaxByHsn = async (hsnCode) => {
    const response = await axiosInstance.get(`${API_PATH}/tax-by-hsn`, { params: { hsnCode } });
    return response.data;
};

export const exportAssets = async (params) => {
    const response = await axiosInstance.get(`${API_PATH}/export`, {
        params,
        responseType: 'blob'
    });
    return response;
};

export const downloadSample = async () => {
    const response = await axiosInstance.get(`${API_PATH}/sample`, {
        responseType: 'blob'
    });
    return response;
};

export const importAssets = async (formData) => {
    const response = await axiosInstance.post(`${API_PATH}/import`, formData, {
        headers: {
            'Content-Type': 'multipart/form-data'
        }
    });
    return response.data;
};

export default {
    getAssets,
    getAssetById,
    createAsset,
    updateAsset,
    deleteAsset,
    toggleStatus,
    getEmployeesDropdown,
    getDepartmentsDropdown,
    getCostCentresDropdown,
    getUomsDropdown,
    getHsnDropdown,
    getTaxByHsn,
    exportAssets,
    downloadSample,
    importAssets
};
