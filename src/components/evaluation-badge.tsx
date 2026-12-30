import { useTranslation } from 'react-i18next';

import type { Evaluation } from '@/features/exams/attempt-logic';
import { StatusBadge, type Tone } from './status-badge';

const tones: Record<Evaluation, Tone> = {
  FAILED: 'danger',
  PASSED: 'neutral',
  FAIR: 'primary',
  GOOD: 'success',
  EXCELLENT: 'purple',
};

/** Nhãn đánh giá theo điểm thang 10, dùng cùng một màu ở mọi nơi. */
export function EvaluationBadge({ evaluation }: { evaluation: Evaluation }) {
  const { t } = useTranslation();
  return <StatusBadge tone={tones[evaluation]} label={t(`evaluation.${evaluation}`)} />;
}
