import type { StudentAttemptSummary } from '@/lib/api/types';

/** Đánh giá theo điểm thang 10 (D-75): < 5 Chưa đạt, < 7 Đạt, ≤ 8 Khá, < 9 Tốt, còn lại Xuất sắc. */
export type Evaluation = 'FAILED' | 'PASSED' | 'FAIR' | 'GOOD' | 'EXCELLENT';

export function evaluateScore(score10: number): Evaluation {
  if (score10 < 5) return 'FAILED';
  if (score10 < 7) return 'PASSED';
  if (score10 <= 8) return 'FAIR';
  return score10 < 9 ? 'GOOD' : 'EXCELLENT';
}

/**
 * Những gì được hiện về một lượt thi. Điểm và đánh giá chỉ có ở SCORED, tức là khi server cho xem (`scoreVisible`):
 * màn hình đọc điểm từ đây, không đọc thẳng từ lượt thi.
 */
export type AttemptOutcome =
  | { kind: 'IN_PROGRESS' | 'CANCELLED' | 'GRADING' | 'SCORE_HIDDEN' }
  | { kind: 'SCORED'; totalScore: number; maxScore: number | null; evaluation: Evaluation | null };

export function attemptOutcome(
  attempt: Pick<
    StudentAttemptSummary,
    'status' | 'scoreVisible' | 'totalScore' | 'maxScore' | 'percentage' | 'pendingManualGrading'
  >,
): AttemptOutcome {
  if (attempt.status === 'IN_PROGRESS' || attempt.status === 'CANCELLED') {
    return { kind: attempt.status };
  }
  if (attempt.scoreVisible && attempt.totalScore != null) {
    return {
      kind: 'SCORED',
      totalScore: attempt.totalScore,
      maxScore: attempt.maxScore,
      // Làm tròn thang 10 tới 2 chữ số như web, để cùng một bài có cùng đánh giá
      evaluation: attempt.percentage == null ? null : evaluateScore(Math.round(attempt.percentage * 10) / 100),
    };
  }
  return { kind: attempt.pendingManualGrading ? 'GRADING' : 'SCORE_HIDDEN' };
}

/** Chỉ lượt đã nộp mới có kết quả để mở: đang làm chưa có, đã hủy không bấm được. */
export function canOpenResult(status: StudentAttemptSummary['status']): boolean {
  return status === 'SUBMITTED' || status === 'AUTO_SUBMITTED';
}
