import axios from 'axios';
import { createApiClient, setAuthToken } from './apiClient';
import { createDemoAdapter } from './demoAdapter';
import type { ApiResponse, ErrorCode } from '../types/api';

// An explicit URL toggle is development-only; never fall back after a real request fails.
export const demoMode =
  import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === '1';
export const platformClient = createApiClient(demoMode ? { adapter: createDemoAdapter() } : {});
export class PlatformError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}
platformClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error) && error.response?.data?.error) {
      const body = error.response.data.error;
      if (body.code === 'UNAUTHORIZED' || body.code === 'ORGANIZATION_SUSPENDED') {
        setAuthToken(null);
        window.dispatchEvent(new CustomEvent('amanvote:logout', { detail: body.code }));
      }
      return Promise.reject(new PlatformError(body.code, body.message, body.details));
    }
    return Promise.reject(error);
  },
);
export function message(error: unknown): string {
  if (error instanceof PlatformError) return error.message;
  return 'تعذر الاتصال بالخدمة. تحقق من اتصالك ثم أعد المحاولة.';
}
export async function request<T>(
  method: 'get' | 'post' | 'patch' | 'delete',
  url: string,
  data?: unknown,
): Promise<T> {
  const response = await platformClient.request<ApiResponse<T>>({ method, url, data });
  if (!response.data.success)
    throw new PlatformError(
      response.data.error.code,
      response.data.error.message,
      response.data.error.details,
    );
  return response.data.data;
}
