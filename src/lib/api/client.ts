import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';
import { AppState } from 'react-native';

import { env } from '@/lib/env';
import type { ApiEnvelope, ApiErrorItem, AuthResponse } from './types';

/**
 * Một instance Axios duy nhất:
 * - access token chỉ giữ trong bộ nhớ (D-15);
 * - refresh token là cookie HttpOnly do lớp mạng của hệ điều hành giữ, JavaScript không đọc;
 * - gặp 401 thì refresh rồi gửi lại một lần, các request song song dùng chung promise; app ở nền thì đợi quay lại;
 * - chỉ khi server trả 401 / 403 cho lệnh refresh mới hết phiên; mất mạng, 5xx, 429 thì giữ phiên.
 */

const REFRESH_TIMEOUT_MS = 10_000;

/**
 * Lỗi tạm thời khi refresh thì thử lại. Lần refresh mất phản hồi có thể đã xoay vòng token ở server, nên phải gửi lại
 * trong 30 giây (D-24); vì vậy quá 15 giây thì không bắt đầu lần thử mới. Cùng quy tắc với apiClient.ts của bản web.
 */
const REFRESH_RETRY_DELAYS_MS = [1000, 2000];
const REFRESH_RETRY_WINDOW_MS = 15_000;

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
/** Tăng mỗi khi đăng nhập / đăng xuất: kết quả của phiên cũ về muộn không được đụng tới phiên hiện tại. */
let sessionId = 0;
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

/** Đặt token của một phiên mới (đăng nhập, đổi mật khẩu), hoặc null khi hết phiên. Refresh không đi qua đây. */
export function startSession(token: string | null) {
  accessToken = token;
  sessionId++;
  refreshPromise = null;
}

const client = axios.create({
  baseURL: env.apiBaseUrl ?? undefined,
  timeout: 15_000,
  withCredentials: true,
  // Backend bắt buộc header này cho refresh / logout (chống CSRF)
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
});

type SessionConfig = InternalAxiosRequestConfig & { _retried?: boolean; _sessionId?: number };

client.interceptors.request.use((config: SessionConfig) => {
  config._sessionId ??= sessionId;
  if (accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  return config;
});

const NO_REFRESH_URLS = ['/auth/login', '/auth/refresh', '/auth/logout'];

client.interceptors.response.use(undefined, async (error: unknown) => {
  const apiError = toApiError(error);
  const config = axios.isAxiosError(error) ? (error.config as SessionConfig | undefined) : undefined;

  // Lỗi của phiên cũ về sau khi đã đăng nhập / đăng xuất: chỉ báo cho nơi gọi, không refresh, không đổi phiên hiện tại
  if (config && config._sessionId !== sessionId) {
    throw apiError;
  }
  // Gửi đi khi không có token (đang chờ đăng nhập lại) thì refresh cũng vô ích, mà refresh bị từ chối còn xóa cookie:
  // về sau lệnh đăng nhập lại là mất phiên vừa tạo
  const canRefresh = config?.headers.has('Authorization') && !config._retried && !NO_REFRESH_URLS.includes(config.url ?? '');
  if (apiError.status === 401 && config && canRefresh) {
    config._retried = true;
    await foreground();
    if (config._sessionId !== sessionId) {
      throw apiError;
    }
    // Lỗi tạm thời khi refresh sẽ ném ra ngoài: giữ phiên, không đăng xuất
    if (await refreshSession()) {
      return client.request(config);
    }
  }
  if (apiError.code === 'PASSWORD_CHANGE_REQUIRED') {
    onPasswordChangeRequired();
  }
  throw apiError;
});

/**
 * Đợi app quay lại màn hình. Hệ điều hành có thể dừng app giữa lúc refresh: token đã xoay vòng ở server mà app không
 * nhận được, quá 30 giây là mất phiên (D-24).
 */
function foreground(): Promise<void> {
  if (AppState.currentState !== 'background') {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        subscription.remove();
        resolve();
      }
    });
  });
}

/** Trả null khi server từ chối phiên; ném lỗi khi không biết kết quả (mất mạng, lỗi server) hoặc phiên đã đổi. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshPromise) {
    const current = refreshWithRetry().finally(() => {
      if (refreshPromise === current) {
        refreshPromise = null;
      }
    });
    refreshPromise = current;
  }
  return refreshPromise;
}

async function sendRefresh(): Promise<AuthResponse | ApiError> {
  try {
    const session = await request<AuthResponse | undefined>({
      method: 'POST',
      url: '/auth/refresh',
      timeout: REFRESH_TIMEOUT_MS,
    });
    // 200 nhưng không phải response của API (ví dụ trang đăng nhập wifi)
    return session?.accessToken ? session : new ApiError(0, 'NETWORK_ERROR', 'NETWORK_ERROR');
  } catch (error) {
    return toApiError(error);
  }
}

async function refreshWithRetry(): Promise<AuthResponse | null> {
  const startedSessionId = sessionId;
  const startedAt = Date.now();
  for (let attempt = 0; ; attempt++) {
    const result = await sendRefresh();
    assertSameSession(startedSessionId);
    if (!(result instanceof ApiError)) {
      accessToken = result.accessToken;
      onSessionChanged(result);
      return result;
    }
    if (result.status === 401 || result.status === 403) {
      startSession(null);
      onSessionChanged(null);
      return null;
    }
    const delay = REFRESH_RETRY_DELAYS_MS[attempt];
    // 429: giới hạn tính theo phút, thử lại ngay chỉ tốn thêm lượt
    if (delay === undefined || result.status === 429 || Date.now() - startedAt + delay > REFRESH_RETRY_WINDOW_MS) {
      throw result;
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    assertSameSession(startedSessionId);
  }
}

function assertSameSession(startedSessionId: number) {
  if (startedSessionId !== sessionId) {
    throw new ApiError(0, 'SESSION_CHANGED', 'SESSION_CHANGED');
  }
}

/**
 * Gọi trước khi đăng nhập / đăng xuất / đổi mật khẩu: bỏ kết quả của lượt refresh đang chạy và không cho nó thử lại,
 * rồi chờ nó dừng, để cookie nó nhận về không ghi đè cookie của thao tác sau.
 */
export async function settleRefresh() {
  sessionId++;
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

/** Không nhận được phản hồi của server (mất mạng, hết thời gian chờ), khác với server trả lỗi. */
export function isNetworkError(error: unknown): boolean {
  return toApiError(error).status === 0;
}

/** Gọi API và trả về `data` của ApiResponse. */
export async function request<T>(config: AxiosRequestConfig): Promise<T> {
  if (!env.apiBaseUrl) {
    throw new ApiError(0, 'API_URL_MISSING', 'EXPO_PUBLIC_API_URL');
  }
  const response = await client.request<ApiEnvelope<T>>(config);
  return response.data?.data as T;
}
