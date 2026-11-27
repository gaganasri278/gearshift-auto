import api from './api';

export const notificationService = {
  list: async (unreadOnly = false, limit = 20) => {
    const res = await api.get(`/notifications?unread_only=${unreadOnly}&limit=${limit}`);
    return res.data;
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
