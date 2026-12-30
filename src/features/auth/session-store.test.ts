import { deferredReply, fail, fakeServer, type FakeReply, ok } from '@/test/fake-server';

import { refreshSession, request } from '@/lib/api/client';
import { queryClient } from '@/lib/query-client';
import { useSession } from './session-store';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const session = (id: string, roles = ['STUDENT']) => ({
  accessToken: `token-${id}`,
  expiresAt: '',
  user: { id, userName: id, email: '', fullName: id, roles, permissions: [], mustChangePassword: false },
});

let replies: Record<string, FakeReply | Promise<FakeReply>>;

const signInAs = async (id: string) => {
  replies['/auth/login'] = ok(session(id));
  await useSession.getState().signIn(id, 'x');
};

beforeEach(() => {
  replies = { '/auth/logout': { status: 204 } };
  fakeServer.use((config) => replies[config.url ?? ''] ?? ok(null));
});

afterEach(() => queryClient.clear());

const state = () => useSession.getState();

it('tài khoản không phải học sinh bị từ chối và bị thu hồi phiên', async () => {
  replies['/auth/login'] = ok(session('gv', ['TEACHER']));
  await expect(state().signIn('gv', 'x')).rejects.toMatchObject({ code: 'NOT_A_STUDENT' });
  expect(state()).toMatchObject({ status: 'signedOut', user: null });
  expect(fakeServer.count('/auth/logout')).toBe(1);
});

it('đăng xuất rồi vào tài khoản khác: dữ liệu cũ đã bị xóa', async () => {
  await signInAs('a');
  queryClient.setQueryData(['/student/exams', 'assigned'], 'đề của a');
  await state().signOut();
  expect(state().status).toBe('signedOut');
  await signInAs('b');
  expect(queryClient.getQueryData(['/student/exams', 'assigned'])).toBeUndefined();
  expect(state().user?.id).toBe('b');
});

it('đăng xuất lúc đang refresh: refresh về sau không dựng lại phiên', async () => {
  await signInAs('a');
  const pending = deferredReply();
  replies['/auth/refresh'] = pending.promise;
  const refreshing = refreshSession().catch((error: unknown) => error);
  const signingOut = state().signOut();
  pending.resolve(ok(session('a')));
  await signingOut;
  expect(await refreshing).toMatchObject({ code: 'SESSION_CHANGED' });
  expect(state()).toMatchObject({ status: 'signedOut', user: null });
  await request({ url: '/probe' });
  expect(fakeServer.last('/probe')?.headers.get('Authorization')).toBeUndefined();
});

it('đăng xuất khi mất mạng: báo lỗi và vẫn còn đăng nhập', async () => {
  await signInAs('a');
  replies['/auth/logout'] = 'network';
  await expect(state().signOut()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  expect(state().status).toBe('signedIn');
});

it('làm mới phiên giữ dữ liệu đang có; đổi mật khẩu bắt buộc thì cập nhật người dùng', async () => {
  await signInAs('a');
  queryClient.setQueryData(['x'], 1);
  replies['/auth/refresh'] = ok(session('a'));
  await refreshSession();
  expect(queryClient.getQueryData(['x'])).toBe(1);

  replies['/student/exams'] = fail(403, 'PASSWORD_CHANGE_REQUIRED');
  await expect(request({ url: '/student/exams' })).rejects.toMatchObject({ status: 403 });
  expect(state().user?.mustChangePassword).toBe(true);

  replies['/auth/change-password'] = ok(session('a'));
  await state().changePassword('x', 'y');
  expect(state().user?.mustChangePassword).toBe(false);
});

it('chỉ báo hết phiên khi đang dùng app bị server từ chối, không báo khi tự đăng xuất', async () => {
  replies['/auth/refresh'] = fail(401, 'TOKEN_INVALID');
  await state().restore();
  expect(state().expired).toBe(false);

  await signInAs('a');
  await refreshSession();
  expect(state()).toMatchObject({ status: 'signedOut', expired: true });

  await signInAs('a');
  expect(state().expired).toBe(false);
  await state().signOut();
  expect(state().expired).toBe(false);
});

describe('mở app', () => {
  it('còn cookie thì vào thẳng, server từ chối thì về đăng nhập', async () => {
    replies['/auth/refresh'] = ok(session('a'));
    await state().restore();
    expect(state().status).toBe('signedIn');
    replies['/auth/refresh'] = fail(401, 'TOKEN_INVALID');
    await state().restore();
    expect(state().status).toBe('signedOut');
  });

  it('mất mạng thì báo không kết nối được, không coi là đã đăng xuất', async () => {
    jest.useFakeTimers();
    replies['/auth/refresh'] = 'network';
    const restoring = state().restore();
    await jest.advanceTimersByTimeAsync(10_000);
    await restoring;
    jest.useRealTimers();
    expect(state().status).toBe('unreachable');
  });
});

it('mở app bị giới hạn tần suất thì báo đúng lý do, lỗi khác vẫn báo mất kết nối', async () => {
  useSession.setState({ status: 'loading' });
  replies['/auth/refresh'] = fail(429, 'RATE_LIMITED');
  await state().restore();
  expect(state()).toMatchObject({ status: 'unreachable', unreachableCode: 'RATE_LIMITED' });
  expect(fakeServer.count('/auth/refresh')).toBe(1);

  replies['/auth/refresh'] = 'network';
  jest.useFakeTimers();
  const restoring = state().restore();
  await jest.advanceTimersByTimeAsync(10_000);
  await restoring;
  jest.useRealTimers();
  expect(state()).toMatchObject({ status: 'unreachable', unreachableCode: 'NETWORK_ERROR' });
});

