// Chép từ playerState.test.ts của web (repo ELearning). Bỏ phần bản dự phòng trong máy và đồng hồ (app chưa có), thêm quy
// tắc ghép khi server giữ bản mới hơn.
import type { SaveAnswersResponse } from '@/lib/api/types';
import { numberQuestion, question } from '@/test/attempt-server';
import {
  applySaved,
  editAnswer,
  goTo,
  initPlayerState,
  isAnswered,
  isUnsaved,
  isValidNumberAnswer,
  mergeAttempt,
  pendingItems,
  type PlayerState,
  SeqClock,
  unfinishedIds,
  unsavedIds,
} from './player-state';

const saved = { selectedOptions: ['B'], answerText: null, isMarkedForReview: true, clientSeq: 5 };
const questions = () => [numberQuestion(2), question(1, { answer: saved })];
const init = () => initPlayerState(questions());
const response = (questionId: string, clientSeq: number, applied = true): SaveAnswersResponse => ({
  serverTime: '',
  answers: [{ questionId, applied, clientSeq }],
});

describe('SeqClock', () => {
  it('luôn tăng, kể cả khi đồng hồ máy bị lùi', () => {
    const clock = new SeqClock();
    const a = clock.next(1000);
    const b = clock.next(500);
    expect(b).toBeGreaterThan(a);
    expect(clock.next(2000)).toBeGreaterThan(b);
  });

  it('theo giờ server, không theo giờ máy', () => {
    const clock = new SeqClock();
    clock.sync('2026-12-30T03:00:00Z', [], Date.parse('2026-12-30T04:00:00Z'));
    expect(clock.next(Date.parse('2026-12-30T04:00:10Z'))).toBe(Date.parse('2026-12-30T03:00:10Z'));
  });

  it('server đang giữ seq lớn hơn giờ hiện tại thì lần sửa sau vẫn lớn hơn (K5)', () => {
    const clock = new SeqClock();
    clock.sync('2026-12-30T03:00:00Z', [3, 9e15], Date.parse('2026-12-30T03:00:00Z'));
    expect(clock.next(Date.parse('2026-12-30T03:00:10Z'))).toBe(9e15 + 1);
  });

  it('server trả giờ không đọc được thì dùng giờ máy', () => {
    const clock = new SeqClock();
    clock.sync('', []);
    expect(clock.next(1234)).toBe(1234);
  });
});

it('khởi tạo theo thứ tự câu và lấy câu trả lời từ server', () => {
  const state = init();
  expect(state.questionIds).toEqual(['q1', 'q2']);
  expect(state.answers.q1).toEqual({ ...saved, syncedSeq: 5 });
  expect(isUnsaved(state.answers.q1)).toBe(false);
});

it('sửa câu trả lời thì thành chưa lưu; server xác nhận thì hết', () => {
  const state = editAnswer(init(), 'q2', { answerText: '3,5' }, 10);
  expect(isUnsaved(state.answers.q2)).toBe(true);
  expect(isAnswered(state.answers.q2)).toBe(true);
  expect(isUnsaved(applySaved(state, response('q2', 10), pendingItems(state), () => 0).state.answers.q2)).toBe(false);
});

describe('phản hồi khi lưu', () => {
  const edited = editAnswer(init(), 'q1', { selectedOptions: ['A'] }, 10);
  const sent = pendingItems(edited);

  it('bỏ qua nhưng seq bằng nhau: đã lưu từ lần gửi trước', () => {
    const result = applySaved(edited, response('q1', 10, false), sent, () => 99);
    expect(result.outdated).toEqual([]);
    expect(isUnsaved(result.state.answers.q1)).toBe(false);
  });

  it('server giữ seq lớn hơn: chưa coi là đã lưu, cần tải lại', () => {
    const result = applySaved(edited, response('q1', 20, false), sent, () => 99);
    expect(result.outdated).toEqual(sent);
    expect(isUnsaved(result.state.answers.q1)).toBe(true);
  });

  it('server giữ seq lớn hơn mà học sinh vừa sửa tiếp: cấp seq mới cho bản mới', () => {
    const again = editAnswer(edited, 'q1', { selectedOptions: ['C'] }, 11);
    const result = applySaved(again, response('q1', 20, false), sent, () => 21);
    expect(result.outdated).toEqual([]);
    expect(result.state.answers.q1).toMatchObject({ selectedOptions: ['C'], clientSeq: 21 });
  });

  it('sửa trong lúc đang gửi: bản đã gửi được xác nhận, bản mới vẫn chưa lưu', () => {
    const again = editAnswer(edited, 'q1', { selectedOptions: ['C'] }, 11);
    const { state } = applySaved(again, response('q1', 10), sent, () => 99);
    expect(state.answers.q1).toMatchObject({ clientSeq: 11, syncedSeq: 10 });
  });
});

