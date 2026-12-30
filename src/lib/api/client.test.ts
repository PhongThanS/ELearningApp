import { fakeAppState } from '@/test/app-state';
import { deferredReply, fail, fakeServer, type FakeReply, ok } from '@/test/fake-server';

import { ApiError, isNetworkError, refreshSession, request, setSessionHandlers, settleRefresh, startSession } from './client';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const REFRESH = '/auth/refresh';
const session = (accessToken: string) => ({ accessToken, expiresAt: '', user: { id: 'u1' } });

const sessionChanged = jest.fn();
let refreshReply: () => FakeReply | Promise<FakeReply>;

beforeEach(() => {
  jest.useFakeTimers();
  sessionChanged.mockReset();
  setSessionHandlers({ sessionChanged, passwordChangeRequired: jest.fn() });
  startSession('old');
  fakeServer.use((config) => {
    if (config.url === REFRESH) return refreshReply();
    return config.headers.get('Authorization') === 'Bearer new' ? ok('data') : fail(401, 'TOKEN_INVALID');
  });
});

afterEach(() => jest.useRealTimers());

const caught = (promise: Promise<unknown>) => promise.catch((error: unknown) => error);

const call = async () => {
  const result = caught(request<string>({ url: '/student/exams' }));
  await jest.advanceTimersByTimeAsync(60_000);
  return result;
};

const currentToken = async () => {
  fakeServer.use(() => ok(null));
  await request({ url: '/probe' });
  return fakeServer.last('/probe')?.headers.get('Authorization');
};

