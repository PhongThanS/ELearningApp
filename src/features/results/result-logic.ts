import type { QuestionStatus } from '@/components/question-grid';
import type { ReviewQuestion, StudentResult } from '@/lib/api/types';
import { readStatements } from '@/lib/question-logic';

/**
 * Màn Kết quả hiện gì (thiết kế mục 3.8). Điểm chỉ nằm ở nhánh SCORED, và `auto` ở GRADING: màn hình đọc từ đây, không
 * đọc thẳng từ kết quả, để điểm chưa công bố không lọt ra.
 */
export type ResultView =
  | { kind: 'CANCELLED' }
  | { kind: 'GRADING'; auto: { score: number; maxScore: number } | null }
  | { kind: 'HIDDEN'; until: string | null }
  | {
      kind: 'SCORED';
      totalScore: number;
      maxScore: number | null;
      percentage: number | null;
      passed: boolean | null;
      correct: { correct: number; wrong: number; total: number } | null;
      durationSeconds: number | null;
      /** Khi chưa cho xem lại: mốc được xem, null = chờ giáo viên mở. */
      reviewFrom: string | null;
    };

export function resultView(result: StudentResult): ResultView {
  // Lượt đã hủy cũng có scoreVisible = false: xét trước để không ghi "Điểm chưa được công bố"
  if (result.status === 'CANCELLED') {
    return { kind: 'CANCELLED' };
  }
  if (result.scoreVisible && result.totalScore != null) {
    const { correctCount, totalQuestion } = result;
    return {
      kind: 'SCORED',
      totalScore: result.totalScore,
      maxScore: result.maxScore,
      percentage: result.percentage,
      passed: result.passed,
      correct:
        correctCount == null
          ? null
          : { correct: correctCount, wrong: Math.max(0, totalQuestion - correctCount), total: totalQuestion },
      durationSeconds: result.durationSeconds,
      reviewFrom: result.reviewAvailableAt,
    };
  }
  if (result.pendingManualGrading) {
    const { autoScore, autoMaxScore } = result;
    return {
      kind: 'GRADING',
      auto: autoScore != null && autoMaxScore != null ? { score: autoScore, maxScore: autoMaxScore } : null,
    };
  }
  return { kind: 'HIDDEN', until: result.reviewAvailableAt };
}

/** Ghi thêm sau trạng thái khi không phải học sinh tự nộp. */
export function forcedReason(result: StudentResult): 'TIME_EXPIRED' | 'FORCED_BY_ADMIN' | null {
  return result.submitReason === 'STUDENT' ? null : result.submitReason;
}

/** Lỗi tải kết quả mà thử lại không đổi được gì; null = lỗi khác, có "Thử lại". */
export function resultErrorState({ status, code }: { status: number; code: string }): 'NOT_FOUND' | 'IN_PROGRESS' | null {
  if (status === 404) return 'NOT_FOUND';
  return code === 'RESULT_NOT_AVAILABLE' ? 'IN_PROGRESS' : null;
}

/** Câu để xem lại, hoặc null khi chưa được phép. Xem lại luôn kèm điểm, nên thiếu quyền xem điểm thì cũng không hiện. */
export function reviewQuestions(result: StudentResult): ReviewQuestion[] | null {
  const allowed = result.status !== 'CANCELLED' && result.reviewAvailable && result.scoreVisible;
  return allowed && result.questions?.length ? [...result.questions].sort((a, b) => a.order - b.order) : null;
}

/** Như `reviewStatus` của web: câu tự luận không có đúng / sai, trừ khi bị hủy và có điểm. */
export function questionStatus(question: Pick<ReviewQuestion, 'type' | 'isVoided' | 'isCorrect' | 'maxScore'>): QuestionStatus {
  if (question.type === 'ESSAY') {
    return question.isVoided && question.maxScore > 0 ? 'VOIDED' : 'ESSAY';
  }
  if (question.isVoided) return 'VOIDED';
  return question.isCorrect ? 'CORRECT' : 'WRONG';
}

export interface StatementRow {
  code: string;
  content: string;
  /** undefined = học sinh chưa chọn. */
  picked: boolean | undefined;
  answer: boolean;
}

/** Từng ý của câu Đúng / Sai nhiều ý: bài làm so với đáp án. */
export function statementRows(
  question: Pick<ReviewQuestion, 'options' | 'selectedOptions' | 'answerText' | 'correctOptions'>,
): StatementRow[] {
  const choices = readStatements(question);
  const correct = new Set(question.correctOptions);
  return question.options.map((option) => ({
    code: option.code,
    content: option.content,
    picked: choices.get(option.code.toUpperCase()),
    answer: correct.has(option.code),
  }));
}

/** Đáp án đúng của câu điền: số dùng dấu phẩy, không làm tròn; chữ lấy đáp án chấp nhận đầu tiên, như web. */
export function fillInKey(
  question: Pick<ReviewQuestion, 'answerDataType' | 'correctAnswerNumber' | 'acceptedAnswers'>,
): string {
  if (question.answerDataType === 'NUMBER') {
    return question.correctAnswerNumber == null ? '' : String(question.correctAnswerNumber).replace('.', ',');
  }
  return question.acceptedAnswers[0] ?? '';
}

export function isSlow(question: Pick<ReviewQuestion, 'timeSpentSeconds' | 'slowThresholdSeconds'>): boolean {
  const { timeSpentSeconds, slowThresholdSeconds } = question;
  return timeSpentSeconds != null && slowThresholdSeconds != null && timeSpentSeconds > slowThresholdSeconds;
}

/** Mọi đoạn nội dung Markdown của một câu khi xem lại. */
export function questionTexts(question: ReviewQuestion): (string | null)[] {
  return [question.content, ...question.options.map((o) => o.content), question.theoryBasis, question.explanation];
}

/** Câu chọn đáp án mà không chọn gì: ghi "Bỏ trống" như web, để không nhầm với câu có chọn mà không được đánh dấu. */
export function isBlankChoice({ type, selectedOptions }: Pick<ReviewQuestion, 'type' | 'selectedOptions'>): boolean {
  return (type === 'SINGLE_CHOICE' || type === 'MULTIPLE_CHOICE') && selectedOptions.length === 0;
}
