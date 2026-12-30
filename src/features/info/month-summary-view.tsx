import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Meta } from '@/components/card';
import { useLayout } from '@/components/use-layout';
import type { StudentMonthSummary } from '@/lib/api/types';
import { formatScore } from '@/lib/format';
import { colors, radius, spacing, typography } from '@/lib/theme';

/** Thẻ Điểm tháng và top 3 của lớp; mọi số lấy nguyên từ month-summary. */
export function MonthSummaryView({ summary }: { summary: StudentMonthSummary }) {
  const { t } = useTranslation();
  const { wide } = useLayout();
  const rank = summary.rank == null ? '—' : `${summary.rank}/${summary.studentCount}`;
  const averages: [string, number | null][] = [
    [t('info.finalScore'), summary.finalScore],
    [t('info.assessmentAverage'), summary.assessmentAverage],
    [t('info.homeworkAverage'), summary.homeworkAverage],
  ];

  return (
    <View style={[styles.summary, wide && styles.wide]}>
      <View style={[styles.score, wide && styles.column]}>
        <Text accessibilityRole="header" style={styles.scoreTitle}>
          {t('info.monthScore').toLocaleUpperCase('vi')}
        </Text>
        <View style={styles.row}>
          <Text style={styles.big}>{formatScore(summary.monthScore)}</Text>
          <Text style={styles.onDarkStrong}>{t('info.rank', { value: rank })}</Text>
        </View>
        {averages.map(([label, value]) => (
          <View key={label} style={styles.row}>
            <Text style={styles.onDark}>{label}</Text>
            <Text style={styles.onDarkStrong}>{formatScore(value)}</Text>
          </View>
        ))}
      </View>

      <View style={wide && styles.column}>
        <Card title={t('info.top')}>
          {summary.top.length === 0 ? <Meta>{t('info.noTop')}</Meta> : null}
          {summary.top.map((student, index) => (
            // Đồng hạng nên hạng không phải khóa duy nhất
            <View key={`${student.rank}-${index}`} style={styles.topRow}>
              <Text style={styles.medal}>{student.rank}</Text>
              <Text style={styles.topName}>{student.fullName}</Text>
              <Text style={styles.topScore}>{formatScore(student.monthScore)}</Text>
            </View>
          ))}
        </Card>
      </View>
    </View>
  );
}

const onDark = { ...typography.body, color: colors.surface } as const;
const number = { fontVariant: ['tabular-nums' as const] };

const styles = StyleSheet.create({
  summary: { gap: spacing.md },
  wide: { flexDirection: 'row' },
  column: { flex: 1, minWidth: 0 },
  score: { backgroundColor: colors.primaryStrong, borderRadius: radius, padding: spacing.lg, gap: spacing.xs },
  scoreTitle: { ...typography.label, color: colors.surface, fontWeight: '700' },
  // Cỡ chữ lớn: giá trị tự xuống dòng dưới nhãn
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: spacing.md },
  big: { ...typography.display, ...number, color: colors.surface },
  onDark: { ...onDark, flexShrink: 1 },
  onDarkStrong: { ...onDark, ...number, fontWeight: '700' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  medal: {
    ...typography.label,
    ...number,
    color: colors.warningStrong,
    backgroundColor: colors.warningSoft,
    fontWeight: '700',
    textAlign: 'center',
    minWidth: 28,
    borderRadius: radius,
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
  },
  topName: { ...typography.body, color: colors.text, flex: 1 },
  topScore: { ...typography.body, ...number, color: colors.text, fontWeight: '700' },
});
