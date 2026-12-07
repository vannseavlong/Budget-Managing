/**
 * HTTP Client - Axios instance with authentication and error handling
 */

import axios, { AxiosInstance, AxiosResponse } from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

// Create axios instance
const httpClient: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
httpClient.interceptors.request.use(
  (config) => {
    // Get token from localStorage
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Delay before each retry of a failed GET; its length is the retry count.
const RETRY_DELAYS_MS = [800, 2000];

function shouldRetryRead(error: {
  code?: string;
  config?: { method?: string; _retryCount?: number };
  response?: { status?: number };
}): boolean {
  const config = error.config;
  if (error.code === 'ERR_CANCELED') return false;
  if (!config || (config.method ?? 'get').toLowerCase() !== 'get') {
    return false;
  }
  if ((config._retryCount ?? 0) >= RETRY_DELAYS_MS.length) return false;
  if (process.env.NODE_ENV === 'test') return false;

  const status = error.response?.status;
  // No response: network error or timeout
  if (status === undefined) return true;
  return status === 429 || status >= 500;
}

// Response interceptor for error handling
httpClient.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Retry idempotent reads that failed for a transient reason (cold-start
    // timeout, network blip, 5xx, rate limit) before surfacing the error.
    // Keeping the request pending means pages stay on their skeleton instead
    // of flashing empty/zero values, then the skeleton again on a retry.
    if (shouldRetryRead(error)) {
      originalRequest._retryCount = (originalRequest._retryCount ?? 0) + 1;
      await new Promise((resolve) =>
        setTimeout(resolve, RETRY_DELAYS_MS[originalRequest._retryCount - 1])
      );
      return httpClient(originalRequest);
    }

    // If token expired, try to refresh
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = localStorage.getItem('refresh_token');
        if (refreshToken) {
          const response = await axios.post(
            `${API_BASE_URL}/api/v1/auth/refresh`,
            {
              refreshToken,
            }
          );

          const { token } = response.data;
          localStorage.setItem('auth_token', token);

          // Retry original request with new token
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return httpClient(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed, redirect to login
        localStorage.removeItem('auth_token');
        localStorage.removeItem('refresh_token');
        localStorage.removeItem('user');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default httpClient;
