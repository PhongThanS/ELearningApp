import { infiniteQueryOptions, useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { request } from './client';
import type { Paged } from './types';

const PAGE_SIZE = 20;

/** Tham số lọc của một danh sách; giá trị rỗng không gửi lên server và không tạo khóa cache riêng. */
export type PageFilters = Record<string, string | number | boolean | undefined>;

export function pagedQueryOptions<T>(url: string, filters: PageFilters = {}) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''));
  return infiniteQueryOptions({
    queryKey: [url, 'paged', params],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      request<Paged<T>>({ url, params: { ...params, page: pageParam, pageSize: PAGE_SIZE }, signal }),
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });
}

/** Danh sách phân trang phía server. Mỗi bộ lọc có dữ liệu riêng; lỗi ở trang sau không làm mất các dòng đã tải. */
export function usePagedQuery<T>(url: string, filters: PageFilters | undefined, keyOf: (item: T) => string) {
  const query = useInfiniteQuery(pagedQueryOptions<T>(url, filters));
  const { data } = query;
  const items = useMemo(() => uniqueBy(data?.pages.flatMap((page) => page.items) ?? [], keyOf), [data, keyOf]);
  const failed = query.isError && !query.isFetching;

  return {
    items,
    /** Đang tải lần đầu, chưa có gì để hiện. */
    isLoading: query.isPending,
    /** Lỗi khi chưa có dữ liệu nào: hiện lỗi thay cho cả danh sách. */
    loadError: data ? null : query.error,
    /** Có dữ liệu nhưng lần làm mới gần nhất lỗi: dữ liệu có thể đã cũ. */
    refreshError: data && failed && !query.isFetchNextPageError ? query.error : null,
    /** Tải trang tiếp theo bị lỗi: hiện ở cuối danh sách. */
    moreError: data && failed && query.isFetchNextPageError ? query.error : null,
    isLoadingMore: query.isFetchingNextPage,
    isRefreshing: query.isRefetching,
    refresh: () => void query.refetch(),
    /** Thử lại đúng phần bị lỗi. */
    retry: () => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch()),
    /** Gọi khi cuộn tới cuối; tự bỏ qua khi đang tải, đang lỗi hoặc đã hết trang. */
    loadMore: () => {
      if (query.hasNextPage && !query.isFetching && !query.isError) {
        void query.fetchNextPage();
      }
    },
  };
}

/**
 * Tải lần lượt các trang tới hết, hoặc tới maxPages (truncated = còn trang chưa tải).
 * Một trang lỗi thì cả lần tải lỗi, để màn hình không hiện danh sách thiếu.
 */
export async function loadAllPages<T>(
  load: (page: number) => Promise<Paged<T>>,
  keyOf: (item: T) => string,
  maxPages: number,
): Promise<{ items: T[]; truncated: boolean }> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const data = await load(page);
    items.push(...data.items);
    const more = page < data.totalPages && data.items.length > 0;
    if (!more || page >= maxPages) {
      return { items: uniqueBy(items, keyOf), truncated: more };
    }
  }
}

/** Dữ liệu đổi giữa hai lần tải có thể làm một dòng nằm ở cả hai trang: giữ dòng gặp trước. */
function uniqueBy<T>(items: T[], keyOf: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = keyOf(item);
    return seen.has(key) ? false : (seen.add(key), true);
  });
}
