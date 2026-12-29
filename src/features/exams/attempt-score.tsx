import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Meta } from '@/components/card';
import { StatusBadge, type Tone } from '@/components/status-badge';
import type { StudentAttemptSummary } from '@/lib/api/types';
import { formatScore } from '@/lib/format';
import { colors, spacing, typography } from '@/lib/theme';
import { attemptOutcome, type Evaluation } from './attempt-logic';

const evaluationTones: Record<Evaluation, Tone> = {
  FAILED: 'danger',
  PASSED: 'neutral',
  FAIR: 'primary',
  GOOD: 'success',
  EXCELLENT: 'purple',
};

/** Kết quả của một lượt: đang làm, đã hủy, đang chấm, chưa công bố, hoặc điểm (chỉ khi server cho xem). */
export function AttemptScore({ attempt }: { attempt: StudentAttemptSummary }) {
  const { t } = useTranslation();
  const outcome = attemptOutcome(attempt);
  switch (outcome.kind) {
    case 'IN_PROGRESS':
      return (
        <>
          <StatusBadge icon="doing" tone="warning" label={t('attemptStatus.IN_PROGRESS')} />
          <Meta>{t('exam.continueOnWeb')}</Meta>
        </>
      );
    case 'CANCELLED':
      return <StatusBadge icon="cancel" tone="neutral" label={t('attemptStatus.CANCELLED')} />;
    case 'GRADING':
      return <StatusBadge icon="grading" tone="neutral" label={t('exam.grading')} />;
    case 'SCORE_HIDDEN':
      return <Meta>{t('exam.scoreHidden')}</Meta>;
    case 'SCORED':
      return (
        <View style={styles.scored}>
          <Text style={styles.score}>
            {outcome.maxScore == null
              ? formatScore(outcome.totalScore)
              : `${formatScore(outcome.totalScore)}/${formatScore(outcome.maxScore)}`}
          </Text>
          {outcome.evaluation ? (
            <StatusBadge tone={evaluationTones[outcome.evaluation]} label={t(`evaluation.${outcome.evaluation}`)} />
          ) : null}
        </View>
      );
  }
}

const styles = StyleSheet.create({
  scored: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  score: { ...typography.title, color: colors.text, fontVariant: ['tabular-nums'] },
});
