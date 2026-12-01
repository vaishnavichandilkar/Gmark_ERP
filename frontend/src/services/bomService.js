import axiosInstance from './axiosInstance';

const API_PATH = '/bom';

export const getBOMs = async (params) => {
    const response = await axiosInstance.get(API_PATH, { params });
    return response.data;
};

export const getBOMById = async (id) => {
    const response = await axiosInstance.get(`${API_PATH}/${id}`);
    return response.data;
};

export const generateBOMNumber = async () => {
    const response = await axiosInstance.get(`${API_PATH}/generate-number`);
    return response.data;
};

export const createBOM = async (data) => {
    const response = await axiosInstance.post(API_PATH, data);
    return response.data;
};

export const updateBOM = async (id, data) => {
    const response = await axiosInstance.put(`${API_PATH}/${id}`, data);
    return response.data;
};

export const deleteBOM = async (id) => {
    const response = await axiosInstance.delete(`${API_PATH}/${id}`);
    return response.data;
};

const bomService = {
    getBOMs,
    getBOMById,
    generateBOMNumber,
    createBOM,
    updateBOM,
    deleteBOM,
};

export default bomService;
