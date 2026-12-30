import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner, StaleBanner } from '@/components/banner';
import { Button } from '@/components/button';
import { Card, Meta } from '@/components/card';
import { Icon } from '@/components/icon';
import { QuestionGrid } from '@/components/question-grid';
import { StatusBadge } from '@/components/status-badge';
import { useLayout } from '@/components/use-layout';
import { useStudentExam } from '@/features/exams/queries';
import type { StudentResult } from '@/lib/api/types';
import { formatDateTime, formatDuration, formatScore } from '@/lib/format';
import { colors, maxWidth, radiusPill, spacing, typography } from '@/lib/theme';
import { useResult } from './queries';
import { ResultGate } from './result-gate';
import { forcedReason, questionStatus, type ResultView, resultView, reviewQuestions } from './result-logic';

export function ResultScreen() {
  // notice, lost: màn làm bài truyền sang khi lượt vừa kết thúc
  const { attemptId, notice, lost } = useLocalSearchParams<{ attemptId: string; notice?: string; lost?: string }>();
  const query = useResult(attemptId);
  return (
    <ResultGate query={query}>
      {(result) => (
        <ResultContent
          result={result}
          notice={notice}
          lost={Number(lost) || 0}
          refreshing={query.isRefetching}
          staleError={query.isError && !query.isFetching ? query.error : null}
          onRefresh={() => void query.refetch()}
        />
      )}
    </ResultGate>
  );
}

/** "Làm lại" chỉ hiện với đề luyện còn mở; API kết quả không trả loại đề nên hỏi chi tiết đề. Lỗi thì không có nút. */
function AgainButton({ examId }: { examId: string }) {
  const { t } = useTranslation();
  const { data } = useStudentExam(examId);
  if (data?.kind !== 'PRACTICE' || data.availability !== 'AVAILABLE') {
    return null;
  }
  return (
    <Button
      title={t('exam.again')}
      variant="outline"
      onPress={() => router.push({ pathname: '/exams/[examId]', params: { examId } })}
    />
  );
}

