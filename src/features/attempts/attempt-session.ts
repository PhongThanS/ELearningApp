import { useCallback, useSyncExternalStore } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { useSession } from '@/features/auth/session-store';
import { ApiError, toApiError } from '@/lib/api/client';
import type { Attempt, AttemptQuestion, AttemptStatus } from '@/lib/api/types';
import { chooseStatement } from '@/lib/question-logic';
import { ActivityLog } from './activity-log';
import { AnswerSaver, isEndedError, sleep, within } from './answer-saver';
import { attemptApi } from './api';
import {
  type AnswerDraft,
  type AnswerPatch,
  applySaved,
  editAnswer,
  goTo,
  initPlayerState,
  isUnfinishedNumber,
  mergeAttempt,
  type PlayerState,
  SeqClock,
  unfinishedIds,
  unsavedIds,
} from './player-state';
import { WriteQuota } from './write-quota';

/** Bấm nộp mà còn câu chưa lưu: lưu nốt tối đa chừng này rồi mới hỏi học sinh (D-98). */
const SAVE_BEFORE_SUBMIT_MS = 15_000;
/** Thời gian từng câu chỉ để xem lại, không được làm chậm việc nộp. */
const QUESTION_TIMES_WAIT_MS = 2000;
const SUBMIT_RETRY_DELAYS_MS = [1000, 2000];
/** Link ảnh trong đề sống 1–2 giờ. Chỉ thay khi đã cũ, để ảnh không nháy mỗi lần quay lại app. */
const MEDIA_MAX_AGE_MS = 30 * 60_000;

/** Bảy trạng thái lưu ở thiết kế mục 3.4. `rejected` gồm cả khi chỉ còn số gõ dở (xem `unfinishedIds`). */
export type SaveState =
  | 'saved'
  | 'saving'
  | 'unsaved'
  | 'offlineUnsaved'
  | 'offlineSaved'
  | 'rejected'
  | 'refused';

/** notSaved: chưa nộp vì còn câu chưa lưu được, đang hỏi học sinh. failed: server chưa xác nhận bài nộp. */
export type SubmitPhase = 'idle' | 'saving' | 'notSaved' | 'submitting' | 'failed';

/** ENDED: hết hạn, bị buộc nộp hoặc không rõ lý do. */
export type EndReason = 'SUBMITTED' | 'ENDED' | 'CANCELLED' | 'NOT_FOUND';

export interface AttemptView {
  attempt: Pick<Attempt, 'attemptId' | 'examId' | 'examName' | 'hintLimit' | 'hintsUsed'> & {
    media: Record<string, string>;
  };
  /** Theo thứ tự câu; tham chiếu giữ nguyên khi chỉ đổi câu trả lời. Câu trả lời đọc ở `answers`, không ở `question.answer`. */
  questions: AttemptQuestion[];
  currentIndex: number;
  answers: Record<string, AnswerDraft>;
  save: SaveState;
  /** Câu gửi được mà server chưa xác nhận, gồm cả câu bị từ chối; không gồm số gõ dở. */
  unsavedIds: string[];
  rejectedIds: string[];
  unfinishedIds: string[];
  online: boolean;
  /** Bài làm dở được mở lại sau khi app bị đóng, hoặc đã làm ở nơi khác. */
  reopened: boolean;
  submit: SubmitPhase;
  submitError: ApiError | null;
  /** Các câu (số thứ tự) đã được sửa ở nơi khác, app vừa lấy theo server. */
  notice: { kind: 'CONFLICT'; orders: number[] } | null;
  /** `lost`: số câu chưa kịp lưu nên không được tính; null = không biết. */
  end: { reason: EndReason; lost: number | null } | null;
}

const endReason = (status: AttemptStatus): EndReason =>
  status === 'SUBMITTED' || status === 'CANCELLED' ? status : 'ENDED';

/** Server trả 5xx hoặc không trả lời: không biết bài đã được nhận hay chưa. */
const isUnknownResult = ({ status }: ApiError) => status === 0 || status >= 500;

/**
 * Một bài đang làm, sống ngoài React để qua được lúc hết phiên đăng nhập. Chỉ nằm trong bộ nhớ, gắn với tài khoản đã mở;
 * không ghi câu trả lời xuống máy (D-108). Màn hình đọc qua `useAttemptView`.
 */