describe('làm mới phiên khi access token hết hạn', () => {
  it.each<{ name: string; reply: FakeReply; status: number; tries: number }>([
    { name: 'mất mạng', reply: 'network', status: 0, tries: 3 },
    { name: '5xx', reply: { status: 502, data: '<html>' }, status: 502, tries: 3 },
    { name: '200 nhưng không phải response của API', reply: { status: 200, data: '<html>' }, status: 0, tries: 3 },
    // Token cũ chỉ dùng lại được trong 30 giây: không bắt đầu lần thử mới sau 15 giây
    { name: 'server không trả lời', reply: 'hang', status: 0, tries: 2 },
    { name: '429', reply: fail(429, 'RATE_LIMITED'), status: 429, tries: 1 },
  ])('$name: thử $tries lần, vẫn giữ phiên, gọi lại sau đó thì được', async ({ reply, status, tries }) => {
    refreshReply = () => reply;
    const error = await call();
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(status);
    expect(fakeServer.count(REFRESH)).toBe(tries);
    expect(sessionChanged).not.toHaveBeenCalled();

    refreshReply = () => ok(session('new'));
    expect(await call()).toBe('data');
  });

  it('thử lại sau 1 giây rồi 2 giây; lỗi thoáng qua thì người dùng không thấy lỗi', async () => {
    refreshReply = () => (fakeServer.count(REFRESH) < 3 ? 'network' : ok(session('new')));
    const result = request<string>({ url: '/student/exams' });
    await jest.advanceTimersByTimeAsync(999);
    expect(fakeServer.count(REFRESH)).toBe(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(fakeServer.count(REFRESH)).toBe(2);
    await jest.advanceTimersByTimeAsync(1999);
    expect(fakeServer.count(REFRESH)).toBe(2);
    await jest.advanceTimersByTimeAsync(1);
    expect(await result).toBe('data');
    expect(sessionChanged).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403])('server trả %s cho lệnh refresh: hết phiên, không thử lại', async (status) => {
    refreshReply = () => fail(status, 'TOKEN_INVALID');
    expect(((await call()) as ApiError).status).toBe(401);
    expect(fakeServer.count(REFRESH)).toBe(1);
    expect(sessionChanged.mock.calls).toEqual([[null]]);
    expect(await currentToken()).toBeUndefined();
  });

  it('các request song song dùng chung một lần refresh', async () => {
    refreshReply = () => ok(session('new'));
    expect(await Promise.all([call(), call(), call()])).toEqual(['data', 'data', 'data']);
    expect(fakeServer.count(REFRESH)).toBe(1);
  });
});

describe('phiên đổi trong lúc chờ refresh', () => {
  it.each<{ name: string; reply: FakeReply }>([
    { name: 'thành công', reply: ok(session('stale')) },
    { name: 'bị từ chối', reply: fail(401, 'TOKEN_INVALID') },
    { name: 'lỗi mạng', reply: 'network' },
  ])('đăng nhập phiên khác: kết quả cũ ($name) bị bỏ', async ({ reply }) => {
    const pending = deferredReply();
    refreshReply = () => pending.promise;
    const refreshing = caught(refreshSession());
    await jest.advanceTimersByTimeAsync(500);
    startSession('other');
    pending.resolve(reply);
    await jest.advanceTimersByTimeAsync(60_000);

    expect((await refreshing) as ApiError).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(fakeServer.count(REFRESH)).toBe(1);
    expect(sessionChanged).not.toHaveBeenCalled();
    expect(await currentToken()).toBe('Bearer other');
  });

  it('đăng nhập trong lúc đang đợi thử lại: không gửi thêm lần refresh nào', async () => {
    refreshReply = () => 'network';
    const refreshing = caught(refreshSession());
    await jest.advanceTimersByTimeAsync(500);
    startSession('other');
    await jest.advanceTimersByTimeAsync(60_000);
    expect(await refreshing).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(fakeServer.count(REFRESH)).toBe(1);
  });

  it('settleRefresh chờ lần refresh đang gửi dừng hẳn và bỏ kết quả của nó', async () => {
    const pending = deferredReply();
    refreshReply = () => pending.promise;
    const refreshing = caught(refreshSession());
    let settled = false;
    const settling = settleRefresh().then(() => {
      settled = true;
    });
    await jest.advanceTimersByTimeAsync(1000);
    expect(settled).toBe(false);
    pending.resolve(ok(session('stale')));
    await settling;
    expect(await refreshing).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(sessionChanged).not.toHaveBeenCalled();
  });

  it('401 của request thuộc phiên cũ về sau khi đã đăng nhập phiên khác: không refresh, không đụng phiên mới', async () => {
    const pending = deferredReply();
    fakeServer.use(() => pending.promise);
    const result = caught(request({ url: '/student/history' }));
    await jest.advanceTimersByTimeAsync(0);
    startSession('other');
    pending.resolve(fail(401, 'TOKEN_INVALID'));
    expect(await result).toMatchObject({ status: 401 });
    expect(fakeServer.count(REFRESH)).toBe(0);
    expect(await currentToken()).toBe('Bearer other');
  });
});

it('401 của request gửi đi không kèm token: không refresh, vì server từ chối refresh thì xóa cookie vừa tạo (K3)', async () => {
  startSession(null);
  refreshReply = () => ok(session('new'));
  expect(await call()).toMatchObject({ status: 401 });
  expect(fakeServer.count(REFRESH)).toBe(0);
});

describe('gặp 401 khi app ở nền', () => {
  it('đợi quay lại app mới refresh, rồi gửi lại request', async () => {
    const app = fakeAppState();
    app.set('background');
    refreshReply = () => ok(session('new'));
    const result = request<string>({ url: '/student/exams' });
    await jest.advanceTimersByTimeAsync(60_000);
    expect(fakeServer.count(REFRESH)).toBe(0);
    app.set('active');
    expect(await result).toBe('data');
    expect(fakeServer.count(REFRESH)).toBe(1);
    expect(app.listenerCount()).toBe(0);
  });

  it('phiên đã đổi trong lúc đợi thì không refresh', async () => {
    const app = fakeAppState();
    app.set('background');
    const result = caught(request({ url: '/student/exams' }));
    await jest.advanceTimersByTimeAsync(1000);
    startSession('other');
    app.set('active');
    expect(await result).toMatchObject({ status: 401 });
    expect(fakeServer.count(REFRESH)).toBe(0);
  });
});

it('dải báo dữ liệu cũ chỉ nói mất kết nối khi không có phản hồi của server', () => {
  expect(isNetworkError(new ApiError(0, 'NETWORK_ERROR', 'Network Error'))).toBe(true);
  for (const status of [403, 429, 500, 503]) {
    expect(isNetworkError(new ApiError(status, 'UNKNOWN', 'lỗi'))).toBe(false);
  }
});
