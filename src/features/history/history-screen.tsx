import { useTranslation } from 'react-i18next';

import { Card, Meta } from '@/components/card';
import { PagedList } from '@/components/paged-list';
import { AttemptScore } from '@/features/exams/attempt-score';
import type { StudentHistoryItem } from '@/lib/api/types';

export function HistoryScreen() {
  const { t } = useTranslation();
  return (
    <PagedList<StudentHistoryItem>
      url="/student/history"
      keyOf={(item) => item.attemptId}
      renderItem={(item) => (
        <Card title={item.examName}>
          <Meta>{t('exam.attemptNumber', { number: item.attemptNumber })}</Meta>
          <AttemptScore attempt={item} />
        </Card>
      )}
    />
  );
}