export class AttemptSession {
  readonly attemptId: string;
  readonly userId: string;

  private state: PlayerState;
  private info: AttemptView['attempt'];
  private questions: AttemptQuestion[];
  private mediaAt = Date.now();
  private online = true;
  private submitPhase: SubmitPhase = 'idle';
  private submitError: ApiError | null = null;
  /** Lần nộp gần nhất mất phản hồi: có mạng lại thì hỏi server xem đã nộp chưa. */
  private submitUnknown = false;
  private submitId = 0;
  private notice: AttemptView['notice'] = null;
  private end: AttemptView['end'] = null;
  /** Server báo lượt đã kết thúc, đang hỏi lý do. */
  private ending = false;
  private closed = false;
  /** Học sinh đã đồng ý rời bài: màn gỡ ra thì đóng bài. */
  private left = false;
  private paused = false;
  private readonly clock = new SeqClock();
  private readonly quota = new WriteQuota();
  private readonly saver: AnswerSaver;
  private readonly activity: ActivityLog;
  private readonly openingHints = new Map<string, Promise<void>>();
  private reloading: Promise<void> | null = null;
  private wantMedia = false;

  private view: AttemptView;
  private readonly listeners = new Set<() => void>();
  private readonly unsubscribe: (() => void)[] = [];

  constructor(
    attempt: Attempt,
    userId: string,
    private readonly reopened: boolean,
  ) {
    this.attemptId = attempt.attemptId;
    this.userId = userId;
    this.questions = [...attempt.questions].sort((a, b) => a.order - b.order);
    this.state = initPlayerState(attempt.questions);
    this.info = {
      attemptId: attempt.attemptId,
      examId: attempt.examId,
      examName: attempt.examName,
      hintLimit: attempt.hintLimit,
      hintsUsed: attempt.hintsUsed,
      media: attempt.media ?? {},
    };
    this.syncClock(attempt);

    const onResult = (error: ApiError | null) => this.onResult(error);
    this.saver = new AnswerSaver({
      attemptId: this.attemptId,
      quota: this.quota,
      getState: () => this.state,
      onSaved: (response, sent) => {
        this.clock.sync(
          response.serverTime,
          response.answers.map((a) => a.clientSeq),
        );
        const { state, outdated } = applySaved(this.state, response, sent, () => this.clock.next());
        this.update(state);
        return outdated;
      },
      reload: () => this.reload(),
      onResult,
      onChange: () => this.emit(),
      onEnded: () => void this.confirmEnd(),
    });
    this.activity = new ActivityLog(
      { attemptId: this.attemptId, quota: this.quota, onResult },
      this.questions,
      this.state.questionIds[0],
    );
    this.view = this.buildView();

    const appState = AppState.addEventListener('change', (next) => this.onAppState(next));
    this.unsubscribe.push(
      () => appState.remove(),
      useSession.subscribe(() => this.onSession()),
    );
  }

  // ----- Màn hình đọc -----

  getView = (): AttemptView => this.view;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  // ----- Trả lời -----

  goto(index: number) {
    this.update(goTo(this.state, index));
    this.activity.setQuestion(this.state.questionIds[this.state.currentIndex]);
  }

  /** Câu chọn đáp án: `codes` là mọi mã đang chọn; rỗng = bỏ chọn (cả câu Đúng / Sai nhiều ý). */
  select(questionId: string, codes: string[]) {
    this.edit(questionId, { selectedOptions: [...codes].sort(), answerText: null });
  }

  /** Câu Đúng / Sai nhiều ý: chọn Đúng (true) hoặc Sai (false) cho một ý. */
  setStatement(questionId: string, code: string, value: boolean) {
    const current = this.state.answers[questionId];
    if (current) {
      this.edit(questionId, chooseStatement(current, code, value));
    }
  }

  setText(questionId: string, text: string) {
    this.edit(questionId, { answerText: text });
  }

  mark(questionId: string, on: boolean) {
    this.edit(questionId, { isMarkedForReview: on });
  }

  dismissNotice() {
    this.notice = null;
    this.emit();
  }

  /** Mở gợi ý của một câu. Lỗi thì ném ApiError để màn hình báo dưới nút. */
  openHint(questionId: string): Promise<void> {
    let opening = this.openingHints.get(questionId);
    if (!opening) {
      opening = this.requestHint(questionId).finally(() => this.openingHints.delete(questionId));
      this.openingHints.set(questionId, opening);
    }
    return opening;
  }

