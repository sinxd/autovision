import api from './api';

export const getCities = async () => {
  const response = await api.get('/master/cities');
  return response.data;
};

export const getBrands = async (type?: string) => {
  const response = await api.get('/master/brands', { params: { type } });
  return response.data;
};

export const getModels = async (brandId: string) => {
  const response = await api.get(`/master/brands/${brandId}/models`);
  return response.data;
};

export const getVariants = async (modelId: string) => {
  const response = await api.get(`/master/models/${modelId}/variants`);
  return response.data;
};

export const getYears = async (variantId: string) => {
  const response = await api.get(`/master/variants/${variantId}/years`);
  return response.data;
};

export const getColors = async (brandId: string) => {
  const response = await api.get(`/master/brands/${brandId}/colors`);
  return response.data;
};

export const getCategories = async (vehicleType?: string) => {
  const response = await api.get(`/master/categories${vehicleType ? `?vehicle_type=${vehicleType}` : ''}`);
  return response.data;
};
