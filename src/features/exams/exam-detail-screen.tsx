import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text } from 'react-native';

import { Card, Meta } from '@/components/card';
import { StateView } from '@/components/state-view';
import { request } from '@/lib/api/client';
import type { StudentExamDetail } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { colors, spacing } from '@/lib/theme';
import { AttemptScore } from './attempt-score';

export function ExamDetailScreen() {
  const { t } = useTranslation();
  const { examId } = useLocalSearchParams<{ examId: string }>();
  const query = useQuery({
    queryKey: ['/student/exams', examId],
    queryFn: ({ signal }) =>
      request<StudentExamDetail>({ url: `/student/exams/${encodeURIComponent(examId)}`, signal }),
  });

  if (query.isPending) {
    return <StateView loading />;
  }
  if (!query.data) {
    return <StateView error={query.error} onRetry={() => void query.refetch()} />;
  }

  const exam = query.data;
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />}>
      <Card title={exam.name}>
        <Meta>
          {t('exam.duration', { count: exam.durationMinutes })} · {t('exam.questions', { count: exam.questionCount })}
        </Meta>
        <Meta>{t('exam.attempts', { used: exam.usedAttempts, max: exam.maxAttempts })}</Meta>
        {exam.startAt ? <Meta>{t('exam.openFrom', { time: formatDateTime(exam.startAt) })}</Meta> : null}
        {exam.endAt ? <Meta>{t('exam.openUntil', { time: formatDateTime(exam.endAt) })}</Meta> : null}
        <Meta tone="primary">{t(`availability.${exam.availability}`)}</Meta>
        {exam.description ? <Text style={styles.text}>{exam.description}</Text> : null}
      </Card>

      {exam.instructions ? (
        <Card title={t('exam.instructions')}>
          <Text style={styles.text}>{exam.instructions}</Text>
        </Card>
      ) : null}

      <Text style={styles.note}>{t('exam.takeOnWeb')}</Text>

      {exam.attempts.length > 0 ? <Text style={styles.heading}>{t('exam.myAttempts')}</Text> : null}
      {exam.attempts.map((attempt) => (
        <Card key={attempt.attemptId} title={t('exam.attemptNumber', { number: attempt.attemptNumber })}>
          <AttemptScore attempt={attempt} />
        </Card>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  text: { color: colors.text },
  note: { color: colors.muted, textAlign: 'center' },
  heading: { color: colors.text, fontSize: 18, fontWeight: '700' },
});
