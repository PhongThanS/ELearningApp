import { useQuery } from '@tanstack/react-query';

import { request } from '@/lib/api/client';
import { loadAllPages } from '@/lib/api/paging';
import type {
  AttendanceStudentHistory,
  Paged,
  StudentCategoryScore,
  StudentHistoryItem,
  StudentMonthSummary,
} from '@/lib/api/types';

const PAGE_SIZE = 100;

/** Điểm tháng, hạng và top 3 của một lớp. */
export function useMonthSummary(classId: string, month: string) {
  return useQuery({
    queryKey: ['/student/classes/month-summary', classId, month],
    queryFn: ({ signal }) =>
      request<StudentMonthSummary>({
        url: `/student/classes/${encodeURIComponent(classId)}/month-summary`,
        params: { month },
        signal,
      }),
    enabled: classId !== '',
  });
}

export function useAttendanceHistory(classId: string, month: string) {
  return useQuery({
    queryKey: ['/student/attendance', classId, month],
    queryFn: ({ signal }) =>
      request<AttendanceStudentHistory>({
        url: `/student/attendance/classes/${encodeURIComponent(classId)}/history`,
        params: { month },
        signal,
      }),
    enabled: classId !== '',
  });
}

/**
 * Mọi lượt thi nộp trong tháng, tải đủ mọi trang như web. Không lọc theo loại đề: bảng điểm có cả đề luyện.
 * Một trang lỗi thì cả lần tải lỗi, để không hiện bảng thiếu.
 */
export async function loadMonthHistory(month: string, signal?: AbortSignal): Promise<StudentHistoryItem[]> {
  const { items } = await loadAllPages(
    (page) =>
      request<Paged<StudentHistoryItem>>({ url: '/student/history', params: { month, page, pageSize: PAGE_SIZE }, signal }),
    (item) => item.attemptId,
    Number.POSITIVE_INFINITY,
  );
  return items;
}

export function useMonthHistory(month: string) {
  return useQuery({
    queryKey: ['/student/history', 'month', month],
    queryFn: ({ signal }) => loadMonthHistory(month, signal),
  });
}

export function useCategoryScores() {
  return useQuery({
    queryKey: ['/student/category-scores'],
    queryFn: ({ signal }) => request<StudentCategoryScore[]>({ url: '/student/category-scores', signal }),
  });
}
