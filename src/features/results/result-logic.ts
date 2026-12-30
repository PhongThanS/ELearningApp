import type { QuestionStatus } from '@/components/question-grid';
import { normalizeContent } from '@/components/rich-content/normalize';
import type { ReviewQuestion, StudentResult } from '@/lib/api/types';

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

/** Đúng / Sai kiểu cũ: một mệnh đề, hai lựa chọn mã TRUE / FALSE (hoặc không có lựa chọn). */
export function isClassicTrueFalse(options: ReviewQuestion['options']): boolean {
  if (options.length === 0) return true;
  const codes = options.map((o) => o.code.toUpperCase()).sort();
  return codes.join(',') === 'FALSE,TRUE';
}

export interface StatementRow {
  code: string;
  content: string;
  /** undefined = học sinh chưa chọn. */
  picked: boolean | undefined;
  answer: boolean;
}

/**
 * Từng ý của câu Đúng / Sai nhiều ý, đọc bài làm đúng như cách server chấm (TrueFalseGrader): JSON trong `answerText`;
 * không có JSON thì mã đã chọn là "Đúng", các ý còn lại là chưa chọn, không suy thành "Sai".
 */
export function statementRows(
  question: Pick<ReviewQuestion, 'options' | 'selectedOptions' | 'answerText' | 'correctOptions'>,
): StatementRow[] {
  const choices = readChoices(question.answerText) ?? new Map(question.selectedOptions.map((code) => [code.toUpperCase(), true]));
  const correct = new Set(question.correctOptions);
  return question.options.map((option) => ({
    code: option.code,
    content: option.content,
    picked: choices.get(option.code.toUpperCase()),
    answer: correct.has(option.code),
  }));
}

/** null khi không phải JSON object chỉ gồm true / false. */
function readChoices(text: string | null): Map<string, boolean> | null {
  if (!text?.trimStart().startsWith('{')) return null;
  try {
    const entries = Object.entries(JSON.parse(text) as Record<string, unknown>);
    if (!entries.every(([, value]) => typeof value === 'boolean')) return null;
    return new Map(entries.map(([code, value]) => [code.toUpperCase(), value as boolean]));
  } catch {
    return null;
  }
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

/** Link ảnh mà các đoạn nội dung tham chiếu (`media:<id>`), để kiểm ảnh nào tải lỗi. */
export function contentImageUrls(
  texts: (string | null)[],
  media: Record<string, string> | null | undefined,
  origin: string | null,
): string[] {
  const ids = texts.flatMap((text) => [...(text ?? '').matchAll(/media:([A-Za-z0-9-]+)/g)].map((match) => match[1]));
  const urls = ids.map((id) => media?.[id]).filter((url): url is string => !!url);
  return [...new Set(urls)].map((url) => absoluteUrl(url, origin));
}

/** Server trả link tương đối (`/api/media/…`, `/api/attempt-images/…`). */
export function absoluteUrl(url: string, origin: string | null): string {
  return url.startsWith('/') ? (origin ?? '') + url : url;
}

/** Mọi đoạn nội dung Markdown của một câu khi xem lại. */
export function questionTexts(question: ReviewQuestion): (string | null)[] {
  return [question.content, ...question.options.map((o) => o.content), question.theoryBasis, question.explanation];
}

/**
 * Câu có bảng, công thức riêng dòng hoặc công thức có thể bị cắt thì cần nút "Xem lớn". `maxChars` là số ký tự vừa một
 * dòng của nội dung và của một lựa chọn (hẹp hơn).
 */
export function needsLargeView(question: ReviewQuestion, maxChars: { content: number; option: number }): boolean {
  const wide = (text: string | null, chars: number) => {
    if (!text) return false;
    const result = normalizeContent(text, { maxChars: chars });
    return result.hasTable || result.hasBlockMath || result.hasClippedMath;
  };
  return (
    (question.contentFormat === 'MARKDOWN' && wide(question.content, maxChars.content)) ||
    question.options.some((o) => wide(o.content, maxChars.option)) ||
    wide(question.theoryBasis, maxChars.content) ||
    wide(question.explanation, maxChars.content)
  );
}