function ResultContent({
  result,
  notice,
  lost,
  refreshing,
  staleError,
  onRefresh,
}: {
  result: StudentResult;
  notice: string | undefined;
  lost: number;
  refreshing: boolean;
  staleError: unknown;
  onRefresh: () => void;
}) {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const { width } = useWindowDimensions();
  const view = resultView(result);
  const questions = reviewQuestions(result);
  const openReview = (order?: number) =>
    router.push({
      pathname: '/results/[attemptId]/review',
      params: { attemptId: result.attemptId, ...(order === undefined ? {} : { q: String(order) }) },
    });

  const reason = forcedReason(result);
  const status = [
    `${t(`attemptStatus.${result.status}`)}${reason ? ` (${t(`result.reason.${reason}`)})` : ''}`,
    result.submittedAt ? formatDateTime(result.submittedAt) : null,
    t('exam.attemptNumber', { number: result.attemptNumber }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.screen}>
      <ScrollView
        contentContainerStyle={[styles.content, { padding: gutter }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
        {staleError ? <StaleBanner error={staleError} onRetry={onRefresh} /> : null}
        {notice === 'submitted' ? <StatusBadge icon="check" tone="success" label={t('result.submitted')} /> : null}
        {notice === 'ended' ? <StatusBadge icon="alert" tone="warning" label={t('result.ended')} /> : null}
        {lost > 0 ? <Banner message={t('result.lost', { count: lost })} /> : null}

        <Text accessibilityRole="header" style={styles.name}>
          {result.examName}
        </Text>
        <Meta>{status}</Meta>

        <Summary view={view} />

        {questions ? (
          <>
            <View style={styles.headingRow}>
              <Text accessibilityRole="header" style={styles.heading}>
                {t('result.detail')}
              </Text>
              <Meta>{t('exam.questions', { count: questions.length })}</Meta>
            </View>
            <QuestionGrid
              items={questions.map((q) => ({ order: q.order, status: questionStatus(q) }))}
              width={Math.min(width, maxWidth.reading) - gutter * 2}
              onSelect={openReview}
            />
            <Button title={t('result.review')} onPress={() => openReview()} />
          </>
        ) : view.kind === 'SCORED' ? (
          <Meta>
            {view.reviewFrom
              ? t('result.reviewFrom', { time: formatDateTime(view.reviewFrom) })
              : t('result.reviewLater')}
          </Meta>
        ) : null}
        <AgainButton examId={result.examId} />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Thẻ đầu trang: điểm, đang chấm, chưa công bố hoặc đã hủy. */
function Summary({ view }: { view: ResultView }) {
  const { t } = useTranslation();
  switch (view.kind) {
    case 'CANCELLED':
      return <StatusBadge icon="cancel" tone="neutral" label={t('attemptStatus.CANCELLED')} />;
    case 'GRADING':
      return (
        <Card>
          <StatusBadge icon="grading" tone="neutral" label={t('exam.grading')} />
          <Text style={styles.text}>{t('result.pendingManual')}</Text>
          {view.auto ? (
            <Text style={[styles.text, styles.strong]}>
              {t('result.autoScore', { score: formatScore(view.auto.score), max: formatScore(view.auto.maxScore) })}
            </Text>
          ) : null}
        </Card>
      );
    case 'HIDDEN':
      return (
        <Card>
          <Icon name="hidden" size={24} />
          <Text style={styles.text}>
            {view.until ? t('result.hiddenUntil', { time: formatDateTime(view.until) }) : t('result.hidden')}
          </Text>
        </Card>
      );
    case 'SCORED': {
      const figures: [string, string][] = [];
      if (view.percentage != null) figures.push([t('result.percentage'), `${formatScore(view.percentage)}%`]);
      if (view.correct) {
        figures.push([t('result.correct'), `${view.correct.correct}/${view.correct.total}`]);
        figures.push([t('result.wrong'), String(view.correct.wrong)]);
      }
      if (view.durationSeconds != null) figures.push([t('result.duration'), formatDuration(view.durationSeconds)]);
      const score =
        view.maxScore == null
          ? formatScore(view.totalScore)
          : `${formatScore(view.totalScore)}/${formatScore(view.maxScore)}`;
      return (
        <Card>
          <View style={styles.scoreBlock}>
            <Text style={styles.score}>{t('exam.points', { score })}</Text>
            {view.passed != null ? (
              <StatusBadge
                icon={view.passed ? 'check' : 'cancel'}
                tone={view.passed ? 'success' : 'danger'}
                label={t(view.passed ? 'evaluation.PASSED' : 'evaluation.FAILED')}
              />
            ) : null}
          </View>
          {view.percentage != null ? (
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.track}>
              <View style={[styles.bar, { width: `${Math.min(100, Math.max(0, view.percentage))}%` }]} />
            </View>
          ) : null}
          <View style={styles.figures}>
            {figures.map(([label, value]) => (
              <View key={label} style={styles.figure}>
                <Text style={styles.label}>{label}</Text>
                <Text style={[styles.text, styles.strong]}>{value}</Text>
              </View>
            ))}
          </View>
        </Card>
      );
    }
  }
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', gap: spacing.md },
  name: { ...typography.heading, color: colors.text },
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  heading: { ...typography.title, color: colors.text },
  text: { ...typography.body, color: colors.text },
  strong: { fontWeight: '700' },
  label: { ...typography.label, color: colors.muted },
  scoreBlock: { alignItems: 'center', gap: spacing.sm },
  score: { ...typography.display, color: colors.text, textAlign: 'center', fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radiusPill, backgroundColor: colors.neutralSoft, overflow: 'hidden' },
  bar: { height: 8, backgroundColor: colors.success },
  figures: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  figure: { flexGrow: 1, flexBasis: '45%' },
});
