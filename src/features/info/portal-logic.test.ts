import type { AttendanceHistoryItem, MyClassroom, StudentHistoryItem } from '@/lib/api/types';

import {
  DIARY_PREVIEW,
  recentMonths,
  score10,
  scoredExamsInMonth,
  selectClassroom,
  shortCategoryName,
  sortSessions,
  stepMonth,
  toTen,
  vnMonth,
  weekdayOf,
} from './portal-logic';

const item = (over: Partial<StudentHistoryItem>): StudentHistoryItem => ({
  attemptId: 'a',
  examId: 'e',
  examCode: 'C',
  examName: 'Đề',
  attemptNumber: 1,
  status: 'SUBMITTED',
  startedAt: '2026-12-01T01:00:00Z',
  submittedAt: '2026-12-01T02:00:00Z',
  scoreVisible: true,
  totalScore: 8,
  maxScore: 10,
  percentage: 80,
  passed: true,
  pendingManualGrading: false,
  correctCount: 8,
  totalQuestion: 10,
  ...over,
});

describe('bảng điểm theo đề', () => {
  it('lượt được xem điểm, nộp trong tháng theo giờ Việt Nam, mỗi đề lấy lượt nộp gần nhất', () => {
    const rows = scoredExamsInMonth(
      [
        item({ attemptId: '1', submittedAt: '2026-12-02T00:00:00Z' }),
        item({ attemptId: '2', submittedAt: '2026-12-05T00:00:00Z' }),
        item({ attemptId: '3', examId: 'x', scoreVisible: false, percentage: null }),
        item({ attemptId: '4', examId: 'y', submittedAt: '2026-11-30T18:00:00Z' }), // 01/12 giờ Việt Nam
        item({ attemptId: '5', examId: 'z', submittedAt: '2026-11-30T10:00:00Z' }),
      ],
      '2026-12',
    );
    expect(rows.map((r) => r.attemptId)).toEqual(['2', '4']);
  });

  it('đề ẩn điểm, chờ chấm, đang làm không xuất hiện dù server có trả điểm', () => {
    const rows = scoredExamsInMonth(
      [
        item({ attemptId: 'hidden', examId: '1', scoreVisible: false }),
        item({ attemptId: 'pending', examId: '2', scoreVisible: false, percentage: null, pendingManualGrading: true }),
        item({ attemptId: 'doing', examId: '3', status: 'IN_PROGRESS', submittedAt: null }),
      ],
      '2026-12',
    );
    expect(rows).toEqual([]);
    expect(score10(item({ scoreVisible: false, percentage: 90 }))).toBeNull();
  });

  it('thang 10, tối đa 2 chữ số thập phân', () => {
    expect(score10(item({ percentage: 82.5 }))).toBe(8.25);
    expect(toTen(66.6667)).toBe(6.67);
  });
});

describe('chọn tháng và lớp', () => {
  it('24 tháng gần nhất, qua năm; tháng tính theo giờ Việt Nam', () => {
    const months = recentMonths('2027-02');
    expect(months).toHaveLength(24);
    expect(months.slice(0, 3)).toEqual(['2027-02', '2027-01', '2026-12']);
    expect(months.at(-1)).toBe('2025-03');
    expect(vnMonth('2026-11-30T17:00:00Z')).toBe('2026-12');
    expect(vnMonth('2026-11-30T16:59:59Z')).toBe('2026-11');
  });

  it('không sang được tháng sau tháng hiện tại hay trước tháng cũ nhất', () => {
    const months = recentMonths('2027-02', 3);
    expect(stepMonth(months, '2027-02', 1)).toBeNull();
    expect(stepMonth(months, '2027-02', -1)).toBe('2027-01');
    expect(stepMonth(months, '2027-01', 1)).toBe('2027-02');
    expect(stepMonth(months, '2026-12', -1)).toBeNull();
  });

  it('giữ lớp đã chọn; chưa chọn hoặc không còn học thì lấy lớp đầu', () => {
    const classes = [{ id: 'a' }, { id: 'b' }] as MyClassroom[];
    expect(selectClassroom(classes, 'b')?.id).toBe('b');
    expect(selectClassroom(classes, null)?.id).toBe('a');
    expect(selectClassroom(classes, 'gone')?.id).toBe('a');
    expect(selectClassroom([], 'a')).toBeUndefined();
  });
});

describe('nhật ký', () => {
  it('buổi mới nhất trước, hiện sẵn 4 buổi, không đổi mảng gốc', () => {
    const items = ['2026-12-01', '2026-12-15', '2026-12-08'].map((sessionDate) => ({ sessionDate }) as AttendanceHistoryItem);
    expect(sortSessions(items).map((s) => s.sessionDate)).toEqual(['2026-12-15', '2026-12-08', '2026-12-01']);
    expect(items[0].sessionDate).toBe('2026-12-01');
    expect(DIARY_PREVIEW).toBe(4);
  });

  it('thứ của ngày học không phụ thuộc múi giờ của máy', () => {
    expect(weekdayOf('2026-12-28')).toBe(1);
    expect(weekdayOf('2026-12-27')).toBe(0);
  });
});

it('tên chuyên đề con bỏ phần lặp tên cha', () => {
  expect(shortCategoryName({ categoryName: 'Toán 12 - Xác suất', parentName: 'Toán 12' })).toBe('Xác suất');
  expect(shortCategoryName({ categoryName: 'Hình học', parentName: 'Toán 12' })).toBe('Hình học');
  expect(shortCategoryName({ categoryName: 'Toán 12', parentName: null })).toBe('Toán 12');
  expect(shortCategoryName({ categoryName: null, parentName: null })).toBeNull();
});
