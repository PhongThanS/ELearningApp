// Chép từ saveAndSubmit.test.tsx của web (repo ELearning), trừ các ca về đồng hồ hết giờ và ảnh tự luận: app chưa có.
import { AttemptServer, authUser, numberQuestion, question, START } from '@/test/attempt-server';
import { fakeAppState } from '@/test/app-state';
import { fail, type FakeReply } from '@/test/fake-server';

import { useSession } from '@/features/auth/session-store';
import type { AttemptQuestion } from '@/lib/api/types';
import { type AttemptSession, closeAttempt, openAttempt } from './attempt-session';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const bad502: FakeReply = { status: 502, data: '<html>' };
const wrongAt = (...indexes: number[]) =>
  fail(
    422,
    'INVALID_OPTION',
    indexes.map((i) => `answers[${i}].selectedOptions`),
  );

let server: AttemptServer;
let session: AttemptSession;

const open = (questions: AttemptQuestion[] = [question(1), question(2), question(3)]) => {
  server = new AttemptServer(questions);
  session = openAttempt(server.snapshot());
};
const view = () => session.getView();
const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);
const until = (second: number) => wait(START + second * 1000 - Date.now());
const pickAll = () => view().questions.forEach((q) => session.select(q.id, ['A']));
/** Bấm nộp; không chờ xong vì thời gian do test điều khiển. */
const submit = (mode: 'confirm' | 'force' = 'confirm') => void session.submit(mode);

beforeEach(() => {
  jest.useFakeTimers({ now: START });
  jest.spyOn(Math, 'random').mockReturnValue(0);
  fakeAppState();
  useSession.setState({ status: 'signedIn', user: authUser('u1'), attemptOpen: false });
});

afterEach(() => {
  closeAttempt();
  jest.useRealTimers();
  jest.restoreAllMocks();
  // AC-10: áp cho mọi tình huống trong file này
  expect(server.maxRunning).toBeLessThanOrEqual(1);
});

