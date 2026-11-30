import api from './api.js';

// In-flight request deduplication map to prevent simultaneous duplicate fetches
let inFlightListRequest = null;

export const notificationService = {
  list: async (unreadOnly = false, limit = 20) => {
    // If a list request is already in-flight, return the same promise to prevent duplicates
    if (inFlightListRequest) {
      return inFlightListRequest;
    }

    inFlightListRequest = (async () => {
      try {
        const res = await api.get(`/notifications?unread_only=${unreadOnly}&limit=${limit}`);
        return res.data;
      } finally {
        inFlightListRequest = null;
      }
    })();

    return inFlightListRequest;
  },

  markAsRead: async (id) => {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data;
  },

  markAllAsRead: async () => {
    const res = await api.post('/notifications/mark-all-read');
    return res.data;
  }
};
