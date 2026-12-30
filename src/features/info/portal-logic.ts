import type { AttendanceHistoryItem, MyClassroom, StudentCategoryScore, StudentHistoryItem } from '@/lib/api/types';

// Chép từ web: features/student/studentPortalLogic.ts và features/attempts/CategoryScoreCard.tsx (repo ELearning).
// Đổi quy tắc ở web thì phải đổi ở đây.

const VN_OFFSET = 7 * 3_600_000;

/** Phần trăm → thang 10, tối đa 2 chữ số thập phân. */
export const toTen = (percentage: number) => Math.round(percentage * 10) / 100;

/** Điểm thang 10 của một lượt đã được xem điểm, null khi chưa được xem. */
export function score10(item: Pick<StudentHistoryItem, 'scoreVisible' | 'percentage'>): number | null {
  return item.scoreVisible && item.percentage != null ? toTen(item.percentage) : null;
}

/** Tháng (yyyy-MM) theo giờ Việt Nam của một thời điểm; mặc định là bây giờ. */
export function vnMonth(time: string | number = Date.now()): string {
  return new Date(new Date(time).getTime() + VN_OFFSET).toISOString().slice(0, 7);
}

/** Bảng điểm theo đề: các lượt đã nộp và được xem điểm, nộp trong tháng. Mỗi đề giữ lượt nộp gần nhất. */
export function scoredExamsInMonth(items: StudentHistoryItem[], month: string): StudentHistoryItem[] {
  const seen = new Set<string>();
  return [...items]
    .filter((item) => item.submittedAt && score10(item) != null && vnMonth(item.submittedAt) === month)
    .sort((a, b) => Date.parse(b.submittedAt!) - Date.parse(a.submittedAt!))
    .filter((item) => (seen.has(item.examId) ? false : (seen.add(item.examId), true)));
}

/** Số tháng chọn được ở trang Thông tin, tính cả tháng hiện tại. */
export const MONTHS = 24;

/** Các tháng gần nhất (yyyy-MM), mới nhất trước. */
export function recentMonths(current: string, count = MONTHS): string[] {
  const [year, month] = current.split('-').map(Number);
  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7),
  );
}

/** Tháng liền trước (step -1) hoặc liền sau (step 1) trong các tháng chọn được; null khi đã hết. */
export function stepMonth(months: string[], month: string, step: -1 | 1): string | null {
  const index = months.indexOf(month);
  return index < 0 ? null : (months[index - step] ?? null);
}

/** Lớp đang xem: lớp đã chọn nếu còn học, không thì lớp đầu tiên. */
export function selectClassroom(classes: MyClassroom[], pickedId: string | null): MyClassroom | undefined {
  return classes.find((item) => item.id === pickedId) ?? classes[0];
}

/** Số buổi hiện sẵn ở nhật ký. */
export const DIARY_PREVIEW = 4;

/** Buổi học mới nhất trước. */
export function sortSessions(items: AttendanceHistoryItem[]): AttendanceHistoryItem[] {
  return [...items].sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
}

/** Thứ của ngày học (yyyy-MM-dd): 0 = Chủ Nhật. */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Tên chuyên đề con bỏ phần lặp tên cha: "Toán 12 - Xác suất" dưới "Toán 12" hiện "Xác suất". */
export function shortCategoryName(row: Pick<StudentCategoryScore, 'categoryName' | 'parentName'>): string | null {
  const prefix = `${row.parentName} - `;
  const name = row.categoryName;
  return name && row.parentName && name.startsWith(prefix) ? name.slice(prefix.length) : name;
}
