import { request } from '@/lib/api/client';
import type { AuthResponse } from '@/lib/api/types';

export const authApi = {
  login: (userName: string, password: string) =>
    request<AuthResponse>({ method: 'POST', url: '/auth/login', data: { userName, password } }),
  logout: () => request<void>({ method: 'POST', url: '/auth/logout' }),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<AuthResponse>({ method: 'POST', url: '/auth/change-password', data: { currentPassword, newPassword } }),
};
