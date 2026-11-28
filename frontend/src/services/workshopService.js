import api from './api';

export const workshopService = {
  // Operational Dashboard
  getDashboard: async () => {
    const response = await api.get('/workshop/dashboard');
    return response.data;
  },

  // Mechanics List
  getMechanics: async () => {
    const response = await api.get('/workshop/mechanics');
    return response.data;
  },

  // Job Cards Management
  getJobCards: async (params = {}) => {
    const response = await api.get('/job-cards', { params });
    return response.data;
  },

  getJobCard: async (id) => {
    const response = await api.get(`/job-cards/${id}`);
    return response.data;
  },

  createJobCard: async (data) => {
    const response = await api.post('/job-cards', data);
    return response.data;
  },

  assignMechanic: async (id, mechanicId) => {
    const response = await api.patch(`/job-cards/${id}/assign-mechanic`, {
      mechanic_id: mechanicId
    });
    return response.data;
  },

  updateStatus: async (id, status, notes = '') => {
    const response = await api.patch(`/job-cards/${id}/status`, {
      status,
      notes
    });
    return response.data;
  },

  updateJobCardStatus: async (id, status, notes = '') => {
    const response = await api.patch(`/job-cards/${id}/status`, {
      status,
      notes
    });
    return response.data;
  },

  // Parts Management
  addPart: async (id, partData) => {
    const response = await api.post(`/job-cards/${id}/parts`, partData);
    return response.data;
  },

  addJobCardPart: async (id, partData) => {
    const response = await api.post(`/job-cards/${id}/parts`, partData);
    return response.data;
  },

  removePart: async (id, partId) => {
    const response = await api.delete(`/job-cards/${id}/parts/${partId}`);
    return response.data;
  },

  deleteJobCardPart: async (id, partId) => {
    const response = await api.delete(`/job-cards/${id}/parts/${partId}`);
    return response.data;
  },

  // Labour Management
  updateLabour: async (id, labourData) => {
    const response = await api.patch(`/job-cards/${id}/labour`, labourData);
    return response.data;
  },

  updateJobCardLabour: async (id, labourData) => {
    const response = await api.patch(`/job-cards/${id}/labour`, labourData);
    return response.data;
  },

  // Booking Acceptance & Rejection
  acceptBooking: async (bookingId) => {
    const response = await api.patch(`/bookings/${bookingId}/accept`);
    return response.data;
  },

  rejectBooking: async (bookingId, rejectionReason) => {
    const response = await api.patch(`/bookings/${bookingId}/reject`, {
      rejection_reason: rejectionReason
    });
    return response.data;
  }
};
