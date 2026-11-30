import axios from 'axios';

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || 'http://localhost:5000/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Attach JWT Token if available in localStorage
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Standardized Error Handling
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const errorPayload = {
      message: error.response?.data?.error || error.message || 'An unexpected error occurred',
      status: error.response?.status,
      data: error.response?.data,
    };
    return Promise.reject(errorPayload);
  }
);

/**
 * Health check endpoint caller to verify live backend connectivity
 */
export const checkBackendHealth = async () => {
  const startTime = Date.now();
  const response = await api.get('/health');
  const latencyMs = Date.now() - startTime;
  return {
    ...response.data,
    latencyMs,
  };
};

export default api;
