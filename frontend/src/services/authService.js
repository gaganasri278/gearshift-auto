import api, { AUTH_TIMEOUT } from './api.js';

export const authService = {
  register: async (formData) => {
    const res = await api.post('/auth/register', formData, { timeout: AUTH_TIMEOUT });
    return res.data;
  },

  login: async (email, password) => {
    const res = await api.post('/auth/login', { email, password }, { timeout: AUTH_TIMEOUT });
    return res.data;
  },

  getProfile: async () => {
    const res = await api.get('/auth/me', { timeout: AUTH_TIMEOUT });
    return res.data;
  },

  updateProfile: async (data) => {
    const res = await api.patch('/auth/profile', data);
    return res.data;
  },

  changePassword: async (currentPassword, newPassword) => {
    const res = await api.post('/auth/change-password', {
      current_password: currentPassword,
      new_password: newPassword
    });
    return res.data;
  },

  logout: async () => {
    const res = await api.post('/auth/logout');
    return res.data;
  }
};
