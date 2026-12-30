import type { Attempt, AnswerState, SaveAnswerItem, SaveAnswersResponse } from '@/lib/api/types';

/**
 * Câu trả lời của bài đang làm. Thuần, không phụ thuộc React; chép từ `playerState.ts` của web (repo ELearning).
 * - `clientSeq` tăng mỗi lần sửa; `syncedSeq` là seq server đã xác nhận. Câu "chưa lưu" khi clientSeq > syncedSeq.
 * - Khác web: không giữ bản tạm trong máy, seq theo giờ server, và server giữ bản mới hơn thì không coi là đã lưu.
 */

export interface AnswerDraft extends AnswerState {
  syncedSeq: number;
}

/** Phần học sinh sửa được. */
export type AnswerPatch = Partial<Pick<AnswerDraft, 'selectedOptions' | 'answerText' | 'isMarkedForReview'>>;

export interface PlayerState {
  currentIndex: number;
  questionIds: string[];
  /** Câu điền số: đáp án đang gõ dở chưa được gửi lên server. */
  numberQuestionIds: string[];
  answers: Record<string, AnswerDraft>;
}

/**
 * Sinh `clientSeq` tăng dần: max(số cuối + 1, giờ server ước tính). Theo giờ server để máy sai giờ không sinh seq lệch xa
 * các máy khác. Mọi seq server trả về đều nâng "số cuối": nếu không, server đang giữ seq lớn hơn thì mọi lần sửa sau bị bỏ
 * qua. Chỉ dùng để sắp thứ tự ghi, không mang nghĩa thời gian.
 */
export class SeqClock {
  private last = 0;
  private offsetMs = 0;

  next(now = Date.now()): number {
    this.last = Math.max(this.last + 1, now + this.offsetMs);
    return this.last;
  }

  /** Nhận một phản hồi của server. */
  sync(serverTime: string, seqs: number[], receivedAt = Date.now()) {
    const offsetMs = Date.parse(serverTime) - receivedAt;
    if (Number.isFinite(offsetMs)) {
      this.offsetMs = offsetMs;
    }
    this.last = Math.max(this.last, ...seqs);
  }
}

const fromServer = (answer: AnswerState): AnswerDraft => ({
  selectedOptions: [...answer.selectedOptions],
  answerText: answer.answerText,
  isMarkedForReview: answer.isMarkedForReview,
  clientSeq: answer.clientSeq,
  syncedSeq: answer.clientSeq,
});

export function initPlayerState(questions: Attempt['questions']): PlayerState {
  const sorted = [...questions].sort((a, b) => a.order - b.order);
  return {
    currentIndex: 0,
    questionIds: sorted.map((q) => q.id),
    numberQuestionIds: sorted.filter((q) => q.type === 'FILL_IN' && q.answerDataType === 'NUMBER').map((q) => q.id),
    answers: Object.fromEntries(sorted.map((q) => [q.id, fromServer(q.answer)])),
  };
}

export function goTo(state: PlayerState, index: number): PlayerState {
  const currentIndex = Math.max(0, Math.min(index, state.questionIds.length - 1));
  return currentIndex === state.currentIndex ? state : { ...state, currentIndex };
}

export function editAnswer(state: PlayerState, questionId: string, patch: AnswerPatch, seq: number): PlayerState {
  const current = state.answers[questionId];
  if (!current) {
    return state;
  }
  return { ...state, answers: { ...state.answers, [questionId]: { ...current, ...patch, clientSeq: seq } } };
}

/**
 * Nhận phản hồi lưu. Server giữ seq lớn hơn seq đã gửi nghĩa là câu đã được sửa ở nơi khác: chưa coi là đã lưu, trả câu đó
 * trong `outdated` để tải lại. Học sinh vừa sửa tiếp câu đó thì cấp seq mới để bản mới của app được nhận.
 */
