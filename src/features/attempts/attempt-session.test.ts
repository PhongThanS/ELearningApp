import { fakeAppState } from '@/test/app-state';
import { AttemptServer, authUser, numberQuestion, question, START } from '@/test/attempt-server';
import { deferredReply, fail, fakeServer, ok } from '@/test/fake-server';

import { useSession } from '@/features/auth/session-store';
import { startSession } from '@/lib/api/client';
import type { Attempt, AttemptQuestion } from '@/lib/api/types';
import {
  type AttemptSession,
  attemptScreenRemoved,
  closeAttempt,
  openAttempt,
  openAttemptId,
  startPractice,
} from './attempt-session';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

let server: AttemptServer;
let session: AttemptSession;
let app: ReturnType<typeof fakeAppState>;

const auth = () => useSession.getState();
const open = (questions: AttemptQuestion[] = [question(1), question(2), question(3)], over: Partial<Attempt> = {}) => {
  server = new AttemptServer(questions);
  Object.assign(server.attempt, over);
  session = openAttempt(server.snapshot());
};
const view = () => session.getView();
const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);
/** Chỉ chạy các promise, không chạy bộ hẹn giờ: như khi app ở nền. */
const settle = async () => {
  for (let i = 0; i < 100; i++) await Promise.resolve();
};
const events = () => server.events.map((e) => e.type);
/** Sửa câu từ thiết bị khác. */
const editElsewhere = (id: string, codes: string[], clientSeq: number) =>
  Object.assign(server.answer(id), { selectedOptions: codes, clientSeq });

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  jest.spyOn(Math, 'random').mockReturnValue(0);
  app = fakeAppState();
  startSession('token-1');
  useSession.setState({ status: 'signedIn', user: authUser('u1'), attemptOpen: false, expired: false });
});

