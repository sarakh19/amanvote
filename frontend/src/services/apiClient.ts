import axios, { type AxiosAdapter, type AxiosInstance } from 'axios';

const DEFAULT_API_URL = 'http://localhost:5000/api';

/** Memory-only token storage for the MVP (never localStorage/sessionStorage). */
let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export interface ApiClientOptions {
  baseURL?: string;
  /**
   * Explicit mock adapter for development. Must be passed deliberately; production builds use the
   * real API. The frontend owner wires the development toggle.
   */
  adapter?: AxiosAdapter;
}

export function createApiClient(options: ApiClientOptions = {}): AxiosInstance {
  if (options.adapter && import.meta.env.PROD) {
    throw new Error('Mock API adapter is not allowed in production builds.');
  }
  const instance = axios.create({
    baseURL: options.baseURL ?? import.meta.env.VITE_API_URL ?? DEFAULT_API_URL,
    timeout: 15_000,
    headers: { 'Content-Type': 'application/json' },
    ...(options.adapter ? { adapter: options.adapter } : {}),
  });
  instance.interceptors.request.use((config) => {
    if (authToken) config.headers.set('Authorization', `Bearer ${authToken}`);
    return config;
  });
  return instance;
}

export const apiClient = createApiClient();