export function applySaved(
  state: PlayerState,
  response: SaveAnswersResponse,
  sent: SaveAnswerItem[],
  nextSeq: () => number,
): { state: PlayerState; outdated: SaveAnswerItem[] } {
  const answers = { ...state.answers };
  const outdated: SaveAnswerItem[] = [];
  for (const { questionId, clientSeq: serverSeq } of response.answers) {
    const current = answers[questionId];
    const item = sent.find((i) => i.questionId === questionId);
    if (!current || !item) {
      continue;
    }
    if (serverSeq <= item.clientSeq) {
      answers[questionId] = { ...current, syncedSeq: Math.max(current.syncedSeq, serverSeq) };
    } else if (current.clientSeq === item.clientSeq) {
      outdated.push(item);
    } else if (current.clientSeq <= serverSeq) {
      answers[questionId] = { ...current, clientSeq: nextSeq() };
    }
  }
  return { state: { ...state, answers }, outdated };
}

/** Nhận lượt thi vừa tải lại. `conflictIds`: các câu server giữ bản mới hơn, app đã lấy theo server. */
export function mergeAttempt(
  state: PlayerState,
  questions: Attempt['questions'],
): { state: PlayerState; conflictIds: string[] } {
  const answers = { ...state.answers };
  const conflictIds: string[] = [];
  for (const { id, answer } of questions) {
    const current = answers[id];
    // Nhỏ hơn seq đã xác nhận: phản hồi gửi đi trước lần lưu vừa rồi, bỏ qua
    if (!current || answer.clientSeq < current.syncedSeq) {
      continue;
    }
    if (answer.clientSeq > current.clientSeq) {
      answers[id] = fromServer(answer);
      conflictIds.push(id);
    } else if (answer.clientSeq > current.syncedSeq) {
      // Đã lưu tới seq này (có thể mất phản hồi lúc lưu). Giữ chữ của app vì server cắt khoảng trắng hai đầu
      answers[id] = { ...current, syncedSeq: answer.clientSeq };
    }
  }
  return { state: { ...state, answers }, conflictIds };
}

export const isUnsaved = (draft: AnswerDraft) => draft.clientSeq > draft.syncedSeq;

/** Câu điền số đang gõ dở ("0,", "-"): chưa gửi được lên server. */
export const isUnfinishedNumber = (state: PlayerState, id: string) =>
  state.numberQuestionIds.includes(id) && !isValidNumberAnswer(state.answers[id]?.answerText);

/** `imageCount`: số ảnh bài làm đã tải lên (câu tự luận, D-80); câu chỉ có ảnh cũng là đã trả lời. */
export const isAnswered = (draft: AnswerDraft | undefined, imageCount = 0) =>
  imageCount > 0 || (!!draft && (draft.selectedOptions.length > 0 || (draft.answerText ?? '').trim().length > 0));

/** Câu server chưa có bản mới nhất mà gửi được. Số gõ dở không tính: gửi lên thì server từ chối cả lô. */
export const unsavedIds = (state: PlayerState) =>
  state.questionIds.filter((id) => isUnsaved(state.answers[id]) && !isUnfinishedNumber(state, id));

export const unfinishedIds = (state: PlayerState) =>
  state.questionIds.filter((id) => isUnsaved(state.answers[id]) && isUnfinishedNumber(state, id));

/** Server nhận tối đa 50 câu mỗi lần lưu. */
const MAX_ITEMS = 50;

/** Các câu cần gửi, dạng body gửi lên API. `include` cho nơi gọi để riêng câu đang bị từ chối. */
export function pendingItems(
  state: PlayerState,
  include: (id: string, draft: AnswerDraft) => boolean = () => true,
): SaveAnswerItem[] {
  return unsavedIds(state)
    .filter((id) => include(id, state.answers[id]))
    .slice(0, MAX_ITEMS)
    .map((questionId) => {
      const { clientSeq, selectedOptions, answerText, isMarkedForReview } = state.answers[questionId];
      return { questionId, clientSeq, selectedOptions, answerText: answerText ?? '', isMarkedForReview };
    });
}

/** Cùng regex với server (docs/02-nghiep-vu.md mục 3.3); không dùng parseFloat vì parseFloat("3,5") = 3. */
const NUMBER_PATTERN = /^[+-]?[0-9]{1,20}([.,][0-9]{1,10})?$/;

export function isValidNumberAnswer(text: string | null | undefined): boolean {
  const value = (text ?? '').trim();
  return value.length === 0 || NUMBER_PATTERN.test(value);
}
