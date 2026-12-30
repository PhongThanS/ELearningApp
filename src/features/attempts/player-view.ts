import type { AttemptQuestion } from '@/lib/api/types';
import type { AttemptView, EndReason, SaveState } from './attempt-session';
import { isAnswered } from './player-state';

// Những gì màn làm bài hiện, suy từ AttemptView. Thuần, để kiểm được bằng test.

type Answers = Pick<AttemptView, 'questions' | 'answers'>;
type Saving = Pick<AttemptView, 'questions' | 'save' | 'unsavedIds' | 'rejectedIds' | 'unfinishedIds'>;

const answered = ({ answers }: Pick<AttemptView, 'answers'>, question: AttemptQuestion) =>
  isAnswered(answers[question.id], question.images?.length);

export const answeredCount = (view: Answers) => view.questions.filter((q) => answered(view, q)).length;

/** Số thứ tự của các câu có id trong `ids`, tăng dần. */
export const ordersOf = (questions: AttemptQuestion[], ids: string[]) =>
  questions.filter((q) => ids.includes(q.id)).map((q) => q.order);

export const listOrders = (orders: number[]) => orders.join(', ');

/** Câu chưa được server xác nhận, gồm cả số gõ dở: rời bài lúc này thì mất. */
export const notSavedCount = (view: Pick<AttemptView, 'unsavedIds' | 'unfinishedIds'>) =>
  view.unsavedIds.length + view.unfinishedIds.length;

/** Câu đeo dấu "chưa lưu được". Đang gửi bình thường thì chỉ đánh dấu câu bị từ chối và số gõ dở. */
export function troubledIds(view: Saving): string[] {
  const waiting = view.save === 'saving' ? view.rejectedIds : view.unsavedIds;
  return [...waiting, ...view.unfinishedIds];
}

export interface SaveStatus {
  state: SaveState;
  /** Chỉ có ở `rejected`: các câu chưa lưu được. */
  orders: number[];
}

/**
 * `settled` = false trong giây đầu sau khi chỉ còn số gõ dở (mới gõ "0,"): chưa báo lỗi cho khỏi nháy, nhưng cũng không
 * được ghi "Đã lưu".
 */
export function saveStatus(view: Saving, settled: boolean): SaveStatus {
  if (view.save !== 'rejected') {
    return { state: view.save, orders: [] };
  }
  if (onlyUnfinished(view) && !settled) {
    return { state: 'saving', orders: [] };
  }
  return { state: 'rejected', orders: ordersOf(view.questions, [...view.rejectedIds, ...view.unfinishedIds]) };
}

export const onlyUnfinished = (view: Saving) => view.save === 'rejected' && view.rejectedIds.length === 0;

export interface GridState {
  id: string;
  order: number;
  answered: boolean;
  marked: boolean;
  troubled: boolean;
}

export function gridStates(view: Answers & Saving): GridState[] {
  const troubled = new Set(troubledIds(view));
  return view.questions.map((question) => ({
    id: question.id,
    order: question.order,
    answered: answered(view, question),
    marked: view.answers[question.id].isMarkedForReview,
    troubled: troubled.has(question.id),
  }));
}

export interface SubmitSummary {
  total: number;
  answered: number;
  missing: number;
  marked: number;
  unsaved: number;
  unfinishedOrders: number[];
  /** Câu tự luận chưa có ảnh: app chưa gửi ảnh được nên phải nhắc (vẫn cho nộp). */
  essayWithoutImageOrders: number[];
  hasGradedEssay: boolean;
}

export function submitSummary(view: Answers & Saving): SubmitSummary {
  const total = view.questions.length;
  const done = answeredCount(view);
  return {
    total,
    answered: done,
    missing: total - done,
    marked: view.questions.filter((q) => view.answers[q.id].isMarkedForReview).length,
    unsaved: view.unsavedIds.length,
    unfinishedOrders: ordersOf(view.questions, view.unfinishedIds),
    essayWithoutImageOrders: view.questions.filter((q) => q.type === 'ESSAY' && !q.images?.length).map((q) => q.order),
    hasGradedEssay: view.questions.some((q) => q.type === 'ESSAY' && q.score > 0),
  };
}

/** Màn Kết quả báo gì khi lượt thi kết thúc giữa lúc đang làm; null = không sang màn Kết quả. */
export function resultNotice(end: { reason: EndReason; lost: number | null }) {
  if (end.reason !== 'SUBMITTED' && end.reason !== 'ENDED') {
    return null;
  }
  return {
    notice: end.reason === 'SUBMITTED' ? ('submitted' as const) : ('ended' as const),
    ...(end.lost ? { lost: String(end.lost) } : {}),
  };
}

export type HintState =
  | { kind: 'NONE' }
  | { kind: 'OPENED'; content: string }
  /** `left` null = không giới hạn lượt. */
  | { kind: 'AVAILABLE'; left: number | null; limit: number | null }
  | { kind: 'EXHAUSTED' };

export function hintState(
  question: Pick<AttemptQuestion, 'theoryBasis' | 'hintAvailable'>,
  { hintLimit, hintsUsed }: { hintLimit: number | null; hintsUsed: number },
): HintState {
  if (question.theoryBasis?.trim()) {
    return { kind: 'OPENED', content: question.theoryBasis };
  }
  if (!question.hintAvailable) {
    return { kind: 'NONE' };
  }
  const left = hintLimit === null ? null : Math.max(0, hintLimit - hintsUsed);
  return left === 0 ? { kind: 'EXHAUSTED' } : { kind: 'AVAILABLE', left, limit: hintLimit };
}

// ----- Ô điền số -----

const DEFAULT_CELLS = 4;
/** Đủ cho số dài nhất server nhận (20 chữ số, dấu, phẩy, 10 chữ số lẻ). */
const MAX_NUMBER_LENGTH = 32;

/** Các ô hiện ra: mặc định 4 hoặc theo đề, dài hơn khi đã gõ nhiều hơn. */
export function numberCells(value: string, expectedLength: number | null): string[] {
  const size = Math.max(expectedLength || DEFAULT_CELLS, value.length);
  return Array.from({ length: size }, (_, index) => value[index] ?? '');
}

export type PadKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '-' | ',' | 'delete';

/** Đề nói số ô thì không gõ quá, như web; số gõ dở vẫn giữ để gõ tiếp, không sửa hộ. */
export function pressKey(value: string, key: PadKey, expectedLength: number | null): string {
  if (key === 'delete') {
    return value.slice(0, -1);
  }
  return value.length >= (expectedLength || MAX_NUMBER_LENGTH) ? value : value + key;
}
