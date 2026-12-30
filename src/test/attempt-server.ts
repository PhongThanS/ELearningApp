import type { InternalAxiosRequestConfig } from 'axios';

import type { Attempt, AttemptEvent, AttemptQuestion, AttemptStatus, QuestionTime, SaveAnswerItem } from '@/lib/api/types';
import { fail, fakeServer, type FakeReply, ok } from './fake-server';

export const START = Date.parse('2026-12-30T03:00:00Z');

type Reply = FakeReply | 'ok' | Promise<FakeReply | 'ok'>;

export interface Save {
  /** Giây kể từ START. */
  at: number;
  ids: string[];
  items: SaveAnswerItem[];
}

export const question = (order: number, over: Partial<AttemptQuestion> = {}): AttemptQuestion => ({
  id: `q${order}`,
  order,
  content: `Câu ${order}`,
  contentFormat: 'MARKDOWN',
  type: 'SINGLE_CHOICE',
  answerDataType: null,
  score: 1,
  options: ['A', 'B', 'C', 'D'].map((code) => ({ code, content: code })),
  answer: { selectedOptions: [], answerText: null, isMarkedForReview: false, clientSeq: 0 },
  expectedLength: null,
  hintAvailable: false,
  timeSpentSeconds: null,
  images: [],
  ...over,
});

export const numberQuestion = (order: number) =>
  question(order, { type: 'FILL_IN', answerDataType: 'NUMBER', options: [] });

export const authUser = (id: string, mustChangePassword = false) => ({
  id,
  userName: id,
  email: '',
  fullName: id,
  roles: ['STUDENT'],
  permissions: [],
  mustChangePassword,
});

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * Backend giả của một lượt thi: giữ câu trả lời theo quy tắc `clientSeq` như AttemptService.cs / ExamAttempt.Apply. Các
 * trường `on…` cho test đổi phản hồi giữa chừng ('ok' = xử lý như thật).
 */
export class AttemptServer {
  attempt: Attempt;
  saves: Save[] = [];
  submits: number[] = [];
  events: AttemptEvent[] = [];
  times: QuestionTime[][] = [];
  gets = 0;
  maxRunning = 0;
  /** Lệch giữa giờ server và giờ máy. */
  skewMs = 0;

  onSave: (items: SaveAnswerItem[]) => Reply = () => 'ok';
  /** Server đã ghi nhưng app không nhận được phản hồi. */
  loseSaveResponse = false;
  onGet: () => Reply = () => 'ok';
  onSubmit: () => Reply = () => 'ok';
  onEvents: () => Reply = () => 'ok';
  onTimes: () => Reply = () => 'ok';
  onHint: () => Reply = () => fail(404, 'NOT_FOUND');
  onLogin: () => FakeReply | Promise<FakeReply> = () => ok({ accessToken: 'token-2', expiresAt: '', user: authUser('u1') });
  onRefresh: () => FakeReply | Promise<FakeReply> = () => fail(401, 'TOKEN_INVALID');
  onChangePassword: () => FakeReply = () => ok({ accessToken: 'token-3', expiresAt: '', user: authUser('u1') });

  private running = 0;

  constructor(questions: AttemptQuestion[]) {
    this.attempt = {
      attemptId: 'a1',
      examId: 'e1',
      examName: 'Đề luyện',
      kind: 'PRACTICE',
      status: 'IN_PROGRESS',
      resumed: false,
      serverTime: '',
      questions,
      media: null,
      hintLimit: null,
      hintsUsed: 0,
    };
    fakeServer.use((config) => this.handle(config));
  }

  answer(id: string) {
    return this.attempt.questions.find((q) => q.id === id)!.answer;
  }

  /** Lượt thi như API trả về lúc này. */
  snapshot(): Attempt {
    return clone({ ...this.attempt, serverTime: this.now() });
  }

  setStatus(status: AttemptStatus) {
    this.attempt.status = status;
  }

  private now = () => new Date(Date.now() + this.skewMs).toISOString();

  private second = () => (Date.now() - START) / 1000;

  private async handle(config: InternalAxiosRequestConfig): Promise<FakeReply> {
    const url = config.url ?? '';
    const body = () => JSON.parse(config.data as string) as Record<string, unknown>;
    if (url === '/auth/login') return this.onLogin();
    if (url === '/auth/refresh') return this.onRefresh();
    if (url === '/auth/logout') return { status: 204 };
    if (url === '/auth/change-password') return this.onChangePassword();
    if (url.endsWith('/start')) return this.reply(this.onGet(), () => ok(this.snapshot()));
    if (url.endsWith('/answers')) return this.save(body().answers as SaveAnswerItem[]);
    if (url.endsWith('/submit')) {
      this.submits.push(this.second());
      return this.reply(this.onSubmit(), () => {
        if (this.attempt.status === 'IN_PROGRESS') this.setStatus('SUBMITTED');
        return ok({ attemptId: 'a1', status: this.attempt.status });
      });
    }
    if (url.endsWith('/events')) {
      return this.reply(this.onEvents(), () => {
        const events = body().events as AttemptEvent[];
        this.events.push(...events);
        return ok({ accepted: events.length });
      });
    }
    if (url.endsWith('/question-times')) {
      return this.reply(this.onTimes(), () => {
        this.times.push(body().items as QuestionTime[]);
        return ok({ updated: 1 });
      });
    }
    if (url.endsWith('/hint')) return this.reply(this.onHint(), () => ok(null));
    if (url === '/student/attempts/a1') {
      this.gets++;
      return this.reply(this.onGet(), () => ok(this.snapshot()));
    }
    return ok(null);
  }

  private async reply(reply: Reply, handle: () => FakeReply): Promise<FakeReply> {
    const value = await reply;
    return value === 'ok' ? handle() : value;
  }

  private async save(items: SaveAnswerItem[]): Promise<FakeReply> {
    this.saves.push({ at: this.second(), ids: items.map((i) => i.questionId), items });
    this.maxRunning = Math.max(this.maxRunning, ++this.running);
    try {
      return await this.reply(this.onSave(items), () => {
        if (this.attempt.status !== 'IN_PROGRESS') return fail(409, 'ATTEMPT_NOT_IN_PROGRESS');
        const answers = items.map((item) => this.apply(item));
        return this.loseSaveResponse ? 'network' : ok({ serverTime: this.now(), answers });
      });
    } finally {
      this.running--;
    }
  }

  private apply({ questionId, clientSeq, selectedOptions, answerText, isMarkedForReview }: SaveAnswerItem) {
    const answer = this.answer(questionId);
    const applied = clientSeq > answer.clientSeq;
    if (applied) {
      Object.assign(answer, {
        selectedOptions,
        answerText: answerText.trim() || null,
        isMarkedForReview,
        clientSeq,
      });
    }
    return { questionId, applied, clientSeq: answer.clientSeq };
  }
}
