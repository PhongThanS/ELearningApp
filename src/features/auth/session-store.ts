import { create } from 'zustand';

import { ApiError, refreshSession, setSessionHandlers, settleRefresh, startSession, toApiError } from '@/lib/api/client';
import type { AuthResponse, AuthUser } from '@/lib/api/types';
import { queryClient } from '@/lib/query-client';
import { authApi } from './api';

type SessionStatus = 'loading' | 'unreachable' | 'signedOut' | 'signedIn';

interface SessionState {
  status: SessionStatus;
  user: AuthUser | null;
  /** Đang dùng app thì server từ chối phiên: màn đăng nhập nói rõ là phiên đã hết hạn. */
  expired: boolean;
  /** Câu báo ở màn mở app khi status = unreachable. */
  unreachableCode: 'NETWORK_ERROR' | 'RATE_LIMITED';
  restore: () => Promise<void>;
  signIn: (userName: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

const isStudent = (user: AuthUser) => user.roles.includes('STUDENT');

function apply(session: AuthResponse | null) {
  // Tài khoản không phải học viên không được vào app; backend vẫn là nơi kiểm tra quyền
  const user = session && isStudent(session.user) ? session.user : null;
  // Dữ liệu trong bộ nhớ đệm chỉ thuộc về một tài khoản
  if (!user || user.id !== useSession.getState().user?.id) {
    queryClient.clear();
  }
  useSession.setState({ user, status: user ? 'signedIn' : 'signedOut', expired: false });
}

/** Phiên mới do người dùng tạo hoặc kết thúc: đổi token rồi mới đổi giao diện. */
function begin(session: AuthResponse | null) {
  startSession(session?.accessToken ?? null);
  apply(session);
}

export const useSession = create<SessionState>()((set) => ({
  status: 'loading',
  user: null,
  expired: false,
  unreachableCode: 'NETWORK_ERROR',

  /** Khi mở app: dựng lại phiên từ cookie refresh token. */
  restore: async () => {
    set({ status: 'loading' });
    try {
      await refreshSession();
    } catch (error) {
      const unreachableCode = toApiError(error).status === 429 ? 'RATE_LIMITED' : 'NETWORK_ERROR';
      set((state) => (state.status === 'loading' ? { status: 'unreachable', unreachableCode } : state));
    }
  },

  signIn: async (userName, password) => {
    await settleRefresh();
    const session = await authApi.login(userName, password);
    if (!isStudent(session.user)) {
      await authApi.logout().catch(() => undefined);
      begin(null);
      throw new ApiError(403, 'NOT_A_STUDENT', 'NOT_A_STUDENT');
    }
    begin(session);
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
    begin(null);
  },

  changePassword: async (currentPassword, newPassword) => {
    begin(await authApi.changePassword(currentPassword, newPassword));
  },
}));

setSessionHandlers({
  // Refresh trả về tài khoản không còn là học viên thì token cũng phải bỏ
  sessionChanged: (session) => {
    if (session && !isStudent(session.user)) {
      begin(null);
      return;
    }
    // Mở app mà cookie đã hết thì không tính là hết phiên: lúc đó chưa đăng nhập
    const expired = !session && useSession.getState().status === 'signedIn';
    apply(session);
    useSession.setState({ expired });
  },
  passwordChangeRequired: () => {
    const { user } = useSession.getState();
    if (user) {
      useSession.setState({ user: { ...user, mustChangePassword: true } });
    }
  },
});
