import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { StaleBanner } from '@/components/banner';
import { Button } from '@/components/button';
import { cardStyle, Meta } from '@/components/card';
import { ExamCard } from '@/components/exam-card';
import { FilterChips } from '@/components/filter-chips';
import { SkeletonCards } from '@/components/skeleton-cards';
import { StateView } from '@/components/state-view';
import { useLayout } from '@/components/use-layout';
import { colors, maxWidth, spacing, touchSize, typography } from '@/lib/theme';
import { type AssignedFilter, assignedState, countAssigned, filterAssigned } from '@/lib/exam-logic';
import { openAttemptScreen } from '@/lib/open-attempt';
import type { useAssignedExams } from './queries';
import { SearchBox } from './search-box';

const FILTERS: AssignedFilter[] = ['ALL', 'ACTION', 'DONE', 'OVERDUE'];

interface AssignedExamsProps {
  /** Truyền từ ngoài vào để số đề trên nút đoạn và danh sách dùng cùng một lần tải. */
  query: ReturnType<typeof useAssignedExams>;
  onOpen: (examId: string) => void;
}

/** Đoạn "Được giao": tải đủ mọi đề rồi lọc, tìm và đếm tại máy. */
export function AssignedExams({ query, onOpen }: AssignedExamsProps) {
  const { t } = useTranslation();
  const { wide, columns, gutter } = useLayout();
  const [filter, setFilter] = useState<AssignedFilter>('ALL');
  const [keyword, setKeyword] = useState('');

  const items = query.data?.items ?? [];
  const doing = items.filter((exam) => assignedState(exam) === 'DOING');
  const counts = query.data ? countAssigned(items) : null;
  const retry = () => void query.refetch();

  const header = (
    <View style={styles.header}>
      {query.data && query.isError && !query.isFetching ? <StaleBanner error={query.error} onRetry={retry} /> : null}
      {doing.length > 0 ? (
        <View style={styles.doing}>
          <Text accessibilityRole="header" style={styles.doingTitle}>
            {t('exam.doing')}
          </Text>
          <Text style={styles.doingName}>{doing[0].name}</Text>
          {doing[0].kind === 'PRACTICE' && doing[0].inProgressAttemptId ? (
            <Button title={t('exam.continue')} onPress={() => openAttemptScreen(doing[0].inProgressAttemptId!)} />
          ) : (
            <Button title={t('exam.view')} onPress={() => onOpen(doing[0].examId)} />
          )}
          {doing.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              style={styles.more}
              onPress={() => {
                setFilter('ACTION');
                setKeyword('');
              }}>
              <Text style={styles.moreText}>{t('exam.moreDoing', { count: doing.length - 1 })}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <View style={[styles.tools, wide && styles.toolsWide]}>
        <View style={wide && styles.search}>
          <SearchBox value={keyword} onChange={setKeyword} placeholder={t('exam.searchAssigned')} />
        </View>
        <View style={wide && styles.chips}>
          <FilterChips
            options={FILTERS.map((value) => ({
              value,
              label: counts ? `${t(`examFilter.${value}`)} ${counts[value]}` : t(`examFilter.${value}`),
            }))}
            value={filter}
            onChange={setFilter}
          />
        </View>
      </View>
      {query.data?.truncated ? <Meta>{t('exam.truncated')}</Meta> : null}
    </View>
  );

  const empty = query.isPending ? (
    <SkeletonCards />
  ) : !query.data ? (
    <StateView error={query.error} onRetry={retry} />
  ) : items.length === 0 ? (
    <StateView message={t('exam.emptyAssigned')} />
  ) : (
    <StateView
      message={t('exam.noMatch')}
      action={{
        label: t('common.viewAll'),
        onPress: () => {
          setFilter('ALL');
          setKeyword('');
        },
      }}
    />
  );

  return (
    <FlatList
      // FlatList không đổi được số cột khi đang hiện
      key={columns}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? styles.row : undefined}
      data={filterAssigned(items, filter, keyword)}
      keyExtractor={(exam) => exam.examId}
      renderItem={({ item }) => (
        <View style={{ flex: 1 / columns }}>
          <ExamCard exam={item} onOpen={onOpen} />
        </View>
      )}
      contentContainerStyle={[styles.content, { padding: gutter }]}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={retry} />}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', gap: spacing.md },
  header: { gap: spacing.md },
  row: { gap: spacing.md },
  doing: { ...cardStyle, borderColor: colors.warningStrong },
  doingTitle: { ...typography.label, color: colors.warningStrong, fontWeight: '700' },
  doingName: { ...typography.title, color: colors.text },
  more: { minHeight: touchSize, justifyContent: 'center', alignItems: 'center' },
  moreText: { ...typography.body, color: colors.primaryStrong, fontWeight: '600' },
  tools: { gap: spacing.md },
  // Cùng một hàng từ 600: chip không đủ chỗ thì cuộn ngang
  toolsWide: { flexDirection: 'row', alignItems: 'center' },
  search: { flex: 2, minWidth: 0 },
  chips: { flex: 3, minWidth: 0 },
});
