import { ApiError, request } from '@/lib/api/client';
import type {
  Attempt,
  AttemptEvent,
  Hint,
  QuestionTime,
  SaveAnswerItem,
  SaveAnswersResponse,
  StudentResult,
} from '@/lib/api/types';

const attemptUrl = (attemptId: string) => `/student/attempts/${encodeURIComponent(attemptId)}`;

/**
 * 200 mà không đúng dạng của API (ví dụ trang đăng nhập wifi) thì coi như mất mạng: không được hiểu là server đã lưu hay
 * đã nhận bài nộp.
 */
async function confirmed<T>(response: Promise<T | null | undefined>, isValid: (data: T) => boolean): Promise<T> {
  const data = await response;
  if (data == null || !isValid(data)) {
    throw new ApiError(0, 'NETWORK_ERROR', 'NETWORK_ERROR');
  }
  return data;
}

const isAttempt = (attempt: Attempt) => !!attempt.attemptId && Array.isArray(attempt.questions);

export const attemptApi = {
  /** Đang có lượt làm dở thì server trả lại lượt đó, kèm `resumed: true` (D-07). */
  start: (examId: string) =>
    confirmed(request<Attempt>({ method: 'POST', url: `/student/exams/${encodeURIComponent(examId)}/start` }), isAttempt),
  get: (attemptId: string, signal?: AbortSignal) =>
    confirmed(request<Attempt>({ url: attemptUrl(attemptId), signal }), isAttempt),
  saveAnswers: (attemptId: string, answers: SaveAnswerItem[]) =>
    confirmed(
      request<SaveAnswersResponse>({ method: 'PUT', url: `${attemptUrl(attemptId)}/answers`, data: { answers } }),
      (response) => Array.isArray(response.answers),
    ),
  events: (attemptId: string, events: AttemptEvent[]) =>
    confirmed(
      request<{ accepted: number }>({ method: 'POST', url: `${attemptUrl(attemptId)}/events`, data: { events } }),
      (response) => typeof response.accepted === 'number',
    ),
  questionTimes: (attemptId: string, items: QuestionTime[]) =>
    confirmed(
      request<{ updated: number }>({ method: 'POST', url: `${attemptUrl(attemptId)}/question-times`, data: { items } }),
      (response) => typeof response.updated === 'number',
    ),
  openHint: (attemptId: string, questionId: string) =>
    confirmed(
      request<Hint>({
        method: 'POST',
        url: `${attemptUrl(attemptId)}/questions/${encodeURIComponent(questionId)}/hint`,
      }),
      (hint) => typeof hint.theoryBasis === 'string',
    ),
  /** Nộp lại bài đã nộp thì server trả kết quả cũ, nên mất phản hồi cứ gửi lại. */
  submit: (attemptId: string) =>
    confirmed(
      request<StudentResult>({ method: 'POST', url: `${attemptUrl(attemptId)}/submit` }),
      (result) => !!result.attemptId && !!result.status,
    ),
};
