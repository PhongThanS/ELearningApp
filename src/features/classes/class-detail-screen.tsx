import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { StaleBanner } from '@/components/banner';
import { Card, Meta } from '@/components/card';
import { ExamCard } from '@/components/exam-card';
import { Icon, type IconName } from '@/components/icon';
import { PagedList } from '@/components/paged-list';
import { StateView } from '@/components/state-view';
import type { MyClassroom, StudentExamItem } from '@/lib/api/types';
import { formatDate, formatDateOnly } from '@/lib/format';
import { colors, spacing, typography } from '@/lib/theme';
import { classSummary } from './class-summary';
import { useMyClassrooms } from './queries';

const keyOf = (exam: StudentExamItem) => exam.examId;
const openExam = (examId: string) => router.push({ pathname: '/exams/[examId]', params: { examId } });

export function ClassDetailScreen() {
  const { t } = useTranslation();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const classes = useMyClassrooms();
  const retry = () => void classes.refetch();

  if (classes.isPending) {
    return <StateView loading />;
  }
  if (!classes.data) {
    return <StateView error={classes.error} onRetry={retry} />;
  }
  // API không có chi tiết một lớp: lớp không còn trong danh sách nghĩa là không còn thuộc lớp
  const classroom = classes.data.find((item) => item.id === classId);
  if (!classroom) {
    return (
      <StateView
        message={t('classes.notFound')}
        action={{ label: t('classes.backToList'), onPress: () => router.dismissTo('/classes') }}
      />
    );
  }

  return (
    <PagedList<StudentExamItem>
      url="/student/exams"
      filters={{ classroomId: classroom.id }}
      keyOf={keyOf}
      renderItem={(exam) => <ExamCard exam={exam} onOpen={openExam} />}
      onRefresh={retry}
      header={
        <View style={styles.header}>
          {classes.isError && !classes.isFetching ? <StaleBanner error={classes.error} onRetry={retry} /> : null}
          <ClassInfo classroom={classroom} />
          <Text accessibilityRole="header" style={styles.heading}>
            {t('classes.examsTitle')}
          </Text>
        </View>
      }
      empty={{ message: t('classes.noExams') }}
    />
  );
}

function ClassInfo({ classroom }: { classroom: MyClassroom }) {
  const { t } = useTranslation();
  const { startDate, endDate } = classroom;
  const period =
    startDate || endDate
      ? `${startDate ? formatDateOnly(startDate) : '—'} – ${endDate ? formatDateOnly(endDate) : '—'}`
      : null;

  const fact = (icon: IconName, text: string) => (
    <View style={styles.fact}>
      <Icon name={icon} size={16} />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );

  return (
    <Card>
      <Text accessibilityRole="header" style={styles.name}>
        {classroom.name}
      </Text>
      <Meta>{classSummary(classroom, t)}</Meta>
      {period ? fact('calendar', period) : null}
      {fact(
        'people',
        [t('classes.students', { count: classroom.studentCount }), t('classes.exams', { count: classroom.examCount })].join(' · '),
      )}
      <Meta>{t('classes.joined', { date: formatDate(classroom.joinedAt) })}</Meta>
      {classroom.description ? <Text style={styles.description}>{classroom.description}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.md },
  heading: { ...typography.title, color: colors.text },
  name: { ...typography.heading, color: colors.text },
  fact: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  factText: { ...typography.label, color: colors.text, flexShrink: 1 },
  description: { ...typography.body, color: colors.text },
});
