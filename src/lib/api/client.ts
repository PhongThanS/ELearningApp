import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

import { env } from '@/lib/env';
import type { ApiEnvelope, ApiErrorItem, AuthResponse } from './types';

/**
 * Một instance Axios duy nhất:
 * - access token chỉ giữ trong bộ nhớ (D-15);
 * - refresh token là cookie HttpOnly do lớp mạng của hệ điều hành giữ, JavaScript không đọc;
 * - gặp 401 thì refresh một lần, các request song song dùng chung promise.
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly errors: ApiErrorItem[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthResponse | null> | null = null;
let onSessionChanged: (session: AuthResponse | null) => void = () => {};
let onPasswordChangeRequired: () => void = () => {};

export function setSessionHandlers(handlers: {
  sessionChanged: (session: AuthResponse | null) => void;
  passwordChangeRequired: () => void;
}) {
  onSessionChanged = handlers.sessionChanged;
  onPasswordChangeRequired = handlers.passwordChangeRequired;
}

export function setAccessToken(token: string | null) {
  accessToken = token;
}

const client = axios.create({
  baseURL: env.apiBaseUrl ?? undefined,
  timeout: 15_000,
  withCredentials: true,
  // Backend bắt buộc header này cho refresh / logout (chống CSRF)
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

client.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return config;
});

type RetriableConfig = InternalAxiosRequestConfig & { _retried?: boolean };

const NO_REFRESH_URLS = ['/auth/login', '/auth/refresh', '/auth/logout'];

client.interceptors.response.use(undefined, async (error: unknown) => {
  const apiError = toApiError(error);
  const config = axios.isAxiosError(error) ? (error.config as RetriableConfig | undefined) : undefined;

  if (apiError.status === 401 && config && !config._retried && !NO_REFRESH_URLS.includes(config.url ?? '')) {
    config._retried = true;
    // Lỗi mạng khi refresh sẽ ném ra ngoài: giữ phiên, không đăng xuất
    if (await refreshSession()) {
      return client.request(config);
    }
  }
  if (apiError.code === 'PASSWORD_CHANGE_REQUIRED') {
    onPasswordChangeRequired();
  }
  throw apiError;
});

/** Trả null khi server từ chối phiên; ném lỗi khi không biết kết quả (mất mạng, lỗi server). */
export function refreshSession(): Promise<AuthResponse | null> {
  refreshPromise ??= request<AuthResponse>({ method: 'POST', url: '/auth/refresh' })
    .then((session) => {
      setAccessToken(session.accessToken);
      onSessionChanged(session);
      return session;
    })
    .catch((error: unknown) => {
      const apiError = toApiError(error);
      if (apiError.status === 401 || apiError.status === 403) {
        setAccessToken(null);
        onSessionChanged(null);
        return null;
      }
      throw apiError;
    })
    .finally(() => {
      refreshPromise = null;
    });
  return refreshPromise;
}

/** Chờ lượt refresh đang chạy (nếu có) trước khi đăng xuất, để nó không dựng lại phiên. */
export async function settleRefresh() {
  await refreshPromise?.catch(() => null);
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return new ApiError(0, 'NETWORK_ERROR', error.message);
    }
    const body = error.response.data as Partial<ApiEnvelope<unknown>> | undefined;
    const errors = Array.isArray(body?.errors) ? body.errors : [];
    return new ApiError(
      error.response.status,
      errors[0]?.code ?? 'UNKNOWN',
      errors[0]?.message ?? body?.message ?? error.message,
      errors,
    );
  }
  return new ApiError(0, 'UNKNOWN', error instanceof Error ? error.message : String(error));
}

/** Gọi API và trả về `data` của ApiResponse. */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  if (!env.apiBaseUrl) {
    throw new ApiError(0, 'API_URL_MISSING', 'EXPO_PUBLIC_API_URL');
  }
  const response = await client.request<ApiEnvelope<T>>(config);
  return response.data?.data as T;
}
