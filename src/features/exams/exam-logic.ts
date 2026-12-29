import type { StudentExamBase, StudentExamItem } from '@/lib/api/types';

// Chép từ web: features/student/studentPortalLogic.ts (repo ELearning). Đổi quy tắc ở web thì phải đổi ở đây.

export type AssignedState = 'DOING' | 'TODO' | 'UPCOMING' | 'OVERDUE' | 'DONE';

/**
 * Trạng thái một đề. Đã nộp tính cả lượt trên phiên bản cũ của đề (latestAttemptId): phát hành phiên bản mới không
 * biến bài đã nộp thành "Chưa làm". Lượt bị hủy không nằm trong hai trường này.
 */
export function assignedState(exam: StudentExamItem): AssignedState {
  if (exam.inProgressAttemptId) return 'DOING';
  if (exam.usedAttempts > 0 || exam.latestAttemptId) return 'DONE';
  if (exam.availability === 'ENDED' || exam.availability === 'CLOSED') return 'OVERDUE';
  if (exam.availability === 'NOT_STARTED') return 'UPCOMING';
  return 'TODO';
}

/** "Cần làm" = Chưa làm + Đang làm. */
export function needsAction(exam: StudentExamItem): boolean {
  const state = assignedState(exam);
  return state === 'TODO' || state === 'DOING';
}

export interface DueDisplay {
  /** DATE: hiện `endAt`; CLOSED: "Đã đóng"; NONE: "Không giới hạn". */
  kind: 'DATE' | 'CLOSED' | 'NONE';
  tone: 'warn' | 'over' | null;
}

/** Hạn nộp: cam khi còn phải làm, đỏ khi quá hạn; đề bị đóng tay trước hạn (hoặc không có hạn) là "Đã đóng". */
export function dueDisplay(exam: StudentExamItem, now = Date.now()): DueDisplay {
  const state = assignedState(exam);
  if (state === 'OVERDUE' && exam.availability === 'CLOSED' && (!exam.endAt || Date.parse(exam.endAt) > now)) {
    return { kind: 'CLOSED', tone: 'over' };
  }
  if (!exam.endAt) return { kind: 'NONE', tone: null };
  return { kind: 'DATE', tone: state === 'OVERDUE' ? 'over' : needsAction(exam) ? 'warn' : null };
}

/** Đề giao sau nằm trên đầu (D-86). Đề không có ngày giao xếp sau, giữ thứ tự API trả về. */
export function sortAssigned(exams: StudentExamItem[]): StudentExamItem[] {
  const time = (exam: StudentExamItem) => (exam.assignedAt ? Date.parse(exam.assignedAt) : 0);
  return [...exams].sort((a, b) => time(b) - time(a));
}

const searchText = (text: string) => text.normalize('NFC').toLocaleLowerCase('vi');

/** Khớp mã, tên đề hoặc tên chuyên đề; không phân biệt hoa thường và cách gõ dấu. */
export function matchesAssigned(exam: StudentExamItem, keyword: string): boolean {
  const key = searchText(keyword.trim());
  return !key || [exam.code, exam.name, exam.categoryName ?? ''].some((text) => searchText(text).includes(key));
}

export type AssignedFilter = 'ALL' | 'ACTION' | 'DONE' | 'OVERDUE';

/** Đề sắp mở chỉ có trong "Tất cả". */
function matchesFilter(exam: StudentExamItem, filter: AssignedFilter): boolean {
  if (filter === 'ALL') return true;
  return filter === 'ACTION' ? needsAction(exam) : assignedState(exam) === filter;
}

export function filterAssigned(exams: StudentExamItem[], filter: AssignedFilter, keyword: string): StudentExamItem[] {
  return exams.filter((exam) => matchesFilter(exam, filter) && matchesAssigned(exam, keyword));
}

/** Số trên từng bộ lọc, không tính theo ô tìm. */
export function countAssigned(exams: StudentExamItem[]): Record<AssignedFilter, number> {
  const count = (filter: AssignedFilter) => exams.filter((exam) => matchesFilter(exam, filter)).length;
  return { ALL: exams.length, ACTION: count('ACTION'), DONE: count('DONE'), OVERDUE: count('OVERDUE') };
}

// ----- Dùng chung cho danh sách và chi tiết đề -----

/** Không giới hạn thời gian: mọi đề luyện, và đề tính điểm không đặt giờ. Không được hiện "0 phút". */
export function isUntimed(exam: Pick<StudentExamBase, 'durationMinutes'>): boolean {
  return exam.durationMinutes === 0;
}

/** Đề luyện làm lại không giới hạn. Không được hiện "n/0 lượt". */
export function hasUnlimitedAttempts(exam: Pick<StudentExamBase, 'kind'>): boolean {
  return exam.kind === 'PRACTICE';
}

/** Câu ở đáy chi tiết đề. TAKE_ON_WEB: làm được hoặc đang làm dở, nhưng app chưa có màn làm bài. */
export type ExamNotice = 'TAKE_ON_WEB' | 'NOT_STARTED' | 'NO_ATTEMPTS_LEFT' | 'NOT_OPEN';

export function examNotice(exam: Pick<StudentExamBase, 'availability' | 'inProgressAttemptId'>): ExamNotice {
  if (exam.inProgressAttemptId) return 'TAKE_ON_WEB';
  switch (exam.availability) {
    case 'NOT_STARTED':
    case 'NO_ATTEMPTS_LEFT':
      return exam.availability;
    case 'ENDED':
    case 'CLOSED':
      return 'NOT_OPEN';
    default:
      return 'TAKE_ON_WEB';
  }
}

/**
 * Số phút còn lại tới giờ đóng khi ít hơn thời lượng của đề, null khi không cần cảnh báo. Tính theo giờ của máy nên chỉ
 * để báo "khoảng n phút"; giờ làm bài thật do server quyết định.
 */
export function shortTimeMinutes(exam: StudentExamBase, now = Date.now()): number | null {
  if (exam.availability !== 'AVAILABLE' || isUntimed(exam) || !exam.endAt) return null;
  const minutes = Math.max(0, Math.floor((Date.parse(exam.endAt) - now) / 60_000));
  return minutes < exam.durationMinutes ? minutes : null;
}
