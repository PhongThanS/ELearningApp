import { useInfiniteQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet } from 'react-native';

import { request } from '@/lib/api/client';
import type { Paged } from '@/lib/api/types';
import { colors, spacing } from '@/lib/theme';
import { StateView } from './state-view';

const PAGE_SIZE = 20;

interface PagedListProps<T> {
  url: string;
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactElement;
}

/** Danh sách phân trang phía server, tải thêm khi cuộn tới cuối, kéo xuống để làm mới. */
export function PagedList<T>({ url, keyOf, renderItem }: PagedListProps<T>) {
  const query = useInfiniteQuery({
    queryKey: [url],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) =>
      request<Paged<T>>({ url, params: { page: pageParam, pageSize: PAGE_SIZE }, signal }),
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
  });

  if (query.isPending) {
    return <StateView loading />;
  }
  if (query.isError && !query.data) {
    return <StateView error={query.error} onRetry={() => void query.refetch()} />;
  }

  return (
    <FlatList
      data={query.data.pages.flatMap((p) => p.items)}
      keyExtractor={keyOf}
      renderItem={({ item }) => renderItem(item)}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={query.isRefetching && !query.isFetchingNextPage}
          onRefresh={() => void query.refetch()}
        />
      }
      onEndReachedThreshold={0.4}
      onEndReached={() => {
        if (query.hasNextPage && !query.isFetching && !query.isError) {
          void query.fetchNextPage();
        }
      }}
      ListEmptyComponent={<StateView />}
      ListFooterComponent={
        query.isError ? (
          <StateView error={query.error} onRetry={() => void query.refetch()} />
        ) : query.isFetchingNextPage ? (
          <ActivityIndicator color={colors.primary} />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: spacing.lg, gap: spacing.md },
});
