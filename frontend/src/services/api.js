import axios from 'axios';

const API_BASE_URL = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL) || 'http://localhost:5000/api/v1';

// Standard request timeout (30 seconds)
export const DEFAULT_TIMEOUT = 30000;

// Extended timeout for authentication and cold-start sensitive operations (60 seconds)
// Render free-tier web services take 30-50 seconds to spin up from idle
export const AUTH_TIMEOUT = 60000;

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: DEFAULT_TIMEOUT,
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
    let message = error.response?.data?.error;
    if (!message) {
      if (error.code === 'ECONNABORTED' || (error.message && error.message.includes('timeout'))) {
        message = 'Server is taking longer than expected to respond (it may be waking up from a cold start). Please wait a moment and try again.';
      } else if (error.message === 'Network Error' || error.code === 'ERR_NETWORK') {
        message = 'Unable to connect to the server. Please check your internet connection or verify the service status.';
      } else {
        message = error.message || 'An unexpected error occurred';
      }
    }

    const isTimeout = Boolean(
      error.code === 'ECONNABORTED' ||
      (typeof error.message === 'string' && error.message.toLowerCase().includes('timeout'))
    );

    const errorPayload = {
      message,
      status: error.response?.status,
      data: error.response?.data,
      isTimeout,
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
