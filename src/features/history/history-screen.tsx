import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { cardStyle, Meta } from '@/components/card';
import { PagedList } from '@/components/paged-list';
import { SegmentedControl } from '@/components/segmented-control';
import { useLayout } from '@/components/use-layout';
import { AttemptScore } from '@/features/exams/attempt-score';
import type { ExamKind, StudentHistoryItem } from '@/lib/api/types';
import { formatDateTime } from '@/lib/format';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';

const keyOf = (item: StudentHistoryItem) => item.attemptId;

/** Lịch sử làm bài. App chưa có màn kết quả và làm bài nên các dòng không bấm được. */
export function HistoryScreen() {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const [kind, setKind] = useState<ExamKind>('GRADED');

  return (
    <View style={styles.screen}>
      <View style={[styles.segments, { paddingHorizontal: gutter }]}>
        <SegmentedControl<ExamKind>
          options={[
            { value: 'GRADED', label: t('history.graded') },
            { value: 'PRACTICE', label: t('examKind.PRACTICE') },
          ]}
          value={kind}
          onChange={setKind}
        />
      </View>
      <PagedList<StudentHistoryItem>
        // Đổi đoạn thì danh sách về đầu
        key={kind}
        url="/student/history"
        filters={{ kind }}
        keyOf={keyOf}
        header={kind === 'PRACTICE' ? <Meta>{t('history.practiceNote')}</Meta> : null}
        empty={{ message: t(kind === 'PRACTICE' ? 'history.emptyPractice' : 'history.emptyGraded') }}
        renderItem={(item) => (
          <View style={styles.card}>
            <Text style={styles.name}>{item.examName}</Text>
            <Meta>
              {t('exam.attemptNumber', { number: item.attemptNumber })} ·{' '}
              {item.submittedAt
                ? t('history.submittedAt', { time: formatDateTime(item.submittedAt) })
                : t('history.startedAt', { time: formatDateTime(item.startedAt) })}
            </Meta>
            <AttemptScore attempt={item} />
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segments: { width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', paddingTop: spacing.md },
  card: { ...cardStyle, flexGrow: 1 },
  name: { ...typography.title, color: colors.text },
});
