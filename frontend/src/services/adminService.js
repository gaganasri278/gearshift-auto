import api from './api';
import { serviceCatalogService } from './serviceCatalogService';

export const adminService = {
  // Operational Dashboard & Analytics
  getDashboard: async () => {
    const response = await api.get('/admin/dashboard');
    return response.data;
  },

  // Customer Management
  getCustomers: async (params = {}) => {
    const response = await api.get('/admin/customers', { params });
    return response.data;
  },

  getCustomer: async (id) => {
    const response = await api.get(`/admin/customers/${id}`);
    return response.data;
  },

  toggleCustomerStatus: async (id, isActive) => {
    const response = await api.patch(`/admin/customers/${id}/status`, { is_active: isActive });
    return response.data;
  },

  // Staff & Mechanic Management
  getStaff: async (params = {}) => {
    const response = await api.get('/admin/staff', { params });
    return response.data;
  },

  createStaff: async (data) => {
    const response = await api.post('/admin/staff', data);
    return response.data;
  },

  updateStaff: async (id, data) => {
    const response = await api.put(`/admin/staff/${id}`, data);
    return response.data;
  },

  toggleStaffStatus: async (id, isActive) => {
    const response = await api.patch(`/admin/staff/${id}/status`, { is_active: isActive });
    return response.data;
  },

  // Service Catalog & Pricing Management
  getCategories: async () => {
    const response = await api.get('/admin/categories');
    return response.data;
  },

  createCategory: async (data) => {
    const response = await api.post('/admin/categories', data);
    serviceCatalogService.clearCache();
    return response.data;
  },

  updateCategory: async (id, data) => {
    const response = await api.put(`/admin/categories/${id}`, data);
    serviceCatalogService.clearCache();
    return response.data;
  },

  deleteCategory: async (id) => {
    const response = await api.delete(`/admin/categories/${id}`);
    serviceCatalogService.clearCache();
    return response.data;
  },

  getServices: async (params = {}) => {
    const response = await api.get('/admin/services', { params });
    return response.data;
  },

  createService: async (data) => {
    const response = await api.post('/admin/services', data);
    serviceCatalogService.clearCache();
    return response.data;
  },

  updateService: async (id, data) => {
    const response = await api.put(`/admin/services/${id}`, data);
    serviceCatalogService.clearCache();
    return response.data;
  },

  deleteService: async (id) => {
    const response = await api.delete(`/admin/services/${id}`);
    serviceCatalogService.clearCache();
    return response.data;
  },

  // Workshop-wide Bookings Management
  getBookings: async (params = {}) => {
    const response = await api.get('/admin/bookings', { params });
    return response.data;
  },

  updateBookingStatus: async (id, status, reason = '') => {
    const response = await api.patch(`/admin/bookings/${id}/status`, { status, reason });
    return response.data;
  }
};