afterEach(() => {
  closeAttempt();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('mở và đóng bài', () => {
  it('bấm bắt đầu hai lần chỉ gọi server một lần (G4-01)', async () => {
    server = new AttemptServer([question(1)]);
    const [first, second] = await Promise.all([startPractice('e1'), startPractice('e1')]);
    expect(first).toBe(second);
    expect(fakeServer.count('/student/exams/e1/start')).toBe(1);
    expect(auth().attemptOpen).toBe(true);
    // Màn làm bài mở lượt vừa bắt đầu: vẫn là bài đó
    expect(openAttempt(server.snapshot())).toBe(first);
  });

  it('bắt đầu lỗi thì bấm lại được', async () => {
    server = new AttemptServer([question(1)]);
    server.onGet = () => fail(409, 'EXAM_NOT_AVAILABLE');
    await expect(startPractice('e1')).rejects.toMatchObject({ code: 'EXAM_NOT_AVAILABLE' });
    server.onGet = () => 'ok';
    await startPractice('e1');
  });

  it('đổi tài khoản trong lúc chờ bắt đầu: không mở bài của người trước', async () => {
    server = new AttemptServer([question(1)]);
    const pending = deferredReply();
    server.onGet = () => pending.promise;
    const starting = startPractice('e1').catch((error: unknown) => error);
    await settle();
    useSession.setState({ user: authUser('u2') });
    pending.resolve(ok(server.snapshot()));
    expect(await starting).toMatchObject({ code: 'SESSION_CHANGED' });
    expect(auth().attemptOpen).toBe(false);
  });

  it.each([{ kind: 'GRADED' }, { status: 'SUBMITTED' }] as const)('không mở lượt %j', (over) => {
    server = new AttemptServer([question(1)]);
    expect(() => openAttempt({ ...server.snapshot(), ...over })).toThrow('ATTEMPT_NOT_SUPPORTED');
    expect(auth().attemptOpen).toBe(false);
  });

  it('dải nhắc kiểm tra câu trống chỉ hiện khi làm tiếp lượt mà lần chạy app này chưa mở (G2)', async () => {
    const start = async (attemptId: string, resumed: boolean) => {
      server = new AttemptServer([question(1)]);
      Object.assign(server.attempt, { attemptId, resumed });
      const { reopened } = (await startPractice('e1')).getView();
      closeAttempt();
      return reopened;
    };
    expect(await start('moi', false)).toBe(false);
    expect(await start('moi', true)).toBe(false);
    expect(await start('do-dang', true)).toBe(true);
    expect(await start('do-dang', true)).toBe(false);
  });

  it('chỉ đổi câu trả lời thì danh sách câu, thông tin bài giữ nguyên tham chiếu', async () => {
    open();
    const { questions, attempt } = view();
    session.select('q1', ['A']);
    await wait(1000);
    await session.reload();
    expect(view().questions).toBe(questions);
    expect(view().attempt).toBe(attempt);
  });
});

describe('màn làm bài bị gỡ', () => {
  it('Android dựng lại giao diện lúc mất mạng: câu chưa gửi còn nguyên, có mạng lại thì tự gửi (BUG-01)', async () => {
    open();
    server.onSave = () => 'network';
    server.onRefresh = () => 'network';
    session.select('q1', ['B']);
    await wait(2000);
    expect(view().save).toBe('offlineUnsaved');

    // Gốc mới chạy trước, màn cũ bị gỡ sau cùng
    await auth().restore();
    expect(openAttemptId()).toBe('a1');
    attemptScreenRemoved('a1');

    expect(auth()).toMatchObject({ status: 'signedIn', attemptOpen: true });
    expect(fakeServer.count('/auth/refresh')).toBe(0);
    expect(openAttempt(server.snapshot())).toBe(session);
    expect(view().answers.q1.selectedOptions).toEqual(['B']);
    server.onSave = () => 'ok';
    await wait(60_000);
    expect(server.answer('q1').selectedOptions).toEqual(['B']);
    expect(view().save).toBe('saved');
  });

  it('dựng lại giao diện khi đang chờ đăng nhập lại: vẫn chờ, không mất bài (BUG-01)', async () => {
    open();
    useSession.setState({ status: 'reauth' });
    await auth().restore();
    attemptScreenRemoved('a1');
    expect(auth()).toMatchObject({ status: 'reauth', attemptOpen: true });
    expect(openAttemptId()).toBe('a1');
  });

  it('học sinh đã đồng ý rời bài thì đóng bài, không mở lại', () => {
    open();
    session.leave();
    expect(openAttemptId()).toBeNull();
    attemptScreenRemoved('a1');
    expect(auth().attemptOpen).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('bài đã nộp thì đóng bài, không mở lại', async () => {
    open([question(1)]);
    await session.submit('confirm');
    expect(view().end).not.toBeNull();
    expect(openAttemptId()).toBeNull();
    attemptScreenRemoved('a1');
    expect(auth().attemptOpen).toBe(false);
  });

  it('màn của lượt khác bị gỡ thì không đụng tới bài đang mở', () => {
    open();
    session.leave();
    attemptScreenRemoved('khac');
    expect(auth().attemptOpen).toBe(true);
  });
});

describe('rời app (G1)', () => {
  it('câu vừa chọn được gửi ngay, không cần bộ hẹn giờ', async () => {
    open();
    session.select('q1', ['A']);
    app.set('background');
    await settle();
    expect(server.answer('q1').selectedOptions).toEqual(['A']);
  });

  it('sửa trong lúc đang gửi rồi rời app: xong là gửi tiếp, không cần bộ hẹn giờ (K6)', async () => {
    open();
    const pending = deferredReply();
    server.onSave = () => (server.saves.length === 1 ? pending.promise.then(() => 'ok' as const) : 'ok');
    session.select('q1', ['A']);
    await wait(500);
    session.select('q1', ['B']);
    session.select('q2', ['C']);
    app.set('background');
    await settle();
    expect(server.saves).toHaveLength(1);
    pending.resolve(ok(null));
    await settle();
    expect(server.answer('q1').selectedOptions).toEqual(['B']);
    expect(server.answer('q2').selectedOptions).toEqual(['C']);
    expect(view().save).toBe('saved');
  });

  it('gửi lỗi khi ở nền thì không gửi dồn dập; quay lại thì gửi ngay', async () => {
    open();
    server.onSave = () => 'network';
    session.select('q1', ['A']);
    app.set('background');
    await settle();
    expect(server.saves).toHaveLength(1);
    server.onSave = () => 'ok';
    app.set('active');
    await settle();
    expect(view().save).toBe('saved');
  });

  it('ghi đúng một cặp rời / quay lại, đúng giờ; không ghi khi chỉ kéo thanh thông báo (iOS inactive)', async () => {
    open();
    app.set('inactive');
    app.set('active');
    app.set('inactive');
    app.set('background');
    await settle();
    expect(events()).toEqual(['VISIBILITY_HIDDEN']);
    app.set('background');
    jest.setSystemTime(START + 60_000);
    app.set('active');
    await settle();
    expect(server.events).toEqual([
      { type: 'VISIBILITY_HIDDEN', clientTime: '2026-12-30T03:00:00.000Z' },
      { type: 'VISIBILITY_VISIBLE', clientTime: '2026-12-30T03:01:00.000Z' },
    ]);
  });

  it('mất mạng khi rời app: sự kiện gửi sau, giữ giờ cũ', async () => {
    open();
    server.onEvents = () => 'network';
    app.set('background');
    app.set('active');
    await settle();
    server.onEvents = () => 'ok';
    await wait(15_000);
    expect(events()).toEqual(['VISIBILITY_HIDDEN', 'VISIBILITY_VISIBLE']);
  });

  it('quay lại: tải lại lượt thi, không ghi đè câu chưa gửi, lấy câu đã sửa ở nơi khác', async () => {
    open();
    server.onSave = () => 'network';
    session.select('q1', ['A']);
    app.set('background');
    await settle();
    editElsewhere('q2', ['D'], START + 10_000);
    app.set('active');
    await settle();
    expect(server.gets).toBe(1);
    expect(view().answers.q1.selectedOptions).toEqual(['A']);
    expect(view().answers.q2.selectedOptions).toEqual(['D']);
    expect(view().notice).toEqual({ kind: 'CONFLICT', orders: [2] });
    session.dismissNotice();
    expect(view().notice).toBeNull();
  });

  it('thời gian câu: gửi mỗi 15 giây, không tính lúc ở nền', async () => {
    open([question(1, { timeSpentSeconds: 10 }), question(2)]);
    await wait(5000);
    session.goto(1);
    await wait(10_000);
    expect(server.times).toEqual([
      [
        { questionId: 'q1', seconds: 15 },
        { questionId: 'q2', seconds: 10 },
      ],
    ]);
    await wait(2000);
    app.set('background');
    await settle();
    expect(server.times.at(-1)).toEqual([{ questionId: 'q2', seconds: 12 }]);
    await wait(60_000);
    app.set('active');
    await wait(15_000);
    expect(server.times.at(-1)).toEqual([{ questionId: 'q2', seconds: 27 }]);
  });

  it('bị 429: thời gian câu nghỉ 60 giây, câu trả lời vẫn được gửi lại', async () => {
    open();
    server.onSave = () => (server.saves.length === 1 ? fail(429, 'RATE_LIMITED') : 'ok');
    session.select('q1', ['A']);
    await wait(59_000);
    expect(view().save).toBe('saved');
    expect(server.times).toEqual([]);
    await wait(16_000);
    expect(server.times).toHaveLength(1);
  });
});

describe('hết phiên giữa bài (G5, G6)', () => {
  const reauth = async () => {
    open();
    server.onSave = () => fail(401, 'TOKEN_INVALID');
    session.goto(1);
    session.select('q2', ['A']);
    await wait(500);
    expect(auth().status).toBe('reauth');
  };

  it('còn câu chờ thì giữ bài, ngừng gửi; đăng nhập lại thì tự gửi, không cần sửa câu (K2)', async () => {
    await reauth();
    await wait(60_000);
    expect(server.saves).toHaveLength(1);
    expect(fakeServer.count('/auth/refresh')).toBe(1);
    server.onSave = () => 'ok';
    await auth().signIn('u1', 'x');
    await settle();
    expect(auth().status).toBe('signedIn');
    expect(server.answer('q2').selectedOptions).toEqual(['A']);
    expect(view()).toMatchObject({ currentIndex: 1, save: 'saved' });
  });

  it('phiên được làm mới bình thường thì học sinh không thấy gì', async () => {
    open();
    server.onRefresh = () => ok({ accessToken: 'token-2', expiresAt: '', user: authUser('u1') });
    server.onSave = () => (server.saves.length === 1 ? fail(401, 'TOKEN_INVALID') : 'ok');
    session.select('q1', ['A']);
    await wait(500);
    expect(auth().status).toBe('signedIn');
    expect(view().save).toBe('saved');
  });

  it('người khác đăng nhập: bài cũ bị bỏ, không gửi gì thêm', async () => {
    await reauth();
    server.onSave = () => 'ok';
    server.onLogin = () => ok({ accessToken: 'token-b', expiresAt: '', user: authUser('u2') });
    await auth().signIn('u2', 'x');
    await wait(60_000);
    expect(auth()).toMatchObject({ status: 'signedIn', user: { id: 'u2' }, attemptOpen: false });
    expect(server.saves).toHaveLength(1);
    expect(openAttempt(server.snapshot())).not.toBe(session);
  });

  it('phản hồi của phiên cũ về sau khi người khác đăng nhập thì bị bỏ', async () => {
    open();
    const pending = deferredReply();
    server.onSave = () => pending.promise;
    session.select('q1', ['A']);
    await wait(500);
    const before = view();
    server.onLogin = () => ok({ accessToken: 'token-b', expiresAt: '', user: authUser('u2') });
    await auth().signIn('u2', 'x');
    pending.resolve(fail(401, 'TOKEN_INVALID'));
    await wait(60_000);
    expect(auth()).toMatchObject({ status: 'signedIn', user: { id: 'u2' } });
    expect(fakeServer.count('/auth/refresh')).toBe(0);
    expect(session.getView()).toBe(before);
  });

  it('rời bài khi đang chờ đăng nhập lại: về màn đăng nhập', async () => {
    await reauth();
    closeAttempt();
    auth().abandon();
    expect(auth()).toMatchObject({ status: 'signedOut', user: null, expired: true, attemptOpen: false });
  });

  it('đăng xuất thì bỏ bài', async () => {
    open();
    await auth().signOut();
    expect(auth().attemptOpen).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('phải đổi mật khẩu: giữ bài, ngừng gửi; đổi xong thì tự gửi', async () => {
    open();
    server.onSave = () => fail(403, 'PASSWORD_CHANGE_REQUIRED');
    session.select('q1', ['A']);
    await wait(30_000);
    expect(server.saves).toHaveLength(1);
    expect(auth()).toMatchObject({ status: 'signedIn', attemptOpen: true, user: { mustChangePassword: true } });
    server.onSave = () => 'ok';
    await auth().changePassword('x', 'y');
    await settle();
    expect(view().save).toBe('saved');
  });

  it('hết phiên khi ở nền: đợi quay lại mới làm mới phiên, câu chờ không mất', async () => {
    open();
    server.onRefresh = () => ok({ accessToken: 'token-2', expiresAt: '', user: authUser('u1') });
    server.onSave = () => (server.saves.length === 1 ? fail(401, 'TOKEN_INVALID') : 'ok');
    session.select('q1', ['A']);
    app.set('background');
    await settle();
    expect(fakeServer.count('/auth/refresh')).toBe(0);
    app.set('active');
    await settle();
    expect(fakeServer.count('/auth/refresh')).toBe(1);
    expect(server.answer('q1').selectedOptions).toEqual(['A']);
    expect(view().save).toBe('saved');
  });
});

describe('sửa cùng bài ở nơi khác (G7)', () => {
  it('mất phản hồi khi lưu rồi gửi lại: seq bằng nhau thì là đã lưu, không báo gì', async () => {
    open();
    server.loseSaveResponse = true;
    session.select('q1', ['A']);
    await wait(500);
    expect(view().save).toBe('offlineUnsaved');
    server.loseSaveResponse = false;
    await wait(1000);
    expect(view()).toMatchObject({ save: 'saved', notice: null });
    expect(server.saves[1].items).toEqual(server.saves[0].items);
  });

  it('server giữ bản mới hơn: tải lại câu và báo; trong lúc chờ không hiện "Đã lưu"', async () => {
    open();
    const pending = deferredReply();
    server.onGet = () => pending.promise.then(() => 'ok' as const);
    editElsewhere('q1', ['D'], START + 3_600_000);
    session.select('q1', ['A']);
    await wait(510);
    expect(server.gets).toBe(1);
    expect(view().save).toBe('saving');
    pending.resolve(ok(null));
    await settle();
    expect(view()).toMatchObject({ save: 'saved', notice: { kind: 'CONFLICT', orders: [1] } });
    expect(view().answers.q1.selectedOptions).toEqual(['D']);

    // Lần sửa sau vẫn được nhận dù seq của server lớn hơn giờ máy (K5)
    session.select('q1', ['B']);
    await wait(500);
    expect(server.answer('q1').selectedOptions).toEqual(['B']);
    expect(view().save).toBe('saved');
  });

  it('tải lại lỗi thì thử lại, chưa báo đã lưu', async () => {
    open();
    server.onGet = () => fail(500, 'UNKNOWN');
    editElsewhere('q1', ['D'], START + 3_600_000);
    session.select('q1', ['A']);
    await wait(5000);
    expect(view().save).toBe('unsaved');
    server.onGet = () => 'ok';
    await wait(20_000);
    expect(view().save).toBe('saved');
    expect(view().answers.q1.selectedOptions).toEqual(['D']);
  });

  it('sửa tiếp trong lúc chờ tải lại: giữ bản mới của app và gửi lên', async () => {
    open();
    const pending = deferredReply();
    server.onGet = () => pending.promise.then(() => 'ok' as const);
    editElsewhere('q1', ['D'], START + 3_600_000);
    session.select('q1', ['A']);
    await wait(510);
    session.select('q1', ['C']);
    pending.resolve(ok(null));
    await wait(1000);
    expect(server.answer('q1').selectedOptions).toEqual(['C']);
    expect(view()).toMatchObject({ save: 'saved', notice: null });
  });

  it('phát hiện khi đang lưu để nộp: dừng lại cho học sinh xem, không tự nộp', async () => {
    open();
    editElsewhere('q1', ['D'], START + 3_600_000);
    session.select('q1', ['A']);
    void session.submit('confirm');
    await wait(5000);
    expect(server.submits).toEqual([]);
    expect(view()).toMatchObject({ submit: 'idle', notice: { orders: [1] }, end: null });
    void session.submit('confirm');
    await wait(100);
    expect(view().end?.reason).toBe('SUBMITTED');
  });
});

describe('lượt thi kết thúc giữa bài (G8, T5)', () => {
  it.each([
    ['AUTO_SUBMITTED', 'ENDED'],
    ['CANCELLED', 'CANCELLED'],
    ['SUBMITTED', 'SUBMITTED'],
  ] as const)('lưu thì biết lượt đã kết thúc (%s): ngừng gửi, báo số câu chưa kịp lưu', async (status, reason) => {
    open([question(1), question(2), numberQuestion(3)]);
    session.select('q1', ['A']);
    await wait(1000);
    server.setStatus(status);
    session.select('q2', ['A']);
    session.setText('q3', '0,');
    await wait(1000);
    expect(view().end).toEqual({ reason, lost: 1 });
    session.select('q1', ['B']);
    expect(view().answers.q1.selectedOptions).toEqual(['A']);
    const count = server.saves.length;
    await wait(60_000);
    expect(server.saves).toHaveLength(count);
  });

  it('không hỏi được lý do thì vẫn dừng, không đoán số câu', async () => {
    open();
    server.onSave = () => fail(409, 'ATTEMPT_EXPIRED');
    server.onGet = () => 'network';
    session.select('q1', ['A']);
    await wait(1000);
    expect(view().end).toEqual({ reason: 'ENDED', lost: null });
  });

  it('quay lại app thấy đã bị buộc nộp', async () => {
    open();
    app.set('background');
    server.setStatus('AUTO_SUBMITTED');
    app.set('active');
    await settle();
    expect(view().end).toEqual({ reason: 'ENDED', lost: 0 });
  });

  it('kết thúc trong lúc đang lưu để nộp: chỉ kết thúc một lần, không gọi API nộp', async () => {
    open();
    session.select('q1', ['A']);
    server.setStatus('CANCELLED');
    void session.submit('confirm');
    await wait(5000);
    expect(server.submits).toEqual([]);
    expect(view()).toMatchObject({ submit: 'idle', end: { reason: 'CANCELLED', lost: 1 } });
  });

  it('không còn lượt thi', async () => {
    open();
    server.onGet = () => fail(404, 'ATTEMPT_NOT_FOUND');
    await session.reload();
    expect(view().end).toEqual({ reason: 'NOT_FOUND', lost: null });
  });
});

describe('gợi ý', () => {
  const hint = { theoryBasis: 'Xem ![](media:m2)', hintsUsed: 1, hintLimit: 2, media: { m1: '/moi/1', m2: '/moi/2' } };

  it('mở gợi ý: hiện nội dung, số lượt; link ảnh đang dùng giữ nguyên', async () => {
    open([question(1, { hintAvailable: true }), question(2)], { hintLimit: 2, media: { m1: '/cu/1' } });
    const other = view().questions[1];
    server.onHint = () => ok(hint);
    await Promise.all([session.openHint('q1'), session.openHint('q1')]);
    expect(fakeServer.count('/student/attempts/a1/questions/q1/hint')).toBe(1);
    expect(view().questions[0]).toMatchObject({ theoryBasis: hint.theoryBasis, hintAvailable: false });
    expect(view().questions[1]).toBe(other);
    expect(view().attempt).toMatchObject({ hintsUsed: 1, hintLimit: 2, media: { m1: '/cu/1', m2: '/moi/2' } });
  });

  it('hết lượt: báo lỗi và lấy lại số lượt đã dùng', async () => {
    open([question(1, { hintAvailable: true })], { hintLimit: 2 });
    server.onHint = () => fail(422, 'HINT_LIMIT_REACHED');
    server.attempt.hintsUsed = 2;
    await expect(session.openHint('q1')).rejects.toMatchObject({ code: 'HINT_LIMIT_REACHED' });
    await settle();
    expect(view().attempt.hintsUsed).toBe(2);
  });
});

describe('link ảnh', () => {
  const media = (value: string) => ({ media: { m1: value } });
  const current = () => view().attempt.media.m1;

  it('tải lại thường thì giữ link cũ; bấm "Tải lại ảnh" hoặc quá 30 phút mới thay', async () => {
    open([question(1)], media('/1'));
    Object.assign(server.attempt, media('/2'));
    await session.reload();
    expect(current()).toBe('/1');
    session.select('q1', ['A']);
    await session.reload({ media: true });
    expect(current()).toBe('/2');
    expect(view().answers.q1.selectedOptions).toEqual(['A']);
    Object.assign(server.attempt, media('/3'));
    await wait(31 * 60_000);
    await session.reload();
    expect(current()).toBe('/3');
  });

  it('tải lại lỗi thì báo cho nơi gọi', async () => {
    open();
    server.onGet = () => fail(500, 'UNKNOWN');
    await expect(session.reload({ media: true })).rejects.toMatchObject({ status: 500 });
  });
});
