import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { type PageFilters, usePagedQuery } from '@/lib/api/paging';
import { colors, maxWidth, spacing } from '@/lib/theme';
import { StaleBanner } from './banner';
import { Button } from './button';
import { SkeletonCards } from './skeleton-cards';
import { StateView } from './state-view';
import { useLayout } from './use-layout';

interface PagedListProps<T> {
  url: string;
  /** Tham số lọc gửi lên server; mỗi bộ lọc có dữ liệu riêng. */
  filters?: PageFilters;
  /** Khai báo ngoài component để danh sách không phải tính lại mỗi lần vẽ. */
  keyOf: (item: T) => string;
  renderItem: (item: T) => ReactElement;
  /** Phần đầu cuộn cùng danh sách (ô tìm, ghi chú); vẫn hiện khi đang tải, lỗi, rỗng. */
  header?: ReactElement | null;
  /** Câu và nút khi không có dòng nào. */
  empty: { message: string; action?: { label: string; onPress: () => void } };
  /** Tải lại thêm dữ liệu ngoài danh sách (phần đầu) khi kéo để làm mới. */
  onRefresh?: () => void;
}

/** Danh sách phân trang phía server, tải thêm khi cuộn tới cuối hoặc bấm "Tải thêm", kéo xuống để làm mới. */
export function PagedList<T>({ url, filters, keyOf, renderItem, header, empty, onRefresh }: PagedListProps<T>) {
  const { t } = useTranslation();
  const { columns, gutter } = useLayout();
  const list = usePagedQuery<T>(url, filters, keyOf);
  const refresh = () => {
    list.refresh();
    onRefresh?.();
  };

  return (
    <FlatList
      // FlatList không đổi được số cột khi đang hiện
      key={columns}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? styles.row : undefined}
      data={list.items}
      keyExtractor={keyOf}
      renderItem={({ item }) => <View style={{ flex: 1 / columns }}>{renderItem(item)}</View>}
      contentContainerStyle={[styles.content, { padding: gutter }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={list.isRefreshing} onRefresh={refresh} />}
      onEndReachedThreshold={0.4}
      onEndReached={list.loadMore}
      ListHeaderComponent={
        // Không có gì thì không dựng khung rỗng, tránh thừa một khoảng ở đầu danh sách
        header || list.refreshError ? (
          <View style={styles.header}>
            {header}
            {list.refreshError ? <StaleBanner error={list.refreshError} onRetry={list.retry} /> : null}
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        list.isLoading ? (
          <SkeletonCards />
        ) : list.loadError ? (
          <StateView error={list.loadError} onRetry={list.retry} />
        ) : (
          <StateView message={empty.message} action={empty.action} />
        )
      }
      ListFooterComponent={
        list.footer === 'error' ? (
          <StateView error={list.moreError} onRetry={list.retry} />
        ) : list.footer === 'loading' ? (
          <ActivityIndicator color={colors.primary} accessibilityLabel={t('common.loading')} />
        ) : list.footer === 'more' ? (
          <Button title={t('common.loadMore')} onPress={list.loadMore} variant="outline" />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', gap: spacing.md },
  header: { gap: spacing.md },
  row: { gap: spacing.md },
});
