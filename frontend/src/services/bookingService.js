import api from './api';

export const bookingService = {
  list: async (status = null) => {
    const url = status ? `/bookings?status=${status}` : '/bookings';
    const resp = await api.get(url);
    return resp.data;
  },

  get: async (id) => {
    const resp = await api.get(`/bookings/${id}`);
    return resp.data;
  },

  getSlots: async (dateStr) => {
    const resp = await api.get(`/bookings/slots?date=${dateStr}`);
    return resp.data;
  },

  create: async (bookingData) => {
    const resp = await api.post('/bookings', bookingData);
    return resp.data;
  },

  cancel: async (id, cancellationReason = null) => {
    const resp = await api.patch(`/bookings/${id}/cancel`, {
      cancellation_reason: cancellationReason
    });
    return resp.data;
  },
};
