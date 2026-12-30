import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { AttemptScore } from '@/components/attempt-score';
import { Button } from '@/components/button';
import { Meta } from '@/components/card';
import { LinkCard } from '@/components/link-card';
import { PagedList } from '@/components/paged-list';
import { SegmentedControl } from '@/components/segmented-control';
import { useLayout } from '@/components/use-layout';
import type { ExamKind, StudentHistoryItem } from '@/lib/api/types';
import { canOpenResult } from '@/lib/attempt-logic';
import { formatDateTime } from '@/lib/format';
import { openAttemptScreen } from '@/lib/open-attempt';
import { openResult } from '@/lib/open-result';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';

const keyOf = (item: StudentHistoryItem) => item.attemptId;

/** Lịch sử làm bài. Lượt đã nộp mở Kết quả; lượt đề luyện đang làm thì làm tiếp được. */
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
          <LinkCard
            style={styles.card}
            onPress={canOpenResult(item.status) ? () => openResult(item.attemptId) : undefined}>
            <Text style={styles.name}>{item.examName}</Text>
            <Meta>
              {t('exam.attemptNumber', { number: item.attemptNumber })} ·{' '}
              {item.submittedAt
                ? t('history.submittedAt', { time: formatDateTime(item.submittedAt) })
                : t('history.startedAt', { time: formatDateTime(item.startedAt) })}
            </Meta>
            <AttemptScore attempt={item} practice={kind === 'PRACTICE'} />
            {kind === 'PRACTICE' && item.status === 'IN_PROGRESS' ? (
              <Button title={t('exam.continue')} onPress={() => openAttemptScreen(item.attemptId)} />
            ) : null}
          </LinkCard>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segments: { width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', paddingTop: spacing.md },
  card: { flexGrow: 1 },
  name: { ...typography.title, color: colors.text },
});
