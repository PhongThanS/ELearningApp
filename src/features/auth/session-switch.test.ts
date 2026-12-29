// Ca bổ sung của TESTER cho N-02: chính sách thử lại của TanStack Query đi cùng refresh, và đổi tài khoản lúc đang chờ.
import { deferredReply, fail, fakeServer, type FakeReply, ok } from '@/test/fake-server';

import { refreshSession, request } from '@/lib/api/client';
import { queryClient } from '@/lib/query-client';
import { useSession } from './session-store';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const session = (id: string) => ({
  accessToken: `token-${id}`,
  expiresAt: '',
  user: { id, userName: id, email: '', fullName: id, roles: ['STUDENT'], permissions: [], mustChangePassword: false },
});

let replies: Record<string, FakeReply | Promise<FakeReply>>;

beforeEach(() => {
  replies = { '/auth/logout': { status: 204 } };
  fakeServer.use((config) => replies[config.url ?? ''] ?? ok(null));
});

afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
});

it('refresh bị 429: cả truy vấn dữ liệu cũng không thử lại, vẫn còn đăng nhập', async () => {
  replies['/auth/login'] = ok(session('a'));
  await useSession.getState().signIn('a', 'x');
  replies['/student/history'] = fail(401, 'TOKEN_INVALID');
  replies['/auth/refresh'] = fail(429, 'RATE_LIMITED');

  jest.useFakeTimers();
  const result = queryClient
    .fetchQuery({ queryKey: ['history'], queryFn: () => request({ url: '/student/history' }) })
    .catch((error: unknown) => error);
  await jest.advanceTimersByTimeAsync(60_000);

  expect(await result).toMatchObject({ status: 429 });
  expect(fakeServer.count('/auth/refresh')).toBe(1);
  expect(fakeServer.count('/student/history')).toBe(1);
  expect(useSession.getState().status).toBe('signedIn');
});

it('đăng nhập tài khoản khác lúc refresh của tài khoản cũ chưa về: kết quả cũ không ghi đè', async () => {
  replies['/auth/login'] = ok(session('a'));
  await useSession.getState().signIn('a', 'x');
  const pending = deferredReply();
  replies['/auth/refresh'] = pending.promise;
  const refreshing = refreshSession().catch((error: unknown) => error);

  replies['/auth/login'] = ok(session('b'));
  const signingIn = useSession.getState().signIn('b', 'x');
  pending.resolve(ok(session('a')));
  await signingIn;

  expect(await refreshing).toMatchObject({ code: 'SESSION_CHANGED' });
  expect(useSession.getState().user?.id).toBe('b');
  await request({ url: '/probe' });
  expect(fakeServer.last('/probe')?.headers.get('Authorization')).toBe('Bearer token-b');
});
