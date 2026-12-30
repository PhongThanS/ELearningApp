import { type ApiError, toApiError } from '@/lib/api/client';
import type { SaveAnswerItem, SaveAnswersResponse } from '@/lib/api/types';
import { attemptApi } from './api';
import { type AnswerDraft, pendingItems, type PlayerState, unsavedIds } from './player-state';
import type { WriteQuota } from './write-quota';

const DEBOUNCE_MS = 500;
const BACKOFF_MS = [1000, 2000, 4000, 8000, 15_000];
/** Cộng thêm tối đa 20% để cả lớp không gửi lại cùng một lúc. */
const JITTER = 0.2;
const ENDED_CODES = new Set(['ATTEMPT_EXPIRED', 'ATTEMPT_NOT_IN_PROGRESS', 'ATTEMPT_NOT_FOUND']);
/** 4xx nhưng gửi lại có thể được: hết phiên (đang chờ đăng nhập lại), hết thời gian chờ, xung đột ghi, quá giới hạn. */
const RETRIABLE_4XX = new Set([401, 408, 409, 429]);

/** Lượt thi không còn làm được nữa. */
export const isEndedError = (error: ApiError) => ENDED_CODES.has(error.code);

/** Server từ chối hẳn: gửi lại y như cũ cũng không được. */
export const isRefusal = ({ status, code }: ApiError) =>
  status >= 400 && status < 500 && !RETRIABLE_4XX.has(status) && code !== 'PASSWORD_CHANGE_REQUIRED';

export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Đợi tối đa `ms`; quá hạn thì trả undefined và không đợi nữa (việc đang chạy vẫn chạy tiếp). */
export function within<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(undefined), Math.max(0, ms));
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

export interface SaverHost {
  attemptId: string;
  quota: WriteQuota;
  getState: () => PlayerState;
  /** Nhận phản hồi lưu; trả các câu server đang giữ bản mới hơn, cần tải lại. */
  onSaved: (response: SaveAnswersResponse, sent: SaveAnswerItem[]) => SaveAnswerItem[];
  /** Tải lại lượt thi để lấy các câu đó. */
  reload: () => Promise<void>;
  /** Kết quả của mỗi lần gọi server: null = được. */
  onResult: (error: ApiError | null) => void;
  /** Trạng thái lưu đổi. */
  onChange: () => void;
  /** Server báo lượt thi đã kết thúc; không gửi nữa. */
  onEnded: () => void;
}

export interface FlushOptions {
  /** Mốc dừng, theo Date.now() của máy. */
  until: number;
  /** Nghỉ sau mỗi lần lỗi tạm thời; hết danh sách thì giữ giá trị cuối. */
  delays: readonly number[];
  /** Số lần lỗi tạm thời thì bỏ cuộc. */
  maxFailures: number;
}

/** saved: không còn gì để gửi. unsaved: còn câu chưa lưu, hoặc đã có lần flush mới thay thế. ended: lượt thi đã kết thúc. */
export type FlushResult = 'saved' | 'unsaved' | 'ended';

/** rejected: biết câu nào sai; refused: không biết. */
type Outcome = 'saved' | 'transient' | 'rejected' | 'refused' | 'ended';

const withJitter = (ms: number) => ms * (1 + JITTER * Math.random());

const latestSeq = (state: PlayerState) => Math.max(0, ...Object.values(state.answers).map((a) => a.clientSeq));

/** Server chỉ ra câu sai qua `errors[].field` dạng `answers[1].selectedOptions`, số là vị trí trong lô vừa gửi. */
function rejectedItems(error: ApiError, items: SaveAnswerItem[]): SaveAnswerItem[] {
  const indexes = new Set(error.errors.map((e) => /answers\[(\d+)\]/i.exec(e.field ?? '')?.[1]));
  return items.filter((_, index) => indexes.has(String(index)));
}

/**
 * Lưu câu trả lời lên server (D-18, D-98). Không phụ thuộc React; chép từ `answerSaver.ts` của web (repo ELearning).
 * Luôn chỉ có một bộ hẹn giờ và một request lưu; mọi lần gửi đều qua `send`.
 * Khác web: tạm dừng khi hết phiên, gửi ngay khi rời app (bộ hẹn giờ không chạy ở nền), tự giữ hạn mức.
 */
