import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim() || 'http://localhost:8081/api';

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Automatically attach JWT token to every outgoing request
axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('ironbulk_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: Normalize errors & auto-logout on expired/unauthorized sessions
axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const apiData = error?.response?.data;

    if (status === 401 || status === 403) {
      localStorage.removeItem('ironbulk_token');
      localStorage.removeItem('ironbulk_user');
      window.dispatchEvent(
        new CustomEvent('ironbulk:unauthorized', { detail: { status } })
      );

      if (window.location.pathname !== '/') {
        window.location.href = '/';
      }
    }

    let userMessage = 'Unable to reach the server. Please check your connection.';
    if (error.code === 'ECONNABORTED') {
      userMessage = 'Request timed out. Please try again.';
    } else if (apiData?.validationErrors) {
      const firstEntry = Object.entries(apiData.validationErrors)[0];
      userMessage = firstEntry ? `${firstEntry[0]}: ${firstEntry[1]}` : 'Validation error.';
    } else if (typeof apiData?.message === 'string' && apiData.message.trim()) {
      userMessage = apiData.message;
    } else if (status === 401) {
      userMessage = 'Session expired. Please sign in again.';
    } else if (status === 403) {
      userMessage = 'You do not have permission to perform this action.';
    } else if (status >= 500) {
      userMessage = 'Server error occurred. Please try again in a moment.';
    }

    error.userMessage = userMessage;
    return Promise.reject(error);
  }
);

export default axiosClient;