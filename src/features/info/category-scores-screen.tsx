import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { StaleBanner } from '@/components/banner';
import { cardStyle, Meta } from '@/components/card';
import { EvaluationBadge } from '@/components/evaluation-badge';
import { SkeletonCards } from '@/components/skeleton-cards';
import { StateView } from '@/components/state-view';
import { useLayout } from '@/components/use-layout';
import { evaluateScore } from '@/lib/attempt-logic';
import type { StudentCategoryScore } from '@/lib/api/types';
import { formatScore } from '@/lib/format';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { shortCategoryName, toTen } from './portal-logic';
import { useCategoryScores } from './queries';

export function CategoryScoresScreen() {
  const { t } = useTranslation();
  const { columns, gutter } = useLayout();
  const query = useCategoryScores();
  const retry = () => void query.refetch();

  return (
    <FlatList
      // FlatList không đổi được số cột khi đang hiện
      key={columns}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? styles.row : undefined}
      data={query.data ?? []}
      keyExtractor={(item) => item.categoryId ?? 'none'}
      renderItem={({ item }) => (
        <View style={{ flex: 1 / columns }}>
          <CategoryCard row={item} t={t} />
        </View>
      )}
      contentContainerStyle={[styles.content, { padding: gutter }]}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={retry} />}
      ListHeaderComponent={
        <View style={styles.header}>
          {query.data && query.isError && !query.isFetching ? <StaleBanner error={query.error} onRetry={retry} /> : null}
          <Meta>{t('categoryScores.note')}</Meta>
        </View>
      }
      ListEmptyComponent={
        query.isPending ? (
          <SkeletonCards />
        ) : !query.data ? (
          <StateView error={query.error} onRetry={retry} />
        ) : (
          <StateView message={t('categoryScores.empty')} />
        )
      }
    />
  );
}

function CategoryCard({ row, t }: { row: StudentCategoryScore; t: TFunction }) {
  const score = (key: 'categoryScores.average' | 'categoryScores.best', percentage: number) => {
    const value = toTen(percentage);
    return (
      <View style={styles.score}>
        <Text style={styles.scoreText}>{t(key, { score: formatScore(value) })}</Text>
        <EvaluationBadge evaluation={evaluateScore(value)} />
      </View>
    );
  };
  return (
    <View style={styles.card}>
      {row.parentName ? <Meta>{row.parentName}</Meta> : null}
      <View style={styles.score}>
        <Text accessibilityRole="header" style={styles.name}>
          {shortCategoryName(row) ?? t('categoryScores.uncategorized')}
        </Text>
        <Meta>{t('categoryScores.examCount', { count: row.examCount })}</Meta>
      </View>
      {score('categoryScores.average', row.averagePercentage)}
      {score('categoryScores.best', row.bestPercentage)}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', gap: spacing.md },
  header: { gap: spacing.md },
  row: { gap: spacing.md },
  card: { ...cardStyle, flexGrow: 1 },
  name: { ...typography.title, color: colors.text, flexShrink: 1 },
  score: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  scoreText: { ...typography.body, color: colors.text, fontVariant: ['tabular-nums'] },
});
