import { numberQuestion, question } from '@/test/attempt-server';

import type { AttemptQuestion } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';
import type { AttemptView, SaveState } from './attempt-session';
import type { AnswerDraft } from './player-state';
import {
  gridStates,
  hintState,
  notSavedCount,
  numberCells,
  pressKey,
  resultNotice,
  saveStatus,
  submitSummary,
} from './player-view';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const draft = (over: Partial<AnswerDraft> = {}): AnswerDraft => ({
  selectedOptions: [],
  answerText: null,
  isMarkedForReview: false,
  clientSeq: 0,
  syncedSeq: 0,
  ...over,
});

const essay = (order: number, images = 0, score = 1) =>
  question(order, {
    type: 'ESSAY',
    options: [],
    score,
    images: Array.from({ length: images }, (_, i) => ({ id: `i${i}`, url: '/x', order: i + 1 })),
  });

const view = (questions: AttemptQuestion[], answers: Record<string, AnswerDraft> = {}, over: Partial<AttemptView> = {}) =>
  ({
    questions,
    answers: Object.fromEntries(questions.map((q) => [q.id, answers[q.id] ?? draft()])),
    save: 'saved' as SaveState,
    unsavedIds: [] as string[],
    rejectedIds: [] as string[],
    unfinishedIds: [] as string[],
    ...over,
  });

describe('trạng thái lưu (G4-03)', () => {
  const questions = [question(1), question(2), numberQuestion(3)];

  it('bảy trạng thái có đúng chữ của thiết kế', () => {
    const text = (state: SaveState) => i18n.t(`player.save.${state}`, { orders: '7' });
    expect(
      (['saved', 'saving', 'unsaved', 'offlineUnsaved', 'offlineSaved', 'rejected', 'refused'] as const).map(text),
    ).toEqual([
      'Đã lưu',
      'Đang lưu…',
      'Chưa lưu — đang thử lại',
      'Mất kết nối — đừng đóng app, còn câu chưa lưu',
      'Mất kết nối — các câu đã làm đều đã lưu',
      'Chưa lưu được câu 7',
      'Chưa lưu được, máy chủ từ chối',
    ]);
  });

  it('câu bị từ chối thì nêu số câu, gồm cả số gõ dở', () => {
    const state = view(questions, {}, { save: 'rejected', unsavedIds: ['q2'], rejectedIds: ['q2'], unfinishedIds: ['q3'] });
    expect(saveStatus(state, false)).toEqual({ state: 'rejected', orders: [2, 3] });
  });

  it('chỉ còn số gõ dở: chờ một giây mới báo, trong lúc chờ không được ghi "Đã lưu"', () => {
    const state = view(questions, {}, { save: 'rejected', unfinishedIds: ['q3'] });
    expect(saveStatus(state, false)).toEqual({ state: 'saving', orders: [] });
    expect(saveStatus(state, true)).toEqual({ state: 'rejected', orders: [3] });
  });
});

describe('danh sách câu', () => {
  it('đã trả lời, đánh dấu, chưa lưu được; câu tự luận có ảnh là đã trả lời', () => {
    const questions = [question(1), question(2), essay(3, 1), numberQuestion(4)];
    const answers = {
      q1: draft({ selectedOptions: ['A'], isMarkedForReview: true }),
      q4: draft({ answerText: '0,' }),
    };
    const states = gridStates(view(questions, answers, { save: 'unsaved', unsavedIds: ['q1'], unfinishedIds: ['q4'] }));
    expect(states.map((s) => [s.answered, s.marked, s.troubled])).toEqual([
      [true, true, true],
      [false, false, false],
      [true, false, false],
      [true, false, true],
    ]);
  });

  it('đang gửi bình thường thì câu đang gửi không bị đánh dấu "chưa lưu được"', () => {
    const state = view([question(1)], {}, { save: 'saving', unsavedIds: ['q1'] });
    expect(gridStates(state)[0].troubled).toBe(false);
    expect(notSavedCount(state)).toBe(1);
  });
});

it('hộp nộp bài nêu câu trống, câu đánh dấu, số gõ dở, tự luận chưa có ảnh (G4-11)', () => {
  const questions = [question(1), question(2), essay(3), essay(4, 2), numberQuestion(5)];
  const answers = { q1: draft({ selectedOptions: ['B'] }), q2: draft({ isMarkedForReview: true }), q5: draft({ answerText: '-' }) };
  expect(submitSummary(view(questions, answers, { unsavedIds: ['q1'], unfinishedIds: ['q5'] }))).toEqual({
    total: 5,
    answered: 3,
    missing: 2,
    marked: 1,
    unsaved: 1,
    unfinishedOrders: [5],
    essayWithoutImageOrders: [3],
    hasGradedEssay: true,
  });
  expect(submitSummary(view([essay(1, 0, 0)])).hasGradedEssay).toBe(false);
});

it('sang Kết quả chỉ khi server đã nhận bài hoặc lượt đã kết thúc; bị hủy, không tìm thấy thì ở lại', () => {
  expect(resultNotice({ reason: 'SUBMITTED', lost: 0 })).toEqual({ notice: 'submitted' });
  expect(resultNotice({ reason: 'ENDED', lost: 2 })).toEqual({ notice: 'ended', lost: '2' });
  expect(resultNotice({ reason: 'ENDED', lost: null })).toEqual({ notice: 'ended' });
  expect(resultNotice({ reason: 'CANCELLED', lost: null })).toBeNull();
  expect(resultNotice({ reason: 'NOT_FOUND', lost: null })).toBeNull();
});

it('gợi ý: đã mở, còn lượt, hết lượt, không giới hạn, không có', () => {
  const hinted = question(1, { hintAvailable: true });
  expect(hintState(question(1), { hintLimit: 2, hintsUsed: 0 })).toEqual({ kind: 'NONE' });
  expect(hintState(hinted, { hintLimit: 2, hintsUsed: 1 })).toEqual({ kind: 'AVAILABLE', left: 1, limit: 2 });
  expect(hintState(hinted, { hintLimit: 2, hintsUsed: 2 })).toEqual({ kind: 'EXHAUSTED' });
  expect(hintState(hinted, { hintLimit: null, hintsUsed: 9 })).toEqual({ kind: 'AVAILABLE', left: null, limit: null });
  expect(hintState(question(1, { theoryBasis: 'Công thức' }), { hintLimit: 2, hintsUsed: 2 })).toEqual({
    kind: 'OPENED',
    content: 'Công thức',
  });
});

it('ô điền số: mặc định 4 ô, dài hơn thì thêm; đề nói số ô thì không gõ quá; xóa lùi', () => {
  expect(numberCells('', null)).toEqual(['', '', '', '']);
  expect(numberCells('-3,5', 2)).toEqual(['-', '3', ',', '5']);
  expect(numberCells('12345', null)).toHaveLength(5);
  expect(pressKey('1234', '5', null)).toBe('12345');
  expect(pressKey('12', '3', 2)).toBe('12');
  expect(pressKey('12', 'delete', 2)).toBe('1');
  expect(pressKey('', 'delete', null)).toBe('');
});