  /**
   * Tải lại lượt thi, không ghi đè câu chưa gửi. `media`: lấy link ảnh mới dù link cũ còn hạn. Lỗi thì ném ApiError.
   */
  reload({ media = false }: { media?: boolean } = {}): Promise<void> {
    this.wantMedia ||= media;
    this.reloading ??= this.fetchAttempt().finally(() => {
      this.reloading = null;
      this.wantMedia = false;
    });
    return this.reloading;
  }

  // ----- Nộp bài -----

  /**
   * confirm: lưu nốt rồi mới nộp; còn câu chưa lưu được thì dừng ở `notSaved`. force: học sinh đã chọn "Vẫn nộp".
   * Chỉ coi là đã nộp khi server trả kết quả (`end`).
   */
  async submit(mode: 'confirm' | 'force'): Promise<void> {
    if (this.isLocked()) {
      return;
    }
    const id = ++this.submitId;
    const replaced = () => id !== this.submitId || this.closed || this.end !== null || this.ending;
    this.submitError = null;
    this.setPhase('saving');
    const times = this.activity.sendTimes();

    if (mode === 'confirm') {
      const until = Date.now() + SAVE_BEFORE_SUBMIT_MS;
      const result = await this.saver.flush({ until, delays: [1000, 2000], maxFailures: 3 });
      if (replaced()) {
        return;
      }
      if (result !== 'saved') {
        this.setPhase('notSaved');
        return;
      }
      await within(times, QUESTION_TIMES_WAIT_MS);
      if (replaced()) {
        return;
      }
    }

    this.setPhase('submitting');
    for (let attempt = 0; ; attempt++) {
      try {
        const { status } = await attemptApi.submit(this.attemptId);
        if (!replaced()) {
          this.finish(endReason(status), unsavedIds(this.state).length);
        }
        return;
      } catch (reason) {
        const error = toApiError(reason);
        if (replaced()) {
          return;
        }
        if (isEndedError(error)) {
          void this.confirmEnd();
          return;
        }
        const unknown = isUnknownResult(error);
        const delay = SUBMIT_RETRY_DELAYS_MS[attempt];
        if (unknown && delay !== undefined) {
          await sleep(delay);
          if (replaced()) {
            return;
          }
          continue;
        }
        this.submitError = error;
        this.submitUnknown = unknown;
        this.setPhase('failed');
        this.onResult(error);
        if (unknown && this.online) {
          this.reload().catch(() => undefined);
        }
        return;
      }
    }
  }

  /** "Làm tiếp". Lệnh nộp đã gửi đi thì không hủy được. */
  cancelSubmit() {
    if (this.submitPhase !== 'submitting' && this.end === null) {
      this.submitId++;
      this.submitError = null;
      this.setPhase('idle');
    }
  }

  // ----- Vòng đời -----

  /** Học sinh đã đồng ý rời bài (kể cả bỏ câu chưa lưu). Gọi trước khi chuyển màn. */
  leave() {
    this.left = true;
  }

  /** Màn làm bài gỡ ra thì bỏ bài được chưa: học sinh đã rời bài, hoặc bài đã kết thúc. */
  get isDone() {
    return this.left || this.end !== null;
  }

  /** Gọi qua `closeAttempt`. Phản hồi về sau lúc này đều bị bỏ. */
  close() {
    this.closed = true;
    this.unsubscribe.forEach((remove) => remove());
    this.stopSending();
    this.listeners.clear();
  }

  private onSession() {
    const { status, user } = useSession.getState();
    if (status === 'signedOut' || user?.id !== this.userId) {
      closeSession(this);
      return;
    }
    const paused = status === 'reauth' || user.mustChangePassword;
    if (paused === this.paused || this.end || this.ending) {
      return;
    }
    this.paused = paused;
    this.saver.setPaused(paused);
    this.activity.setPaused(paused);
    this.emit();
    if (!paused) {
      this.reload().catch(() => undefined);
    }
  }

  private onAppState(next: AppStateStatus) {
    if (this.end || this.ending) {
      return;
    }
    if (next === 'active') {
      this.activity.show();
      this.saver.foreground();
      if (!this.paused) {
        this.reload().catch(() => undefined);
      }
      return;
    }
    this.saver.background();
    if (next === 'background') {
      this.activity.hide();
    }
  }

