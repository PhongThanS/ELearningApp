import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Meta } from '@/components/card';
import { EvaluationBadge } from '@/components/evaluation-badge';
import { StateView } from '@/components/state-view';
import { evaluateScore } from '@/features/exams/attempt-logic';
import type { StudentHistoryItem } from '@/lib/api/types';
import { formatScore } from '@/lib/format';
import { colors, spacing, typography } from '@/lib/theme';
import { score10, scoredExamsInMonth } from './portal-logic';

/** Bảng điểm theo đề của tháng (thang 10). App chưa có màn Kết quả nên các dòng không bấm được. */
export function ScoreTable({ items, month }: { items: StudentHistoryItem[]; month: string }) {
  const { t } = useTranslation();
  const rows = scoredExamsInMonth(items, month);

  if (rows.length === 0) {
    return (
      <View>
        <StateView message={t('info.noScored')} />
      </View>
    );
  }
  return (
    <>
      {rows.map((item) => {
        const score = score10(item)!;
        return (
          <Card key={item.attemptId}>
            <Text style={styles.name}>{item.examName}</Text>
            <View style={styles.row}>
              <Text style={styles.score}>{formatScore(score)}</Text>
              <EvaluationBadge evaluation={evaluateScore(score)} />
            </View>
            {item.correctCount != null && item.totalQuestion != null ? (
              <Meta>{t('info.correctOf', { correct: item.correctCount, total: item.totalQuestion })}</Meta>
            ) : null}
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  name: { ...typography.body, color: colors.text, fontWeight: '600' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  score: { ...typography.title, color: colors.text, fontVariant: ['tabular-nums'] },
});