describe('tải lại lượt thi: seq của app c, đã xác nhận s, server trả v', () => {
  const app = (clientSeq: number, syncedSeq: number): PlayerState => ({
    ...init(),
    answers: {
      ...init().answers,
      q1: { selectedOptions: ['A'], answerText: null, isMarkedForReview: false, clientSeq, syncedSeq },
    },
  });
  const server = (clientSeq: number) => [question(1, { answer: { ...saved, clientSeq } })];

  it.each([
    { name: 'v < s: phản hồi cũ, giữ của app', c: 9, s: 9, v: 7, picked: 'A', seq: [9, 9], conflict: false },
    { name: 'v < s khi còn câu chưa gửi', c: 12, s: 9, v: 7, picked: 'A', seq: [12, 9], conflict: false },
    { name: 'v = c: đã lưu, giữ chữ của app', c: 9, s: 5, v: 9, picked: 'A', seq: [9, 9], conflict: false },
    { name: 'v > c: lấy của server và báo', c: 9, s: 5, v: 12, picked: 'B', seq: [12, 12], conflict: true },
    { name: 's < v < c: giữ của app, gửi tiếp', c: 9, s: 5, v: 7, picked: 'A', seq: [9, 7], conflict: false },
    { name: 's = v < c: giữ của app, gửi tiếp', c: 9, s: 5, v: 5, picked: 'A', seq: [9, 5], conflict: false },
  ])('$name', ({ c, s, v, picked, seq, conflict }) => {
    const { state, conflictIds } = mergeAttempt(app(c, s), server(v));
    const { selectedOptions, clientSeq, syncedSeq } = state.answers.q1;
    expect(selectedOptions).toEqual([picked]);
    expect([clientSeq, syncedSeq]).toEqual(seq);
    expect(conflictIds).toEqual(conflict ? ['q1'] : []);
  });
});

it.each(['0,', '-', '1,000.5'])('số gõ dở %s không được gửi và không chặn các câu khác', (partial) => {
  let state = editAnswer(init(), 'q2', { answerText: partial }, 10);
  state = editAnswer(state, 'q1', { selectedOptions: ['A'] }, 11);
  expect(pendingItems(state).map((i) => i.questionId)).toEqual(['q1']);
  // Vẫn là "chưa lưu", báo riêng khi nộp bài
  expect(isUnsaved(state.answers.q2)).toBe(true);
  expect(unsavedIds(state)).toEqual(['q1']);
  expect(unfinishedIds(state)).toEqual(['q2']);
  expect(pendingItems(editAnswer(state, 'q2', { answerText: '0,5' }, 12))).toMatchObject([{}, { answerText: '0,5' }]);
});

it('đi tới câu bị giới hạn trong phạm vi câu hỏi', () => {
  expect(goTo(init(), 99).currentIndex).toBe(1);
  expect(goTo(init(), -3).currentIndex).toBe(0);
});

it('câu tự luận chỉ có ảnh cũng là đã trả lời', () => {
  expect(isAnswered(init().answers.q2)).toBe(false);
  expect(isAnswered(init().answers.q2, 1)).toBe(true);
});

it.each([
  ['3,5', true],
  ['3.5', true],
  ['-0,25', true],
  ['', true],
  ['1,000.5', false],
  ['1e3', false],
  ['abc', false],
])('kiểm tra định dạng số %s → %s', (input, valid) => {
  expect(isValidNumberAnswer(input)).toBe(valid);
});
