import axiosInstance from './axiosInstance';

const API_PATH = '/bom-transactions';

export const getTransactions = async (params) => {
    const response = await axiosInstance.get(API_PATH, { params });
    return response.data;
};

export const getTransactionById = async (id) => {
    const response = await axiosInstance.get(`${API_PATH}/${id}`);
    return response.data;
};

export const generateTransactionNumber = async () => {
    const response = await axiosInstance.get(`${API_PATH}/generate-number`);
    return response.data;
};

export const getStockDetails = async (productIds) => {
    const query = Array.isArray(productIds) ? productIds.join(',') : productIds;
    const response = await axiosInstance.get(`${API_PATH}/stock-details`, {
        params: { productIds: query }
    });
    return response.data;
};

export const createTransaction = async (data) => {
    const response = await axiosInstance.post(API_PATH, data);
    return response.data;
};

export const updateTransaction = async (id, data) => {
    const response = await axiosInstance.put(`${API_PATH}/${id}`, data);
    return response.data;
};

export const deleteTransaction = async (id) => {
    const response = await axiosInstance.delete(`${API_PATH}/${id}`);
    return response.data;
};

const bomTransactionService = {
    getTransactions,
    getTransactionById,
    generateTransactionNumber,
    getStockDetails,
    createTransaction,
    updateTransaction,
    deleteTransaction,
};

export default bomTransactionService;

