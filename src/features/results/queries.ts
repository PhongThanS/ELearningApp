import { useQuery } from '@tanstack/react-query';

import { request } from '@/lib/api/client';
import type { StudentResult } from '@/lib/api/types';

export function loadResult(attemptId: string, signal?: AbortSignal) {
  return request<StudentResult>({ url: `/student/attempts/${encodeURIComponent(attemptId)}/result`, signal });
}

/** Màn Kết quả và Xem lại dùng chung một lần tải. */
export function useResult(attemptId: string) {
  return useQuery({
    queryKey: ['/student/attempts/result', attemptId],
    queryFn: ({ signal }) => loadResult(attemptId, signal),
  });
}
