import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { StaleBanner } from '@/components/banner';
import { cardStyle, Meta } from '@/components/card';
import { Icon } from '@/components/icon';
import { SkeletonCards } from '@/components/skeleton-cards';
import { StateView } from '@/components/state-view';
import { useLayout } from '@/components/use-layout';
import { colors, maxWidth, spacing, touchSize, typography } from '@/lib/theme';
import { classSummary } from './class-summary';
import { useMyClassrooms } from './queries';

export function ClassListScreen() {
  const { t } = useTranslation();
  const { columns, gutter } = useLayout();
  const query = useMyClassrooms();
  const retry = () => void query.refetch();

  // Một lớp thì bỏ qua danh sách. Redirect thay màn này nên nút quay lại về thẳng trang trước
  if (query.data?.length === 1) {
    return <Redirect href={{ pathname: '/classes/[classId]', params: { classId: query.data[0].id } }} />;
  }

  return (
    <FlatList
      // FlatList không đổi được số cột khi đang hiện
      key={columns}
      numColumns={columns}
      columnWrapperStyle={columns > 1 ? styles.row : undefined}
      data={query.data ?? []}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => (
        <View style={{ flex: 1 / columns }}>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/classes/[classId]', params: { classId: item.id } })}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
            <View style={styles.titleRow}>
              <Text style={styles.name}>{item.name}</Text>
              <Icon name="next" size={24} />
            </View>
            <Meta>{classSummary(item, t)}</Meta>
            <Meta>
              {[t('classes.students', { count: item.studentCount }), t('classes.exams', { count: item.examCount })].join(' · ')}
            </Meta>
          </Pressable>
        </View>
      )}
      contentContainerStyle={[styles.content, { padding: gutter }]}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={retry} />}
      ListHeaderComponent={query.data && query.isError && !query.isFetching ? <StaleBanner error={query.error} onRetry={retry} /> : undefined}
      ListEmptyComponent={
        query.isPending ? (
          <SkeletonCards count={2} />
        ) : !query.data ? (
          <StateView error={query.error} onRetry={retry} />
        ) : (
          <StateView message={t('classes.empty')} />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', gap: spacing.md },
  row: { gap: spacing.md },
  card: { ...cardStyle, flexGrow: 1 },
  pressed: { opacity: 0.7 },
  titleRow: { minHeight: touchSize, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { ...typography.title, color: colors.text, flex: 1 },
});