describe('tự lưu khi gặp lỗi (CS-106)', () => {
  it.each<{ name: string; reply: FakeReply; save: string }>([
    { name: '502', reply: bad502, save: 'unsaved' },
    { name: '429', reply: fail(429, 'RATE_LIMITED'), save: 'unsaved' },
    { name: '409', reply: fail(409, 'CONCURRENCY_CONFLICT'), save: 'unsaved' },
    { name: 'mất mạng', reply: 'network', save: 'offlineUnsaved' },
    { name: 'trang đăng nhập wifi (200 không phải của API)', reply: { status: 200, data: '<html>' }, save: 'offlineUnsaved' },
  ])('AC-01, AC-02: $name kéo dài 10 phút thì vẫn thử lại, giãn dần tới 15 giây', async ({ reply, save }) => {
    open();
    server.onSave = () => reply;
    server.onTimes = () => (save === 'offlineUnsaved' ? reply : 'ok');
    session.select('q1', ['A']);
    await until(600);
    expect(server.saves.slice(0, 5).map((s) => s.at)).toEqual([0.5, 1.5, 3.5, 7.5, 15.5]);
    expect(server.saves.length).toBeGreaterThanOrEqual(42);
    expect(server.saves.at(-1)!.at).toBeGreaterThan(580);
    expect(view()).toMatchObject({ save, unsavedIds: ['q1'] });
  });

  it('AC-03: phần lệch chỉ kéo dài khoảng nghỉ, không quá 20%', async () => {
    jest.mocked(Math.random).mockReturnValue(0.999999);
    open();
    server.onSave = () => bad502;
    session.select('q1', ['A']);
    await until(120);
    const gaps = server.saves.slice(1).map((s, i) => s.at - server.saves[i].at);
    [1, 2, 4, 8, 15, 15].forEach((base, i) => {
      expect(gaps[i]).toBeGreaterThanOrEqual(base);
      expect(gaps[i]).toBeLessThanOrEqual(base * 1.2 + 0.01);
    });
  });

  it('AC-04: server hoạt động lại thì tự lưu, lần sửa sau lại chờ 0,5 giây', async () => {
    open();
    server.onSave = () => (Date.now() < START + 60_000 ? bad502 : 'ok');
    session.select('q1', ['A']);
    expect(view().save).toBe('saving');
    await until(78);
    expect(view().save).toBe('saved');
    const count = server.saves.length;
    session.select('q1', ['B']);
    await wait(499);
    expect(server.saves).toHaveLength(count);
    await wait(1);
    expect(server.saves).toHaveLength(count + 1);
    expect(server.answer('q1').selectedOptions).toEqual(['B']);
  });

  it('AC-05: sửa liên tục khi đang giãn cách không làm gửi sớm hay muộn hơn, và gửi nội dung mới nhất', async () => {
    open();
    server.onSave = () => bad502;
    session.select('q1', ['A']);
    await until(31);
    for (let s = 32; s <= 45; s++) {
      session.select('q1', [s % 2 ? 'A' : 'C']);
      await until(s);
    }
    expect(server.saves).toHaveLength(6);
    session.select('q1', ['B']);
    await until(46);
    expect(server.saves).toHaveLength(7);
    expect(server.saves[6].items[0].selectedOptions).toEqual(['B']);
  });

  it('AC-06, G4-04: mất mạng vẫn trả lời, đổi câu; lần dò mạng thấy có mạng thì gửi ngay, đúng một request', async () => {
    open();
    server.onSave = () => 'network';
    server.onTimes = () => 'network';
    session.select('q1', ['A']);
    await until(2);
    expect(view()).toMatchObject({ online: false, save: 'offlineUnsaved' });
    session.goto(1);
    session.select('q2', ['B']);
    expect(view().currentIndex).toBe(1);
    await until(29);
    const count = server.saves.length;
    server.onSave = () => 'ok';
    server.onTimes = () => 'ok';
    await until(30); // nhịp dò mạng 15 giây; tự lưu phải tới giây 30,5
    expect(server.saves).toHaveLength(count + 1);
    expect(view()).toMatchObject({ online: true, save: 'saved' });
    await wait(60_000);
    expect(server.saves).toHaveLength(count + 1);
  });

  it('mất mạng khi đã lưu hết: báo riêng, không nói là còn câu chưa lưu', async () => {
    open();
    server.onTimes = () => 'network';
    await until(16);
    expect(view().save).toBe('offlineSaved');
  });

  it('AC-07, AC-08: server chỉ ra câu sai thì để riêng câu đó, lưu các câu còn lại; sửa xong thì gửi lại', async () => {
    open();
    server.onSave = (items) => {
      const index = items.findIndex((i) => i.questionId === 'q2' && i.selectedOptions[0] === 'A');
      return index < 0 ? 'ok' : wrongAt(index);
    };
    pickAll();
    await until(1);
    expect(server.saves.map((s) => s.ids)).toEqual([
      ['q1', 'q2', 'q3'],
      ['q1', 'q3'],
    ]);
    expect(view()).toMatchObject({ save: 'rejected', rejectedIds: ['q2'], unsavedIds: ['q2'] });
    await until(601);
    expect(server.saves).toHaveLength(2);

    session.select('q2', ['B']);
    await wait(600);
    expect(server.saves.at(-1)!.ids).toEqual(['q2']);
    expect(view().save).toBe('saved');
  });

  it('AC-09: server từ chối cả lô thì dừng, mỗi lần sửa chỉ gửi thêm một request', async () => {
    open();
    server.onSave = () => fail(403, 'FORBIDDEN');
    session.select('q1', ['A']);
    await until(600);
    expect(server.saves).toHaveLength(1);
    expect(view().save).toBe('refused');
    session.select('q2', ['A']);
    await wait(600_000);
    expect(server.saves).toHaveLength(2);
  });

  it('request lưu treo thì hết 15 giây tự gửi lại (CS-107)', async () => {
    open();
    server.onSave = () => (server.saves.length === 1 ? 'hang' : 'ok');
    session.select('q1', ['A']);
    await until(17);
    expect(server.saves.map((s) => s.at)).toEqual([0.5, 16.5]);
    expect(view().save).toBe('saved');
  });

  it('server chậm, sửa liên tục rồi bấm nộp: không có hai request lưu cùng chạy, nộp bản mới nhất', async () => {
    open();
    server.onSave = async () => {
      const reply = server.saves.length % 3 === 2 ? bad502 : 'ok';
      await new Promise((resolve) => setTimeout(resolve, 2000));
      return reply;
    };
    for (let i = 0; i < 16; i++) {
      session.select('q1', [i % 2 ? 'A' : 'B']);
      await wait(700);
    }
    submit();
    await wait(15_000);
    expect(server.answer('q1').selectedOptions).toEqual(['A']);
    expect(server.submits).toHaveLength(1);
  });

  it('rời bài thì không gửi nữa', async () => {
    open();
    server.onSave = () => bad502;
    session.select('q1', ['A']);
    await until(5);
    const count = server.saves.length;
    closeAttempt();
    await wait(60_000);
    expect(server.saves).toHaveLength(count);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('G4-10: gõ rất nhanh thì tự giữ dưới hạn mức 60 lần / phút của server, không mất câu', async () => {
    open([...Array(10).keys()].map((i) => question(i + 1)));
    for (let i = 0; i < 100; i++) {
      session.select(`q${(i % 10) + 1}`, [i % 2 ? 'A' : 'B']);
      await wait(600);
    }
    await wait(5000);
    expect(server.saves.length).toBeLessThanOrEqual(15 + 65);
    expect(view().save).toBe('saved');
  });

  it('hơn 50 câu chờ thì chia lô 50 câu', async () => {
    open([...Array(120).keys()].map((i) => question(i + 1)));
    pickAll();
    await wait(5000);
    expect(server.saves.map((s) => s.ids.length)).toEqual([50, 50, 20]);
    expect(view().save).toBe('saved');
  });
});

it('G4-02: sáu loại câu, câu trên server khớp câu trên màn; "Sai" khác "chưa chọn"', async () => {
  open([
    question(1),
    question(2, { type: 'MULTIPLE_CHOICE' }),
    question(3, { type: 'TRUE_FALSE' }),
    numberQuestion(4),
    question(5, { type: 'FILL_IN', answerDataType: 'TEXT', options: [] }),
    question(6, { type: 'ESSAY', options: [] }),
  ]);
  session.select('q1', ['C']);
  session.select('q2', ['D', 'A']);
  session.setStatement('q3', 'A', true);
  session.setStatement('q3', 'C', false);
  session.setText('q4', '-3,5');
  session.setText('q5', 'Hà Nội ');
  session.mark('q6', true);
  await wait(1000);
  expect(server.answer('q1').selectedOptions).toEqual(['C']);
  expect(server.answer('q2').selectedOptions).toEqual(['A', 'D']);
  expect(server.answer('q3')).toMatchObject({ selectedOptions: ['A'], answerText: '{"A":true,"C":false}' });
  expect(server.answer('q4').answerText).toBe('-3,5');
  expect(server.answer('q5').answerText).toBe('Hà Nội');
  expect(view().answers.q5.answerText).toBe('Hà Nội ');
  expect(server.answer('q6').isMarkedForReview).toBe(true);
  expect(view().save).toBe('saved');

  session.select('q1', []);
  session.select('q3', []);
  await wait(1000);
  expect(server.answer('q1').selectedOptions).toEqual([]);
  expect(server.answer('q3')).toMatchObject({ selectedOptions: [], answerText: null });
});

describe('bấm nộp khi còn câu chưa lưu (CS-104, D-98)', () => {
  /** AC-12: API lưu lỗi, bấm nộp → đang hỏi học sinh. */
  const blocked = async (questions?: AttemptQuestion[]) => {
    open(questions);
    server.onSave = () => bad502;
    session.select('q2', ['A']);
    submit();
    await wait(5000);
    expect(view().submit).toBe('notSaved');
    expect(server.submits).toEqual([]);
  };

  it('AC-11: lưu được thì lưu một lần rồi nộp một lần', async () => {
    open();
    session.select('q1', ['A']);
    submit();
    expect(view().submit).toBe('saving');
    await wait(100);
    expect(server.saves).toHaveLength(1);
    expect(server.submits).toHaveLength(1);
    expect(view()).toMatchObject({ end: { reason: 'SUBMITTED', lost: 0 }, submit: 'idle' });
  });

  it('AC-12: chưa lưu được thì không nộp, nêu các câu chưa lưu', async () => {
    await blocked();
    expect(view()).toMatchObject({ unsavedIds: ['q2'], end: null });
  });

  it('AC-13: request lưu treo thì hỏi sau tối đa 15 giây; Vẫn nộp gọi API nộp ngay', async () => {
    open();
    server.onSave = () => 'hang';
    server.onTimes = () => 'hang';
    session.select('q1', ['A']);
    await until(2);
    submit();
    await wait(14_900);
    expect(view().submit).toBe('saving');
    await wait(100);
    expect(view().submit).toBe('notSaved');
    submit('force');
    await wait(0);
    expect(server.submits).toHaveLength(1);
    expect(view().end).toEqual({ reason: 'SUBMITTED', lost: 1 });
  });

  it('AC-14: Thử lại khi server đã hoạt động thì lưu rồi nộp', async () => {
    await blocked();
    server.onSave = () => 'ok';
    submit();
    await wait(100);
    expect(server.answer('q2').selectedOptions).toEqual(['A']);
    expect(view().end).toEqual({ reason: 'SUBMITTED', lost: 0 });
  });

  it('AC-15: nộp lỗi thì báo lỗi, không báo đã nộp, câu vẫn còn; nộp lại được', async () => {
    await blocked();
    server.onSubmit = () => bad502;
    submit('force');
    await wait(4000);
    expect(server.submits).toHaveLength(3);
    expect(view()).toMatchObject({ submit: 'failed', submitError: { status: 502 }, end: null, unsavedIds: ['q2'] });
    server.onSubmit = () => 'ok';
    submit('force');
    await wait(100);
    expect(view().end?.reason).toBe('SUBMITTED');
  });

  it('server từ chối lệnh nộp thì không tự thử lại', async () => {
    open();
    server.onSubmit = () => fail(429, 'RATE_LIMITED');
    submit();
    await wait(10_000);
    expect(server.submits).toHaveLength(1);
    expect(view()).toMatchObject({ submit: 'failed', submitError: { code: 'RATE_LIMITED' } });
  });

  it('200 không phải của API thì không coi là đã nộp', async () => {
    open();
    server.onSubmit = () => ({ status: 200, data: '<html>' });
    submit();
    await wait(4000);
    expect(view()).toMatchObject({ submit: 'failed', end: null });
  });

  it('AC-16: Làm tiếp: không nộp, sửa được bài, tự lưu vẫn thử lại', async () => {
    await blocked();
    session.cancelSubmit();
    session.select('q2', ['B']);
    server.onSave = () => 'ok';
    await wait(18_000);
    expect(server.answer('q2').selectedOptions).toEqual(['B']);
    expect(view()).toMatchObject({ save: 'saved', submit: 'idle' });
    expect(server.submits).toEqual([]);
  });

  it('AC-17: tự lưu xong khi đang hỏi thì về hộp xác nhận bình thường, không tự nộp', async () => {
    await blocked();
    server.onSave = () => 'ok';
    await wait(18_000);
    expect(view().submit).toBe('idle');
    expect(server.submits).toEqual([]);
  });

  it('AC-18: 160 câu chờ thì lưu đủ bốn lô rồi mới nộp', async () => {
    open([...Array(160).keys()].map((i) => question(i + 1)));
    pickAll();
    submit();
    await wait(100);
    expect(server.saves.map((s) => s.ids.length)).toEqual([50, 50, 50, 10]);
    expect(server.submits).toHaveLength(1);
  });

  it('AC-19: chỉ còn số gõ dở thì báo riêng và vẫn nộp được', async () => {
    open([numberQuestion(1)]);
    session.setText('q1', '0,');
    await wait(1000);
    expect(view()).toMatchObject({ save: 'rejected', unfinishedIds: ['q1'], unsavedIds: [], rejectedIds: [] });
    submit();
    await wait(100);
    expect(server.saves).toEqual([]);
    expect(server.submits).toHaveLength(1);
  });

  it('AC-28: ghi thời gian từng câu bị treo thì chỉ chờ thêm tối đa 2 giây', async () => {
    open();
    server.onTimes = () => 'hang';
    session.select('q1', ['A']);
    await until(5);
    submit();
    await wait(2000);
    expect(server.submits).toHaveLength(1);
  });

  it('đang nộp thì khóa sửa, bấm nộp lần nữa không gửi thêm', async () => {
    open();
    server.onSubmit = () => new Promise((resolve) => setTimeout(() => resolve('ok'), 3000));
    session.select('q1', ['A']);
    submit();
    await wait(1000);
    submit();
    session.select('q1', ['B']);
    expect(view().answers.q1.selectedOptions).toEqual(['A']);
    await wait(5000);
    expect(server.submits).toHaveLength(1);
    expect(view().end?.reason).toBe('SUBMITTED');
  });

  it('mất phản hồi khi nộp: có mạng lại thì hỏi server, thấy đã nộp thì kết thúc như thường', async () => {
    open();
    session.select('q1', ['A']);
    await wait(1000);
    server.onSubmit = () => {
      server.setStatus('SUBMITTED');
      return 'network';
    };
    server.onTimes = () => 'network';
    submit();
    await wait(4000);
    expect(view()).toMatchObject({ submit: 'failed', online: false, end: null });
    server.onTimes = () => 'ok';
    await wait(15_000);
    expect(view().end).toEqual({ reason: 'SUBMITTED', lost: 0 });
  });
});
