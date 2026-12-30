import { create } from 'zustand';

import { ApiError, refreshSession, setSessionHandlers, settleRefresh, startSession, toApiError } from '@/lib/api/client';
import type { AuthResponse, AuthUser } from '@/lib/api/types';
import { queryClient } from '@/lib/query-client';
import { authApi } from './api';

/** reauth: hết phiên khi đang làm bài. Giữ `user`, dữ liệu và màn hình để đăng nhập lại rồi làm tiếp. */
type SessionStatus = 'loading' | 'unreachable' | 'signedOut' | 'signedIn' | 'reauth';

interface SessionState {
  status: SessionStatus;
  user: AuthUser | null;
  /** Đang dùng app thì server từ chối phiên: màn đăng nhập nói rõ là phiên đã hết hạn. */
  expired: boolean;
  /** Câu báo ở màn mở app khi status = unreachable. */
  unreachableCode: 'NETWORK_ERROR' | 'RATE_LIMITED';
  /** Đang mở một bài làm: hết phiên hay phải đổi mật khẩu thì không gỡ màn. Chỉ `attempt-session.ts` đặt. */
  attemptOpen: boolean;
  restore: () => Promise<void>;
  signIn: (userName: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  /** Bỏ bài thay vì đăng nhập lại: từ `reauth` về màn đăng nhập. */
  abandon: () => void;
}

/** Còn trong app (kể cả đang chờ đăng nhập lại), không phải ở màn đăng nhập. */
export const isInApp = ({ status }: Pick<SessionState, 'status'>) => status === 'signedIn' || status === 'reauth';

/** Được mở các màn chính. Phải đổi mật khẩu thì không, trừ khi đang làm bài: màn làm bài tự che đề và yêu cầu đổi. */
export const canUseMainScreens = (state: Pick<SessionState, 'status' | 'user' | 'attemptOpen'>) =>
  isInApp(state) && (!state.user?.mustChangePassword || state.attemptOpen);

const isStudent = (user: AuthUser) => user.roles.includes('STUDENT');

function apply(session: AuthResponse | null) {
  // Tài khoản không phải học viên không được vào app; backend vẫn là nơi kiểm tra quyền
  const user = session && isStudent(session.user) ? session.user : null;
  // Dữ liệu trong bộ nhớ đệm và bài đang làm chỉ thuộc về một tài khoản
  const sameUser = user !== null && user.id === useSession.getState().user?.id;
  if (!sameUser) {
    queryClient.clear();
  }
  useSession.setState((state) => ({
    user,
    status: user ? 'signedIn' : 'signedOut',
    expired: false,
    attemptOpen: sameUser && state.attemptOpen,
  }));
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
  attemptOpen: false,

  /** Khi mở app: dựng lại phiên từ cookie refresh token. */
  restore: async () => {
    // Android dựng lại giao diện giữa lúc làm bài: phiên còn trong bộ nhớ, làm mới lại thì màn làm bài bị gỡ (BUG-01)
    if (useSession.getState().attemptOpen) {
      return;
    }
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
    await settleRefresh();
    begin(await authApi.changePassword(currentPassword, newPassword));
  },

  abandon: () => {
    if (useSession.getState().status === 'reauth') {
      begin(null);
      set({ expired: true });
    }
  },
}));

setSessionHandlers({
  // Refresh trả về tài khoản không còn là học viên thì token cũng phải bỏ
  sessionChanged: (session) => {
    if (session && !isStudent(session.user)) {
      begin(null);
      return;
    }
    if (!session && useSession.getState().attemptOpen) {
      useSession.setState({ status: 'reauth' });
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
