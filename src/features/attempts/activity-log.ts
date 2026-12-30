import { type ApiError, toApiError } from '@/lib/api/client';
import type { AttemptEvent, AttemptEventType, AttemptQuestion, QuestionTime } from '@/lib/api/types';
import { isRefusal } from './answer-saver';
import { attemptApi } from './api';
import type { WriteQuota } from './write-quota';

const SEND_MS = 15_000;
/** Giới hạn của server cho mỗi lần gửi. */
const MAX_EVENTS = 50;
const MAX_TIMES = 200;

export interface ActivityHost {
  attemptId: string;
  quota: WriteQuota;
  /** Kết quả của mỗi lần gọi server: null = được. */
  onResult: (error: ApiError | null) => void;
}

/**
 * Ghi ngầm việc rời app và thời gian từng câu hiện trên màn hình; chỉ để xem lại, không ảnh hưởng điểm.
 * Gửi mỗi 15 giây (cũng là lần dò mạng khi không có gì để lưu), nhường hạn mức cho việc lưu câu trả lời.
 */
export class ActivityLog {
  private readonly events: AttemptEvent[] = [];
  private readonly totalMs: Record<string, number> = {};
  /** Số giây server đã nhận. */
  private readonly sentSeconds: Record<string, number> = {};
  private currentId: string;
  /** Từ lúc nào câu đang mở được tính giờ; null = không tính (app ở nền, màn đang bị che). */
  private countingFrom: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private sendingEvents = false;
  private sendingTimes: Promise<void> | null = null;
  private hidden = false;
  private paused = false;
  private stopped = false;

  constructor(
    private readonly host: ActivityHost,
    questions: AttemptQuestion[],
    currentId: string,
  ) {
    for (const { id, timeSpentSeconds } of questions) {
      this.totalMs[id] = (timeSpentSeconds ?? 0) * 1000;
      this.sentSeconds[id] = timeSpentSeconds ?? 0;
    }
    this.currentId = currentId;
    this.run();
  }

  setQuestion(questionId: string) {
    this.settle();
    this.currentId = questionId;
  }

  /** App xuống nền: ghi một lần rồi gửi ngay, không chờ hạn mức. */
  hide() {
    // Đang bị che bởi màn đăng nhập lại thì học sinh không ở trong đề: mở trình quản lý mật khẩu không phải là rời bài
    if (this.stopped || this.hidden || this.paused) {
      return;
    }
    this.hidden = true;
    this.record('VISIBILITY_HIDDEN');
    this.run();
    void this.sendEvents();
    void this.sendTimes();
  }

  show() {
    if (this.stopped || !this.hidden) {
      return;
    }
    this.hidden = false;
    this.record('VISIBILITY_VISIBLE');
    this.run();
    if (this.canSend()) {
      void this.sendEvents();
    }
  }

  /** Hết phiên, phải đổi mật khẩu: đề đang bị che nên không tính giờ, và chưa gửi được gì. */
  setPaused(paused: boolean) {
    this.paused = paused;
    this.run();
    if (!paused) {
      this.sendAll();
    }
  }

  stop() {
    this.stopped = true;
    this.run();
  }

  /** Gửi thời gian các câu đã tăng. Lỗi thì lần sau gửi lại tổng mới hơn. */
  sendTimes(): Promise<void> {
    this.sendingTimes ??= this.postTimes().finally(() => {
      this.sendingTimes = null;
    });
    return this.sendingTimes;
  }

  /** Bật / tắt đồng hồ câu và nhịp gửi theo trạng thái hiện tại. */
  private run() {
    this.settle();
    const active = !this.stopped && !this.hidden && !this.paused;
    this.countingFrom = active ? Date.now() : null;
    if (active && this.timer === null) {
      this.timer = setInterval(() => this.sendAll(), SEND_MS);
    } else if (!active && this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Dồn đoạn đang chạy vào tổng của câu đang mở. */
  private settle() {
    if (this.countingFrom !== null) {
      const now = Date.now();
      this.totalMs[this.currentId] += Math.max(0, now - this.countingFrom);
      this.countingFrom = now;
    }
  }

  private record(type: AttemptEventType) {
    this.events.push({ type, clientTime: new Date().toISOString() });
  }

  private canSend() {
    return !this.stopped && !this.paused && this.host.quota.hasSpare();
  }

  private sendAll() {
    if (this.canSend()) {
      void this.sendTimes();
    }
    if (this.events.length > 0 && this.canSend()) {
      void this.sendEvents();
    }
  }

  /** Gửi hết các sự kiện đang chờ; lỗi thì giữ lại, gửi sau với giờ đã ghi. */
  private async sendEvents(): Promise<void> {
    if (this.sendingEvents) {
      return; // lượt đang chạy sẽ gửi luôn sự kiện mới thêm
    }
    this.sendingEvents = true;
    try {
      while (this.events.length > 0 && !this.stopped && !this.paused) {
        const batch = this.events.slice(0, MAX_EVENTS);
        const error = await this.call(attemptApi.events(this.host.attemptId, batch));
        if (error && !isRefusal(error)) {
          return;
        }
        this.events.splice(0, batch.length);
      }
    } finally {
      this.sendingEvents = false;
    }
  }

  private async postTimes(): Promise<void> {
    this.settle();
    const items: QuestionTime[] = Object.entries(this.totalMs)
      .map(([questionId, ms]) => ({ questionId, seconds: Math.floor(ms / 1000) }))
      .filter(({ questionId, seconds }) => seconds > this.sentSeconds[questionId])
      .slice(0, MAX_TIMES);
    if (items.length === 0) {
      return;
    }
    const error = await this.call(attemptApi.questionTimes(this.host.attemptId, items));
    if (!error) {
      for (const { questionId, seconds } of items) {
        this.sentSeconds[questionId] = seconds;
      }
    }
  }

  private async call(request: Promise<unknown>): Promise<ApiError | null> {
    this.host.quota.take();
    const error = await request.then(
      () => null,
      (reason: unknown) => toApiError(reason),
    );
    if (!this.stopped) {
      this.host.onResult(error);
    }
    return error;
  }
}
