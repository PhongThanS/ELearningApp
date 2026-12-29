import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SegmentedControl } from '@/components/segmented-control';
import { useLayout } from '@/components/use-layout';
import { maxWidth, spacing } from '@/lib/theme';
import { AssignedExams } from './assigned-exams';
import { PracticeExams } from './practice-exams';
import { useAssignedExams } from './queries';

type Segment = 'ASSIGNED' | 'PRACTICE';

const openExam = (examId: string) => router.push({ pathname: '/exams/[examId]', params: { examId } });

export function ExamListScreen() {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const [segment, setSegment] = useState<Segment>('ASSIGNED');
  const assigned = useAssignedExams();
  const count = assigned.data?.items.length;

  return (
    <View style={styles.screen}>
      <View style={[styles.segments, { paddingHorizontal: gutter }]}>
        <SegmentedControl<Segment>
          options={[
            {
              value: 'ASSIGNED',
              label: count === undefined ? t('exam.assigned') : `${t('exam.assigned')} (${count})`,
            },
            { value: 'PRACTICE', label: t('examKind.PRACTICE') },
          ]}
          value={segment}
          onChange={setSegment}
        />
      </View>
      {segment === 'ASSIGNED' ? (
        <AssignedExams query={assigned} onOpen={openExam} />
      ) : (
        <PracticeExams onOpen={openExam} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segments: { width: '100%', maxWidth: maxWidth.list, alignSelf: 'center', paddingTop: spacing.md },
});
