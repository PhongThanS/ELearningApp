import { useQuery } from '@tanstack/react-query';

import { request } from '@/lib/api/client';
import type { MyClassroom } from '@/lib/api/types';

/** Các lớp đang học. API trả tối đa 100 lớp, không phân trang. */
export function useMyClassrooms() {
  return useQuery({
    queryKey: ['/student/classes'],
    queryFn: ({ signal }) => request<MyClassroom[]>({ url: '/student/classes', signal }),
  });
}
