import type { StudentExamItem } from '@/lib/api/types';
import { i18n } from '@/lib/i18n';

import {
  assignedState,
  cardActions,
  countAssigned,
  dueDisplay,
  examAction,
  examNotice,
  filterAssigned,
  hasUnlimitedAttempts,
  isUntimed,
  matchesAssigned,
  needsAction,
  shortTimeMinutes,
  sortAssigned,
} from './exam-logic';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const exam = (over: Partial<StudentExamItem>): StudentExamItem => ({
  examId: 'e',
  code: 'C',
  name: 'Đề',
  kind: 'GRADED',
  startAt: null,
  endAt: null,
  durationMinutes: 30,
  questionCount: 10,
  maxAttempts: 1,
  usedAttempts: 0,
  remainingAttempts: 1,
  inProgressAttemptId: null,
  latestAttemptId: null,
  officialScore: null,
  officialMaxScore: null,
  categoryName: null,
  assignedByName: null,
  assignedAt: null,
  availability: 'AVAILABLE',
  ...over,
});

const now = Date.parse('2026-12-20T00:00:00Z');
const later = '2027-01-30T00:00:00Z';
const past = '2026-12-01T00:00:00Z';

const todo = exam({ examId: 'todo' });
const doing = exam({ examId: 'doing', usedAttempts: 1, inProgressAttemptId: 'a', availability: 'IN_PROGRESS' });
const done = exam({ examId: 'done', usedAttempts: 1, latestAttemptId: 'x', availability: 'ENDED' });
const overdue = exam({ examId: 'overdue', availability: 'ENDED' });
const upcoming = exam({ examId: 'upcoming', availability: 'NOT_STARTED' });

describe('trạng thái đề', () => {
  it('năm trạng thái; Cần làm gồm Chưa làm và Đang làm', () => {
    expect([todo, doing, done, overdue, upcoming].map(assignedState)).toEqual([
      'TODO',
      'DOING',
      'DONE',
      'OVERDUE',
      'UPCOMING',
    ]);
    expect(assignedState(exam({ availability: 'CLOSED' }))).toBe('OVERDUE');
    expect([todo, doing, done, overdue, upcoming].map(needsAction)).toEqual([true, true, false, false, false]);
  });

  it('đã nộp phiên bản cũ vẫn là Đã nộp', () => {
    expect(assignedState(exam({ usedAttempts: 0, latestAttemptId: 'x' }))).toBe('DONE');
  });

  it('hạn nộp: cam khi còn phải làm, đỏ khi quá hạn, đề đóng tay ghi Đã đóng', () => {
    const due = (over: Partial<StudentExamItem>) => dueDisplay(exam(over), now);
    expect(due({ endAt: later })).toEqual({ kind: 'DATE', tone: 'warn' });
    expect(due({ endAt: past, availability: 'ENDED' })).toEqual({ kind: 'DATE', tone: 'over' });
    expect(due({ endAt: past, availability: 'CLOSED' })).toEqual({ kind: 'DATE', tone: 'over' });
    expect(due({ endAt: later, availability: 'CLOSED' })).toEqual({ kind: 'CLOSED', tone: 'over' });
    expect(due({ availability: 'CLOSED' })).toEqual({ kind: 'CLOSED', tone: 'over' });
    expect(due({ usedAttempts: 1, availability: 'CLOSED' })).toEqual({ kind: 'NONE', tone: null });
    expect(due({ usedAttempts: 1, endAt: later })).toEqual({ kind: 'DATE', tone: null });
    expect(due({ endAt: later, availability: 'NOT_STARTED' })).toEqual({ kind: 'DATE', tone: null });
  });
});

describe('danh sách được giao', () => {
  it('đề giao sau nằm trên đầu; đề không có ngày giao xếp cuối, giữ thứ tự API', () => {
    const list = [
      exam({ examId: 'cong-khai-1' }),
      exam({ examId: 'giao-cu', assignedAt: '2026-11-01T00:00:00Z' }),
      exam({ examId: 'giao-moi', assignedAt: '2026-12-23T00:00:00Z' }),
      exam({ examId: 'cong-khai-2' }),
    ];
    expect(sortAssigned(list).map((e) => e.examId)).toEqual(['giao-moi', 'giao-cu', 'cong-khai-1', 'cong-khai-2']);
  });

  it('bốn bộ lọc và số đếm; đề sắp mở chỉ có ở Tất cả', () => {
    const all = [todo, doing, done, overdue, upcoming];
    const ids = (filter: Parameters<typeof filterAssigned>[1]) => filterAssigned(all, filter, '').map((e) => e.examId);
    expect(ids('ALL')).toEqual(['todo', 'doing', 'done', 'overdue', 'upcoming']);
    expect(ids('ACTION')).toEqual(['todo', 'doing']);
    expect(ids('DONE')).toEqual(['done']);
    expect(ids('OVERDUE')).toEqual(['overdue']);
    expect(countAssigned(all)).toEqual({ ALL: 5, ACTION: 2, DONE: 1, OVERDUE: 1 });
    expect(filterAssigned(all, 'ALL', 'không có')).toEqual([]);
  });

  it('tìm theo mã, tên, chuyên đề; không phân biệt hoa thường và cách gõ dấu', () => {
    const target = exam({ code: 'DE-01', name: 'Khảo sát hàm số', categoryName: 'Đại số 10' });
    for (const key of ['', '  ', 'de-01', 'HÀM SỐ', 'đại số', 'hàm'.normalize('NFD')]) {
      expect(matchesAssigned(target, key)).toBe(true);
    }
    expect(matchesAssigned(target, 'hình học')).toBe(false);
    expect(matchesAssigned(exam({}), 'null')).toBe(false);
  });
});