export class AnswerSaver {
  private inFlight: Promise<Outcome> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private stopped = false;
  private paused = false;
  private inBackground = false;
  private flushing = false;
  private flushId = 0;
  private sendRestNow = false;
  /** Câu bị từ chối → seq lúc bị từ chối; sửa câu thì seq lớn hơn nên được gửi lại. */
  private readonly rejected = new Map<string, number>();
  /** Câu server giữ bản mới hơn → seq đã gửi; chờ tải lại, không gửi nữa trừ khi học sinh sửa tiếp. */
  private readonly outdated = new Map<string, number>();
  /** Cả lô bị từ chối: chỉ gửi lại khi có lần sửa với seq lớn hơn. */
  private refusedSeq = 0;

  constructor(private readonly host: SaverHost) {}

  /** Lượt thi đã kết thúc hoặc đã rời bài: hủy hẹn giờ, không gửi nữa. */
  stop() {
    this.stopped = true;
    this.clearTimer();
  }

  /** Hết phiên, phải đổi mật khẩu: giữ các câu chờ; xong thì gửi ngay. */
  setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.clearTimer();
    } else {
      this.failures = 0;
      this.sendNow();
    }
  }

  /** Rời app: gửi ngay, không hẹn giờ; đang gửi dở thì xong là gửi tiếp phần còn lại. */
  background() {
    this.inBackground = true;
    this.sendNow();
  }

  foreground() {
    this.inBackground = false;
    this.retryNow();
  }

  /** Có mạng trở lại, quay lại app: gửi ngay, không chờ hết giãn cách. */
  retryNow() {
    this.failures = Math.min(this.failures, 1);
    this.sendNow();
  }

  /** Gọi mỗi khi câu trả lời đổi. */
  schedule() {
    if (this.flushing || this.inFlight || this.stopped || this.paused) {
      return;
    }
    if (!this.hasWork()) {
      this.clearTimer();
      this.sendRestNow = false;
      return;
    }
    if (this.inBackground && this.failures === 0) {
      void this.send();
      return;
    }
    if (this.failures > 0 && this.timer !== null) {
      return; // đang giãn cách: sửa thêm không làm gửi sớm hơn hay muộn hơn
    }
    this.clearTimer();
    const delay = this.sendRestNow
      ? 0
      : this.failures === 0
        ? DEBOUNCE_MS
        : withJitter(BACKOFF_MS[Math.min(this.failures, BACKOFF_MS.length) - 1]);
    this.sendRestNow = false;
    this.timer = setTimeout(
      () => {
        this.timer = null;
        this.sendNow();
      },
      Math.max(delay, this.host.quota.waitMs()),
    );
  }

  /** Câu bị server từ chối, để riêng cho tới khi học sinh sửa hoặc nộp bài. */
  rejectedIds(): string[] {
    const { answers, questionIds } = this.host.getState();
    return questionIds.filter((id) => this.rejected.get(id) === answers[id].clientSeq);
  }

  /** idle: không còn gì tự gửi. retrying: lần gửi gần nhất lỗi tạm thời, hoặc đang tạm dừng. */
  status(): 'idle' | 'saving' | 'retrying' | 'refused' {
    const state = this.host.getState();
    if (this.refusedSeq > 0 && latestSeq(state) <= this.refusedSeq && unsavedIds(state).length > 0) {
      return 'refused';
    }
    if (!this.hasUnsent()) {
      return 'idle';
    }
    return this.failures > 0 || this.paused ? 'retrying' : 'saving';
  }

  /** Lưu nốt mọi câu, gồm cả câu đang để riêng. Trong lúc chạy thì tự lưu nền tạm nghỉ. */
  async flush({ until, delays, maxFailures }: FlushOptions): Promise<FlushResult> {
    const id = ++this.flushId;
    this.flushing = true;
    this.clearTimer();
    this.rejected.clear();
    this.refusedSeq = 0;
    let failed = 0;
    try {
      while (id === this.flushId) {
        if (this.stopped) return 'ended';
        if (!this.inFlight && !this.hasWork()) {
          return unsavedIds(this.host.getState()).length === 0 ? 'saved' : 'unsaved';
        }
        if (Date.now() >= until) return 'unsaved';
        const outcome = await within(this.send(), until - Date.now());
        if (id !== this.flushId) break;
        if (outcome === undefined || outcome === 'refused') return 'unsaved';
        if (outcome === 'transient') {
          if (++failed >= maxFailures) return 'unsaved';
          await sleep(Math.min(delays[Math.min(failed, delays.length) - 1], Math.max(0, until - Date.now())));
        }
      }
      return 'unsaved';
    } finally {
      if (id === this.flushId) {
        this.flushing = false;
        this.host.onChange();
        this.schedule();
      }
    }
  }

  private isWaiting = (id: string, draft: AnswerDraft) =>
    this.rejected.get(id) !== draft.clientSeq && this.outdated.get(id) !== draft.clientSeq;

  private items(): SaveAnswerItem[] {
    const state = this.host.getState();
    return latestSeq(state) <= this.refusedSeq ? [] : pendingItems(state, this.isWaiting);
  }

  /** Có câu server đang giữ bản mới hơn mà chưa tải về. */
  private needsReload(): boolean {
    const { answers } = this.host.getState();
    return [...this.outdated].some(([id, seq]) => answers[id].clientSeq === seq);
  }

  private hasUnsent(): boolean {
    return this.items().length > 0 || (this.needsReload() && latestSeq(this.host.getState()) > this.refusedSeq);
  }

  private hasWork(): boolean {
    return !this.stopped && !this.paused && this.hasUnsent();
  }

  private sendNow() {
    if (!this.flushing && !this.inFlight && this.hasWork()) {
      void this.send();
    }
  }

  private clearTimer() {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private send(): Promise<Outcome> {
    if (this.inFlight) {
      return this.inFlight;
    }
    this.clearTimer();
    this.sendRestNow = false;
    this.inFlight = (this.needsReload() ? this.reloadOutdated() : this.save()).finally(() => {
      this.inFlight = null;
      if (!this.stopped) {
        this.host.onChange();
        this.schedule();
      }
    });
    this.host.onChange();
    return this.inFlight;
  }

  private async save(): Promise<Outcome> {
    const { host } = this;
    const items = this.items();
    const sentSeq = latestSeq(host.getState());
    host.quota.take();
    try {
      const response = await attemptApi.saveAnswers(host.attemptId, items);
      if (this.stopped) return 'ended';
      this.failures = 0;
      for (const item of host.onSaved(response, items)) {
        this.outdated.set(item.questionId, item.clientSeq);
      }
      // Câu vừa biết là cũ thì tải lại ngay, không chờ thêm nhịp
      this.sendRestNow = this.needsReload();
      host.onResult(null);
      return 'saved';
    } catch (error) {
      return this.failed(toApiError(error), items, sentSeq);
    }
  }

  private async reloadOutdated(): Promise<Outcome> {
    const sentSeq = latestSeq(this.host.getState());
    try {
      await this.host.reload();
      if (this.stopped) return 'ended';
      // Vẫn chưa thấy bản mới hơn (dùng chung một lần tải gửi đi từ trước): lát nữa tải lại
      if (this.needsReload()) {
        this.failures++;
        return 'transient';
      }
      this.failures = 0;
      return 'saved';
    } catch (error) {
      return this.failed(toApiError(error), [], sentSeq);
    }
  }

  private failed(error: ApiError, items: SaveAnswerItem[], sentSeq: number): Outcome {
    const { host } = this;
    if (this.stopped) return 'ended';
    if (isEndedError(error)) {
      this.stop();
      host.onEnded();
      return 'ended';
    }
    if (isRefusal(error)) {
      this.failures = 0;
      host.onResult(error);
      const wrong = rejectedItems(error, items);
      if (wrong.length === 0) {
        this.refusedSeq = sentSeq;
        return 'refused';
      }
      for (const item of wrong) {
        this.rejected.set(item.questionId, item.clientSeq);
      }
      this.sendRestNow = true;
      return 'rejected';
    }
    this.failures++;
    host.onResult(error);
    return 'transient';
  }
}
