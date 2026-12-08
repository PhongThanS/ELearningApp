import { useTranslation } from 'react-i18next';

import { Meta } from '@/components/card';
import type { StudentAttemptSummary } from '@/lib/api/types';
import { formatDateTime, formatScore } from '@/lib/format';

/** Trạng thái và điểm của một lượt. Điểm chỉ hiện khi server cho phép (`scoreVisible`). */
export function AttemptScore({ attempt }: { attempt: StudentAttemptSummary }) {
  const { t } = useTranslation();
  const finished = attempt.status === 'SUBMITTED' || attempt.status === 'AUTO_SUBMITTED';
  return (
    <>
      <Meta>
        {t(`attemptStatus.${attempt.status}`)} · {formatDateTime(attempt.submittedAt ?? attempt.startedAt)}
      </Meta>
      {finished ? (
        attempt.scoreVisible && attempt.totalScore != null ? (
          <Meta tone="success">
            {t('exam.score', { score: formatScore(attempt.totalScore), max: formatScore(attempt.maxScore) })}
          </Meta>
        ) : (
          <Meta>{t('exam.scoreHidden')}</Meta>
        )
      ) : null}
    </>
  );
}
