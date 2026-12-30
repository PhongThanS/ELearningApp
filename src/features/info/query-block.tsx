import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { StaleBanner } from '@/components/banner';
import { SkeletonCards } from '@/components/skeleton-cards';
import { StateView } from '@/components/state-view';
import { spacing } from '@/lib/theme';

interface QueryBlockProps<T> {
  query: UseQueryResult<T>;
  /** Số khung xám khi tải lần đầu. */
  skeleton?: number;
  children: (data: T) => ReactNode;
}

/** Một khối của trang: tải, lỗi và "Thử lại" riêng, không che các khối khác. */
export function QueryBlock<T>({ query, skeleton = 1, children }: QueryBlockProps<T>) {
  const retry = () => void query.refetch();
  if (query.isPending) {
    return <SkeletonCards count={skeleton} />;
  }
  if (query.data === undefined) {
    return (
      <View>
        <StateView error={query.error} onRetry={retry} />
      </View>
    );
  }
  return (
    <View style={styles.block}>
      {query.isError && !query.isFetching ? <StaleBanner error={query.error} onRetry={retry} /> : null}
      {children(query.data)}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
});