  /** Có phản hồi bất kỳ là có mạng. Lỗi của phiên cũ (SESSION_CHANGED) không nói gì về mạng. */
  private onResult(error: ApiError | null) {
    if (error?.status === 429) {
      this.quota.throttled();
    }
    if (this.closed || (error?.status === 0 && error.code !== 'NETWORK_ERROR')) {
      return;
    }
    const online = error?.status !== 0;
    if (online === this.online) {
      return;
    }
    this.online = online;
    this.emit();
    if (online) {
      this.saver.retryNow();
      if (this.submitUnknown) {
        this.reload().catch(() => undefined);
      }
    }
  }

  /** Đang nộp hoặc đã kết thúc: không sửa được nữa, để bài nộp đúng với những gì học sinh thấy. */
  private isLocked() {
    const submitting = this.submitPhase === 'saving' || this.submitPhase === 'submitting';
    return submitting || this.ending || this.end !== null || this.closed;
  }

  private edit(questionId: string, patch: AnswerPatch) {
    if (this.isLocked()) {
      return;
    }
    this.update(editAnswer(this.state, questionId, patch, this.clock.next()));
    this.saver.schedule();
  }

  private update(state: PlayerState) {
    if (state !== this.state) {
      this.state = state;
      this.emit();
    }
  }

  private setPhase(phase: SubmitPhase) {
    this.submitPhase = phase;
    this.emit();
  }

  private syncClock(attempt: Attempt) {
    this.clock.sync(
      attempt.serverTime,
      attempt.questions.map((q) => q.answer.clientSeq),
    );
  }

  private async requestHint(questionId: string): Promise<void> {
    try {
      const hint = await attemptApi.openHint(this.attemptId, questionId);
      if (this.closed) {
        return;
      }
      const { theoryBasis, hintLimit, hintsUsed } = hint;
      this.questions = this.questions.map((q) => (q.id === questionId ? { ...q, theoryBasis, hintAvailable: false } : q));
      this.info = { ...this.info, hintLimit, hintsUsed, media: this.mergeMedia(hint.media) };
      this.emit();
    } catch (reason) {
      const error = toApiError(reason);
      if (!this.closed) {
        this.onResult(error);
        if (isEndedError(error)) {
          void this.confirmEnd();
        } else if (error.code === 'HINT_LIMIT_REACHED') {
          this.reload().catch(() => undefined); // đã mở gợi ý ở nơi khác: lấy lại số lượt
        }
      }
      throw error;
    }
  }

  private async fetchAttempt(): Promise<void> {
    let attempt: Attempt;
    try {
      attempt = await attemptApi.get(this.attemptId);
    } catch (reason) {
      const error = toApiError(reason);
      if (this.closed || this.end) {
        return;
      }
      if (isEndedError(error)) {
        this.finish('NOT_FOUND', null);
        return;
      }
      this.onResult(error);
      throw error;
    }
    if (!this.closed && !this.end) {
      this.receive(attempt);
    }
  }

  private receive(attempt: Attempt) {
    if (attempt.status !== 'IN_PROGRESS') {
      this.finish(endReason(attempt.status), this.countLost(attempt));
      return;
    }
    this.syncClock(attempt);
    this.submitUnknown = false;
    this.refreshQuestions(attempt);
    const { state, conflictIds } = mergeAttempt(this.state, attempt.questions);
    if (conflictIds.length > 0) {
      const orders = this.questions.filter((q) => conflictIds.includes(q.id)).map((q) => q.order);
      this.notice = {
        kind: 'CONFLICT',
        orders: [...new Set([...(this.notice?.orders ?? []), ...orders])].sort((a, b) => a - b),
      };
      // Câu trả lời vừa đổi khác với những gì học sinh thấy lúc bấm nộp: để học sinh xem lại rồi tự nộp
      if (this.submitPhase === 'saving') {
        this.submitId++;
        this.submitPhase = 'idle';
      }
    }
    this.state = state;
    this.emit();
    this.onResult(null);
    this.saver.schedule();
  }

  /** Số câu app có bản mới hơn server. Số gõ dở không tính vì đã báo riêng. */
  private countLost(attempt: Attempt): number {
    return attempt.questions.filter(
      ({ id, answer }) => this.state.answers[id]?.clientSeq > answer.clientSeq && !isUnfinishedNumber(this.state, id),
    ).length;
  }

