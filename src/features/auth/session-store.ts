import { create } from 'zustand';

import { ApiError, refreshSession, setAccessToken, setSessionHandlers, settleRefresh, toApiError } from '@/lib/api/client';
import type { AuthResponse, AuthUser } from '@/lib/api/types';
import { queryClient } from '@/lib/query-client';
import { authApi } from './api';

type SessionStatus = 'loading' | 'unreachable' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  user: AuthUser | null;
  restore: () => Promise<void>;
  signIn: (userName: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const isStudent = (user: AuthUser) => user.roles.includes('STUDENT');

function apply(session: AuthResponse | null) {
  // Tài khoản không phải học viên không được vào app; backend vẫn là nơi kiểm tra quyền
  const user = session && isStudent(session.user) ? session.user : null;
  setAccessToken(user ? (session?.accessToken ?? null) : null);
  if (!user) {
    queryClient.clear();
  }
  useSession.setState({ user, status: user ? 'signedIn' : 'signedOut' });
}

export const useSession = create<SessionState>()((set) => ({
  status: 'loading',
  user: null,

  /** Khi mở app: dựng lại phiên từ cookie refresh token. */
  restore: async () => {
    set({ status: 'loading' });
    try {
      await refreshSession();
    } catch {
      set({ status: 'unreachable' });
    }
  },

  signIn: async (userName, password) => {
    const session = await authApi.login(userName, password);
    queryClient.clear();
    if (!isStudent(session.user)) {
      await authApi.logout().catch(() => undefined);
      apply(null);
      throw new ApiError(403, 'NOT_A_STUDENT', 'NOT_A_STUDENT');
    }
    apply(session);
  },

  signOut: async () => {
    await settleRefresh();
    try {
      await authApi.logout();
    } catch (error) {
      // Server chưa thu hồi được thì cookie còn hiệu lực: không được báo là đã đăng xuất
      if (toApiError(error).status !== 401) {
        throw error;
      }
    }
    apply(null);
  },

  changePassword: async (currentPassword, newPassword) => {
    apply(await authApi.changePassword(currentPassword, newPassword));
  },
}));

setSessionHandlers({
  sessionChanged: apply,
  passwordChangeRequired: () => {
    const { user } = useSession.getState();
    if (user) {
      useSession.setState({ user: { ...user, mustChangePassword: true } });
    }
  },
});