describe('chi tiết đề', () => {
  it('không giới hạn giờ: đề luyện và cả đề tính điểm không đặt giờ; chỉ đề luyện không giới hạn lượt', () => {
    const practice = exam({ kind: 'PRACTICE', durationMinutes: 0, maxAttempts: 0 });
    const untimedGraded = exam({ durationMinutes: 0, maxAttempts: 2 });
    expect([practice, untimedGraded, todo].map(isUntimed)).toEqual([true, true, false]);
    expect([practice, untimedGraded, todo].map(hasUnlimitedAttempts)).toEqual([true, false, false]);
  });

  it('nêu lý do không làm được; đang làm dở thì luôn mời làm tiếp trên web', () => {
    const notice = (over: Partial<StudentExamItem>) => examNotice(exam(over));
    expect(notice({ availability: 'AVAILABLE' })).toBe('TAKE_ON_WEB');
    expect(notice({ availability: 'IN_PROGRESS', inProgressAttemptId: 'a' })).toBe('TAKE_ON_WEB');
    expect(notice({ availability: 'CLOSED', inProgressAttemptId: 'a' })).toBe('TAKE_ON_WEB');
    expect(notice({ availability: 'NOT_STARTED' })).toBe('NOT_STARTED');
    expect(notice({ availability: 'NO_ATTEMPTS_LEFT' })).toBe('NO_ATTEMPTS_LEFT');
    expect(notice({ availability: 'ENDED' })).toBe('NOT_OPEN');
    expect(notice({ availability: 'CLOSED' })).toBe('NOT_OPEN');
  });

  it('cảnh báo thiếu giờ chỉ khi đề còn mở, có giờ và đóng sớm hơn thời lượng', () => {
    const minutes = (over: Partial<StudentExamItem>) => shortTimeMinutes(exam(over), now);
    const in20 = '2026-12-20T00:20:30Z';
    expect(minutes({ endAt: in20 })).toBe(20);
    expect(minutes({ endAt: past })).toBe(0);
    expect(minutes({ endAt: '2026-12-20T00:30:00Z' })).toBeNull();
    expect(minutes({ endAt: null })).toBeNull();
    expect(minutes({ endAt: in20, durationMinutes: 0 })).toBeNull();
    expect(minutes({ endAt: in20, availability: 'IN_PROGRESS' })).toBeNull();
  });
});

it('còn dưới 1 phút thì ghi "chưa tới 1 phút", không ghi "khoảng 0 phút"', () => {
  const closing = exam({ endAt: '2026-12-20T00:00:30Z' });
  const count = shortTimeMinutes(closing, now);
  expect(count).toBe(0);
  expect(i18n.t('exam.shortTime', { time: 'T', count: count! })).toBe('Đề đóng lúc T, bạn chỉ còn chưa tới 1 phút.');
  expect(i18n.t('exam.shortTime', { time: 'T', count: 5 })).toBe('Đề đóng lúc T, bạn chỉ còn khoảng 5 phút.');
});

describe('lối vào làm bài (G4-01)', () => {
  const practice = (over: Partial<StudentExamItem> = {}) => exam({ kind: 'PRACTICE', durationMinutes: 0, ...over });

  it('chi tiết đề: chỉ đề luyện bắt đầu, làm tiếp, làm lại được', () => {
    expect(examAction(practice())).toEqual({ kind: 'START', again: false });
    expect(examAction(practice({ usedAttempts: 2 }))).toEqual({ kind: 'START', again: true });
    expect(examAction(practice({ availability: 'IN_PROGRESS', inProgressAttemptId: 'a' }))).toEqual({
      kind: 'CONTINUE',
      attemptId: 'a',
    });
    expect(examAction(practice({ availability: 'CLOSED' }))).toEqual({ kind: 'NOTICE', notice: 'NOT_OPEN' });
    expect(examAction(practice({ availability: 'NOT_STARTED' }))).toEqual({ kind: 'NOTICE', notice: 'NOT_STARTED' });
  });

  it.each([{}, { usedAttempts: 1 }, { inProgressAttemptId: 'a', availability: 'IN_PROGRESS' as const }])(
    'đề tính điểm %j không có nút bắt đầu hay làm tiếp ở đâu cả',
    (over) => {
      expect(examAction(exam(over)).kind).toBe('NOTICE');
      const kinds = cardActions(exam(over)).map((action) => action.kind);
      expect(kinds.filter((kind) => kind === 'TAKE' || kind === 'AGAIN' || kind === 'CONTINUE')).toEqual([]);
    },
  );

  it('thẻ đề: làm bài, tiếp tục, xem kết quả kèm làm lại', () => {
    expect(cardActions(practice())).toEqual([{ kind: 'TAKE' }]);
    expect(cardActions(practice({ usedAttempts: 1, inProgressAttemptId: 'a', availability: 'IN_PROGRESS' }))).toEqual([
      { kind: 'CONTINUE', attemptId: 'a' },
    ]);
    expect(cardActions(practice({ usedAttempts: 1, latestAttemptId: 'x' }))).toEqual([
      { kind: 'RESULT', attemptId: 'x' },
      { kind: 'AGAIN' },
    ]);
    expect(cardActions(practice({ usedAttempts: 1, latestAttemptId: 'x', availability: 'CLOSED' }))).toEqual([
      { kind: 'RESULT', attemptId: 'x' },
    ]);
    expect(cardActions(overdue)).toEqual([{ kind: 'EXPIRED' }]);
    expect(cardActions(upcoming)).toEqual([{ kind: 'VIEW' }]);
    expect(cardActions(todo)).toEqual([{ kind: 'VIEW' }]);
  });
});