  /** Chỉ gợi ý và số ảnh bài làm đổi được giữa chừng; không đổi thì giữ tham chiếu cũ để không vẽ lại đề. */
  private refreshQuestions(attempt: Attempt) {
    const latest = new Map(attempt.questions.map((q) => [q.id, q]));
    let changed = false;
    const questions = this.questions.map((question) => {
      const next = latest.get(question.id);
      if (
        !next ||
        ((next.theoryBasis ?? null) === (question.theoryBasis ?? null) &&
          next.hintAvailable === question.hintAvailable &&
          (next.images?.length ?? 0) === (question.images?.length ?? 0))
      ) {
        return question;
      }
      changed = true;
      return next;
    });
    if (changed) {
      this.questions = questions;
    }

    const { hintLimit, hintsUsed } = attempt;
    const renew = this.wantMedia || Date.now() - this.mediaAt > MEDIA_MAX_AGE_MS;
    const media = renew ? (attempt.media ?? {}) : this.mergeMedia(attempt.media ?? {});
    if (renew) {
      this.mediaAt = Date.now();
    }
    if (media !== this.info.media || hintLimit !== this.info.hintLimit || hintsUsed !== this.info.hintsUsed) {
      this.info = { ...this.info, media, hintLimit, hintsUsed };
    }
  }

  /** Thêm link của ảnh chưa có, giữ nguyên link đang dùng. */
  private mergeMedia(media: Record<string, string>): Record<string, string> {
    const current = this.info.media;
    return Object.keys(media).every((id) => id in current) ? current : { ...media, ...current };
  }

  /** Server báo lượt thi đã kết thúc: ngừng gửi, hỏi lại một lần để biết lý do. */
  private async confirmEnd(): Promise<void> {
    if (this.ending || this.end || this.closed) {
      return;
    }
    this.ending = true;
    this.stopSending();
    this.emit();
    try {
      const attempt = await attemptApi.get(this.attemptId);
      this.finish(endReason(attempt.status), this.countLost(attempt));
    } catch (error) {
      this.finish(toApiError(error).status === 404 ? 'NOT_FOUND' : 'ENDED', null);
    }
  }

  private finish(reason: EndReason, lost: number | null) {
    if (this.end || this.closed) {
      return;
    }
    this.end = { reason, lost };
    this.submitPhase = 'idle';
    this.submitError = null;
    this.stopSending();
    this.emit();
  }

  private stopSending() {
    this.saver.stop();
    this.activity.stop();
  }

  private saveState(unsaved: string[], unfinished: string[]): SaveState {
    const allSaved = unsaved.length === 0 && unfinished.length === 0;
    if (!this.online) {
      return allSaved ? 'offlineSaved' : 'offlineUnsaved';
    }
    if (allSaved) {
      return 'saved';
    }
    const status = this.saver.status();
    if (status === 'idle') {
      return 'rejected';
    }
    return status === 'retrying' ? 'unsaved' : status;
  }

  private buildView(): AttemptView {
    const unsaved = unsavedIds(this.state);
    const unfinished = unfinishedIds(this.state);
    return {
      attempt: this.info,
      questions: this.questions,
      currentIndex: this.state.currentIndex,
      answers: this.state.answers,
      save: this.saveState(unsaved, unfinished),
      unsavedIds: unsaved,
      rejectedIds: this.saver.rejectedIds(),
      unfinishedIds: unfinished,
      online: this.online,
      reopened: this.reopened,
      submit: this.submitPhase,
      submitError: this.submitError,
      notice: this.notice,
      end: this.end,
    };
  }

  private emit() {
    if (this.closed) {
      return;
    }
    // Tự lưu xong trong lúc đang hỏi "Vẫn nộp" thì trở về hộp xác nhận bình thường, không tự nộp
    if (this.submitPhase === 'notSaved' && unsavedIds(this.state).length === 0) {
      this.submitPhase = 'idle';
    }
    this.view = this.buildView();
    [...this.listeners].forEach((listener) => listener());
  }
}

// ----- Bài đang mở: tối đa một bài -----

let current: AttemptSession | null = null;
const currentListeners = new Set<() => void>();
/** Các lượt đã mở từ khi app chạy: mở lại thì câu chưa lưu không phải do app bị đóng. */
const openedIds = new Set<string>();
const starting = new Map<string, Promise<AttemptSession>>();

