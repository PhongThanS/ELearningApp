import { useQuery } from '@tanstack/react-query';

import { request } from '@/lib/api/client';
import { loadAllPages } from '@/lib/api/paging';
import type { Paged, StudentExamDetail, StudentExamItem } from '@/lib/api/types';
import { sortAssigned } from '@/lib/exam-logic';

const URL = '/student/exams';
const PAGE_SIZE = 100;
/** Tải tối đa 1.000 đề như bản web; nhiều hơn thì `truncated` = true. */
const MAX_PAGES = 10;

export async function loadAssignedExams(signal?: AbortSignal) {
  const { items, truncated } = await loadAllPages(
    (page) =>
      request<Paged<StudentExamItem>>({ url: URL, params: { assigned: true, page, pageSize: PAGE_SIZE }, signal }),
    (exam) => exam.examId,
    MAX_PAGES,
  );
  return { items: sortAssigned(items), truncated };
}

/** Mọi đề được giao, đề giao sau nằm trên. Phải tải đủ các trang vì API không lọc và đếm theo trạng thái. */
export function useAssignedExams() {
  return useQuery({ queryKey: [URL, 'assigned'], queryFn: ({ signal }) => loadAssignedExams(signal) });
}

export function useStudentExam(examId: string) {
  return useQuery({
    queryKey: [URL, 'detail', examId],
    queryFn: ({ signal }) => request<StudentExamDetail>({ url: `${URL}/${encodeURIComponent(examId)}`, signal }),
  });
}
