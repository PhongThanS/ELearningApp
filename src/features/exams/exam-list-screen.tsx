import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Card, Meta } from '@/components/card';
import { PagedList } from '@/components/paged-list';
import type { StudentExamItem } from '@/lib/api/types';
import { formatScore } from '@/lib/format';

export function ExamListScreen() {
  const { t } = useTranslation();
  return (
    <PagedList<StudentExamItem>
      url="/student/exams"
      keyOf={(exam) => exam.examId}
      renderItem={(exam) => (
        <Card
          title={exam.name}
          onPress={() => router.push({ pathname: '/exams/[examId]', params: { examId: exam.examId } })}>
          <Meta>
            {t('exam.duration', { count: exam.durationMinutes })} · {t('exam.questions', { count: exam.questionCount })}
          </Meta>
          <Meta>{t('exam.attempts', { used: exam.usedAttempts, max: exam.maxAttempts })}</Meta>
          <Meta tone="primary">{t(`availability.${exam.availability}`)}</Meta>
          {exam.officialScore != null ? (
            <Meta tone="success">{t('exam.officialScore', { score: formatScore(exam.officialScore) })}</Meta>
          ) : null}
        </Card>
      )}
    />
  );
}