function setCurrent(session: AttemptSession | null) {
  current = session;
  [...currentListeners].forEach((listener) => listener());
}

function closeSession(session: AttemptSession) {
  if (session !== current) {
    return;
  }
  session.close();
  const { status, abandon } = useSession.getState();
  useSession.setState({ attemptOpen: false });
  setCurrent(null);
  // Chỉ giữ màn hình khi hết phiên là vì có bài đang làm
  if (status === 'reauth') {
    abandon();
  }
}

function open(attempt: Attempt, resumed: boolean): AttemptSession {
  if (attempt.kind !== 'PRACTICE' || attempt.status !== 'IN_PROGRESS' || attempt.questions.length === 0) {
    throw new ApiError(0, 'ATTEMPT_NOT_SUPPORTED', 'ATTEMPT_NOT_SUPPORTED');
  }
  const { user, status } = useSession.getState();
  if (!user || status !== 'signedIn') {
    throw new ApiError(0, 'SESSION_CHANGED', 'SESSION_CHANGED');
  }
  if (current?.attemptId === attempt.attemptId) {
    return current;
  }
  closeAttempt();
  const session = new AttemptSession(attempt, user.id, resumed && !openedIds.has(attempt.attemptId));
  openedIds.add(attempt.attemptId);
  useSession.setState({ attemptOpen: true });
  setCurrent(session);
  return session;
}

/** Mở lượt thi vừa tải bằng `attemptApi.get`. Chỉ nhận đề luyện đang làm; cùng lượt thì trả bài đang mở. */
export function openAttempt(attempt: Attempt): AttemptSession {
  // GET luôn trả resumed = false, nên vào bằng đường này coi là làm tiếp
  return open(attempt, true);
}

/** Bỏ bài ngay: dừng gửi, bỏ mọi dữ liệu của bài. Câu chưa lưu bị mất. */
export function closeAttempt() {
  if (current) {
    closeSession(current);
  }
}

/**
 * Màn làm bài bị gỡ. Chỉ đóng bài khi học sinh đã rời bài hoặc bài đã kết thúc: Android dựng lại cả giao diện khi đổi cỡ
 * chữ, cỡ hiển thị… mà tiến trình app vẫn chạy, lúc đó phải giữ các câu chưa lưu rồi mở lại màn (BUG-01).
 */
export function attemptScreenRemoved(attemptId: string) {
  if (current?.attemptId === attemptId && current.isDone) {
    closeSession(current);
  }
}

/** Lượt đang mở trong bộ nhớ, để mở lại màn làm bài khi giao diện vừa được dựng lại. */
export function openAttemptId(): string | null {
  return current && !current.isDone ? current.attemptId : null;
}

/**
 * Bắt đầu, hoặc làm tiếp lượt đang dở. Bấm hai lần dùng chung một lệnh.
 * Nơi gọi phải kiểm `kind === 'PRACTICE'` trước: server tạo lượt thi ngay khi nhận lệnh.
 */
export function startPractice(examId: string): Promise<AttemptSession> {
  const userId = useSession.getState().user?.id;
  const key = `${userId}:${examId}`;
  let promise = starting.get(key);
  if (!promise) {
    promise = attemptApi
      .start(examId)
      .then((attempt) => {
        // Đã đổi tài khoản trong lúc chờ: lượt này không phải của người đang đăng nhập
        if (useSession.getState().user?.id !== userId) {
          throw new ApiError(0, 'SESSION_CHANGED', 'SESSION_CHANGED');
        }
        return open(attempt, attempt.resumed);
      })
      .finally(() => starting.delete(key));
    starting.set(key, promise);
  }
  return promise;
}

const subscribeCurrent = (listener: () => void) => {
  currentListeners.add(listener);
  return () => {
    currentListeners.delete(listener);
  };
};

/** Bài đang mở nếu đúng lượt này; null thì màn hình tải lượt thi rồi gọi `openAttempt`. */
export function useAttemptSession(attemptId: string): AttemptSession | null {
  return useSyncExternalStore(
    subscribeCurrent,
    useCallback(() => (current?.attemptId === attemptId ? current : null), [attemptId]),
  );
}

export function useAttemptView(session: AttemptSession): AttemptView {
  return useSyncExternalStore(session.subscribe, session.getView);
}
