import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Banner, StaleBanner } from '@/components/banner';
import { Card, Meta } from '@/components/card';
import { SkeletonCards } from '@/components/skeleton-cards';
import { StateView } from '@/components/state-view';
import { useLayout } from '@/components/use-layout';
import { request } from '@/lib/api/client';
import type { MyClassroom } from '@/lib/api/types';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';

/** Tab Thông tin. Điểm tháng và điểm danh sẽ làm ở giai đoạn sau; hiện chỉ có lớp đang học. */
export function InfoScreen() {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const classes = useQuery({
    queryKey: ['/student/classes'],
    queryFn: ({ signal }) => request<MyClassroom[]>({ url: '/student/classes', signal }),
  });
  const retry = () => void classes.refetch();

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { padding: gutter }]}
      refreshControl={<RefreshControl refreshing={classes.isRefetching} onRefresh={retry} />}>
      <Banner tone="neutral" message={t('info.onWeb')} />

      <Text accessibilityRole="header" style={styles.heading}>
        {t('info.classes')}
      </Text>
      {classes.data && classes.isError && !classes.isFetching ? <StaleBanner onRetry={retry} /> : null}
      {classes.isPending ? (
        <SkeletonCards count={2} />
      ) : !classes.data ? (
        <StateView error={classes.error} onRetry={retry} />
      ) : classes.data.length === 0 ? (
        <StateView message={t('info.noClass')} />
      ) : (
        <View style={styles.list}>
          {classes.data.map((item) => (
            <Card key={item.id} title={item.name}>
              <Meta>{[item.code, item.schoolYear].filter(Boolean).join(' · ')}</Meta>
            </Card>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', gap: spacing.md },
  heading: { ...typography.title, color: colors.text },
  list: { gap: spacing.md },
});
