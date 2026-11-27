import api from './api';

export const vehicleService = {
  list: async () => {
    const resp = await api.get('/vehicles');
    return resp.data;
  },

  get: async (id) => {
    const resp = await api.get(`/vehicles/${id}`);
    return resp.data;
  },

  create: async (vehicleData) => {
    const resp = await api.post('/vehicles', vehicleData);
    return resp.data;
  },

  update: async (id, vehicleData) => {
    const resp = await api.put(`/vehicles/${id}`, vehicleData);
    return resp.data;
  },

  delete: async (id) => {
    const resp = await api.delete(`/vehicles/${id}`);
    return resp.data;
  },

  getServiceHistory: async (id) => {
    const resp = await api.get(`/vehicles/${id}/service-history`);
    return resp.data;
  },
};
