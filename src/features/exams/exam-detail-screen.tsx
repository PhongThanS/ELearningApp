import { router, useLocalSearchParams } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttemptScore } from '@/components/attempt-score';
import { Banner, StaleBanner } from '@/components/banner';
import { Button } from '@/components/button';
import { Card, Meta } from '@/components/card';
import { LinkCard } from '@/components/link-card';
import { RichContent } from '@/components/rich-content/rich-content';
import { StateView } from '@/components/state-view';
import { StatusBadge, type Tone } from '@/components/status-badge';
import { useLayout } from '@/components/use-layout';
import { toApiError } from '@/lib/api/client';
import type { ExamAvailability, StudentExamDetail } from '@/lib/api/types';
import { canOpenResult } from '@/lib/attempt-logic';
import { formatDateTime, formatScore } from '@/lib/format';
import { openAttemptScreen } from '@/lib/open-attempt';
import { openResult } from '@/lib/open-result';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { examAction, hasUnlimitedAttempts, isUntimed, shortTimeMinutes } from '@/lib/exam-logic';
import { useStudentExam } from './queries';
import { StartButton } from './start-button';

const availabilityTones: Record<ExamAvailability, Tone> = {
  NOT_STARTED: 'neutral',
  AVAILABLE: 'success',
  IN_PROGRESS: 'warning',
  NO_ATTEMPTS_LEFT: 'neutral',
  ENDED: 'danger',
  CLOSED: 'danger',
};

export function ExamDetailScreen() {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const { width } = useWindowDimensions();
  const { examId } = useLocalSearchParams<{ examId: string }>();
  const query = useStudentExam(examId);
  const retry = () => void query.refetch();

  // Đề bị gỡ khỏi học sinh: bỏ cả dữ liệu đã tải trước đó
  if (query.error && toApiError(query.error).status === 404) {
    return (
      <StateView
        message={t('exam.notFound')}
        action={{ label: t('exam.backToList'), onPress: () => router.dismissTo('/') }}
      />
    );
  }
  if (query.isPending) {
    return <StateView loading />;
  }
  if (!query.data) {
    return <StateView error={query.error} onRetry={retry} />;
  }

  const exam = query.data;
  const action = examAction(exam);
  const practice = exam.kind === 'PRACTICE';
  const shortTime = shortTimeMinutes(exam);
  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { padding: gutter }]}
        refreshControl={<RefreshControl refreshing={query.isRefetching} onRefresh={retry} />}>
        {query.isError && !query.isFetching ? <StaleBanner error={query.error} onRetry={retry} /> : null}

        <Text accessibilityRole="header" style={styles.name}>
          {exam.name}
        </Text>
        <View style={styles.badges}>
          <StatusBadge tone={availabilityTones[exam.availability]} label={t(`availability.${exam.availability}`)} />
          <Meta>{t(`examKind.${exam.kind}`)}</Meta>
        </View>
        {exam.description ? <Text style={styles.text}>{exam.description}</Text> : null}

        <Card>
          {facts(exam, t).map(([label, value]) => (
            <View key={label} style={styles.fact}>
              <Text style={styles.factLabel}>{label}</Text>
              <Text style={styles.factValue}>{value}</Text>
            </View>
          ))}
        </Card>

        {shortTime !== null && exam.endAt ? (
          <Banner message={t('exam.shortTime', { time: formatDateTime(exam.endAt), count: shortTime })} />
        ) : null}

        {exam.instructions ? (
          <Card title={t('exam.instructions')}>
            {/* Bề rộng trong thẻ: trừ lề trang, lề và viền của thẻ */}
            <RichContent content={exam.instructions} width={Math.min(width, maxWidth.reading) - gutter * 2 - spacing.lg * 2 - 2} />
          </Card>
        ) : null}

        {action.kind === 'NOTICE' || !practice ? null : <Banner tone="neutral" message={t('exam.leaveNote')} />}

        {exam.attempts.length > 0 ? (
          <Text accessibilityRole="header" style={styles.heading}>
            {t('exam.myAttempts')}
          </Text>
        ) : null}
        {exam.attempts.map((attempt) => (
          <LinkCard
            key={attempt.attemptId}
            onPress={
              canOpenResult(attempt.status)
                ? () => openResult(attempt.attemptId)
                : practice && attempt.status === 'IN_PROGRESS'
                  ? () => openAttemptScreen(attempt.attemptId)
                  : undefined
            }>
            <Meta tone="text">
              {t('exam.attemptNumber', { number: attempt.attemptNumber })} ·{' '}
              {formatDateTime(attempt.submittedAt ?? attempt.startedAt)}
              {attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED'
                ? ` · ${t(`attemptStatus.${attempt.status}`)}`
                : ''}
            </Meta>
            <AttemptScore attempt={attempt} practice={practice} />
          </LinkCard>
        ))}
      </ScrollView>

      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.footer}>
        {action.kind === 'NOTICE' ? (
          <Text style={styles.notice}>
            {action.notice === 'NOT_STARTED' && exam.startAt
              ? t('examNotice.OPENS_AT', { time: formatDateTime(exam.startAt) })
              : t(`examNotice.${action.notice}`)}
          </Text>
        ) : (
          <View style={styles.action}>
            {action.kind === 'CONTINUE' ? (
              <Button title={t('exam.continue')} onPress={() => openAttemptScreen(action.attemptId)} />
            ) : (
              <StartButton examId={exam.examId} again={action.again} />
            )}
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

/** Các dòng "nhãn – giá trị". Đề không giới hạn không bao giờ hiện "0 phút" hay "n/0 lượt". */
function facts(exam: StudentExamDetail, t: TFunction): [string, string][] {
  const rows: [string, string][] = [
    [t('exam.time'), isUntimed(exam) ? t('exam.unlimited') : t('exam.duration', { count: exam.durationMinutes })],
    [
      t('exam.questionCount'),
      `${t('exam.questions', { count: exam.questionCount })} · ${t('exam.points', { score: formatScore(exam.maxScore) })}`,
    ],
  ];
  if (exam.passPercentage != null) {
    rows.push([t('exam.passScore'), `${formatScore(exam.passPercentage)}%`]);
  }
  rows.push([
    t('exam.attemptLimit'),
    hasUnlimitedAttempts(exam)
      ? t('exam.practiceAttempts', { count: exam.usedAttempts })
      : t('exam.usedAttempts', { used: exam.usedAttempts, max: exam.maxAttempts }),
  ]);
  const from = exam.startAt ? formatDateTime(exam.startAt) : null;
  const to = exam.endAt ? formatDateTime(exam.endAt) : null;
  if (from || to) {
    rows.push([
      t('exam.openPeriod'),
      from && to ? `${from} – ${to}` : from ? t('exam.openFrom', { time: from }) : t('exam.openUntil', { time: to }),
    ]);
  }
  return rows;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', gap: spacing.md },
  name: { ...typography.heading, color: colors.text },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  text: { ...typography.body, color: colors.text },
  // Cỡ chữ lớn: giá trị tự xuống dòng dưới nhãn
  fact: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: spacing.md },
  factLabel: { ...typography.label, color: colors.muted },
  factValue: { ...typography.label, color: colors.text, fontWeight: '600', flexShrink: 1 },
  heading: { ...typography.title, color: colors.text },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  notice: { ...typography.body, color: colors.text, textAlign: 'center', padding: spacing.lg },
  action: { width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', padding: spacing.lg },
});
