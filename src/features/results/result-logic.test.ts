import type { ReviewQuestion, StudentResult } from '@/lib/api/types';

import {
  absoluteUrl,
  contentImageUrls,
  fillInKey,
  forcedReason,
  isClassicTrueFalse,
  isSlow,
  needsLargeView,
  questionStatus,
  resultErrorState,
  resultView,
  reviewQuestions,
  statementRows,
} from './result-logic';

const question = (over: Partial<ReviewQuestion> = {}): ReviewQuestion => ({
  id: 'q1',
  order: 1,
  content: 'Câu hỏi',
  contentFormat: 'MARKDOWN',
  type: 'SINGLE_CHOICE',
  answerDataType: null,
  maxScore: 1,
  options: [],
  selectedOptions: [],
  answerText: null,
  correctOptions: [],
  acceptedAnswers: [],
  correctAnswerNumber: null,
  isCorrect: false,
  score: 0,
  isVoided: false,
  explanation: null,
  manualComment: null,
  theoryBasis: null,
  timeSpentSeconds: null,
  slowThresholdSeconds: null,
  images: [],
  gradedImages: [],
  ...over,
});

const result = (over: Partial<StudentResult> = {}): StudentResult => ({
  attemptId: 'a1',
  examId: 'e1',
  examName: 'Kiểm tra',
  attemptNumber: 1,
  status: 'SUBMITTED',
  submitReason: 'STUDENT',
  submittedAt: '2026-12-30T12:47:00Z',
  durationSeconds: 2292,
  scoreVisible: true,
  totalScore: 8.5,
  maxScore: 10,
  percentage: 85,
  correctCount: 34,
  totalQuestion: 40,
  passed: true,
  reviewAvailable: true,
  reviewAvailableAt: null,
  questions: [question({ id: 'q2', order: 2 }), question()],
  pendingManualGrading: false,
  ...over,
});

/** Server không cho xem điểm: mọi trường điểm là null. */
const hidden: Partial<StudentResult> = {
  scoreVisible: false,
  totalScore: null,
  maxScore: null,
  percentage: null,
  correctCount: null,
  passed: null,
  reviewAvailable: false,
  questions: null,
};

describe('bảng thiết kế 3.8', () => {
  it('có điểm, được xem lại: thẻ điểm và danh sách câu theo thứ tự', () => {
    expect(resultView(result())).toEqual({
      kind: 'SCORED',
      totalScore: 8.5,
      maxScore: 10,
      percentage: 85,
      passed: true,
      correct: { correct: 34, wrong: 6, total: 40 },
      durationSeconds: 2292,
      reviewFrom: null,
    });
    expect(reviewQuestions(result())?.map((q) => q.order)).toEqual([1, 2]);
  });

  it.each([
    ['2027-01-02T00:00:00Z', '2027-01-02T00:00:00Z'],
    [null, null],
  ])('có điểm, chưa cho xem lại (mốc %s): thẻ điểm, không có câu', (reviewAvailableAt, reviewFrom) => {
    const value = result({ reviewAvailable: false, questions: null, reviewAvailableAt });
    expect(resultView(value)).toMatchObject({ kind: 'SCORED', reviewFrom });
    expect(reviewQuestions(value)).toBeNull();
  });

  it('đang chấm: không có điểm; có autoScore thì hiện đúng phần tự động chấm', () => {
    const pending = { ...hidden, pendingManualGrading: true };
    expect(resultView(result({ ...pending, autoScore: 6, autoMaxScore: 7 }))).toEqual({
      kind: 'GRADING',
      auto: { score: 6, maxScore: 7 },
    });
    expect(resultView(result({ ...pending, autoScore: null, autoMaxScore: null }))).toEqual({
      kind: 'GRADING',
      auto: null,
    });
  });

  it.each(['2027-01-02T00:00:00Z', null])('chưa công bố điểm (mốc %s): chỉ có mốc công bố', (reviewAvailableAt) => {
    // Kể cả server lỡ gửi autoScore: ngoài trạng thái chờ chấm, không hiện điểm nào
    const value = result({ ...hidden, reviewAvailableAt, autoScore: 6, autoMaxScore: 7 });
    expect(resultView(value)).toEqual({ kind: 'HIDDEN', until: reviewAvailableAt });
    expect(reviewQuestions(value)).toBeNull();
  });

  it('không phải tự nộp thì ghi lý do', () => {
    expect(forcedReason(result())).toBeNull();
    expect(forcedReason(result({ submitReason: null }))).toBeNull();
    expect(forcedReason(result({ submitReason: 'TIME_EXPIRED' }))).toBe('TIME_EXPIRED');
    expect(forcedReason(result({ submitReason: 'FORCED_BY_ADMIN' }))).toBe('FORCED_BY_ADMIN');
  });

  it('còn đang làm, không tìm thấy, lỗi khác', () => {
    expect(resultErrorState({ status: 409, code: 'RESULT_NOT_AVAILABLE' })).toBe('IN_PROGRESS');
    expect(resultErrorState({ status: 404, code: 'ATTEMPT_NOT_FOUND' })).toBe('NOT_FOUND');
    expect(resultErrorState({ status: 0, code: 'NETWORK_ERROR' })).toBeNull();
    expect(resultErrorState({ status: 500, code: 'UNKNOWN' })).toBeNull();
  });

  it('lượt đã hủy: không điểm, không ghi "chưa công bố", không xem lại', () => {
    const value = result({ ...hidden, status: 'CANCELLED' });
    expect(resultView(value)).toEqual({ kind: 'CANCELLED' });
    expect(resultView(result({ status: 'CANCELLED' }))).toEqual({ kind: 'CANCELLED' });
    expect(reviewQuestions(result({ status: 'CANCELLED' }))).toBeNull();
  });
});

it('xem lại cần đủ: server cho xem lại, cho xem điểm, và có câu', () => {
  expect(reviewQuestions(result({ reviewAvailable: false }))).toBeNull();
  expect(reviewQuestions(result({ scoreVisible: false }))).toBeNull();
  expect(reviewQuestions(result({ questions: null }))).toBeNull();
  expect(reviewQuestions(result({ questions: [] }))).toBeNull();
});

it.each([
  [{ isCorrect: true }, 'CORRECT'],
  [{ isCorrect: false }, 'WRONG'],
  [{ isCorrect: true, isVoided: true }, 'VOIDED'],
  [{ type: 'ESSAY', maxScore: 2 }, 'ESSAY'],
  [{ type: 'ESSAY', maxScore: 0, isVoided: true }, 'ESSAY'],
  [{ type: 'ESSAY', maxScore: 2, isVoided: true }, 'VOIDED'],
] as const)('trạng thái câu %j: %s (như web)', (over, status) => {
  expect(questionStatus(question(over))).toBe(status);
});

const options = (...codes: string[]) => codes.map((code) => ({ code, content: `Ý ${code}` }));

it('Đúng / Sai kiểu cũ nhận theo mã TRUE, FALSE', () => {
  expect(isClassicTrueFalse(options('TRUE', 'FALSE'))).toBe(true);
  expect(isClassicTrueFalse([])).toBe(true);
  expect(isClassicTrueFalse(options('A', 'B'))).toBe(false);
  expect(isClassicTrueFalse(options('A'))).toBe(false);
});

describe('Đúng / Sai nhiều ý: đọc bài làm như server chấm', () => {
  const base = { options: options('A', 'B', 'C'), correctOptions: ['A', 'B'], selectedOptions: [] as string[] };
  const picked = (answerText: string | null, selectedOptions: string[] = []) =>
    statementRows({ ...base, answerText, selectedOptions }).map((row) => row.picked);

  it('JSON: từng ý, ý không có là chưa chọn', () => {
    const rows = statementRows({ ...base, answerText: '{"a": true, "B": false}' });
    expect(rows.map((r) => [r.picked, r.answer])).toEqual([
      [true, true],
      [false, true],
      [undefined, false],
    ]);
  });

  it('không có JSON: mã đã chọn là Đúng, ý còn lại là chưa chọn chứ không phải Sai', () => {
    expect(picked(null, ['B'])).toEqual([undefined, true, undefined]);
    expect(picked(null)).toEqual([undefined, undefined, undefined]);
  });

  it('JSON sai dạng thì bỏ qua', () => {
    expect(picked('{"A": "true"}', ['C'])).toEqual([undefined, undefined, true]);
    expect(picked('{hỏng')).toEqual([undefined, undefined, undefined]);
  });
});

it('đáp án câu điền: số dùng dấu phẩy, không làm tròn; chữ lấy đáp án đầu', () => {
  expect(fillInKey(question({ answerDataType: 'NUMBER', correctAnswerNumber: 3.14159 }))).toBe('3,14159');
  expect(fillInKey(question({ answerDataType: 'NUMBER' }))).toBe('');
  expect(fillInKey(question({ answerDataType: 'TEXT', acceptedAnswers: ['Hà Nội', 'Ha Noi'] }))).toBe('Hà Nội');
});

it('làm lâu khi vượt ngưỡng', () => {
  expect(isSlow({ timeSpentSeconds: 121, slowThresholdSeconds: 120 })).toBe(true);
  expect(isSlow({ timeSpentSeconds: 120, slowThresholdSeconds: 120 })).toBe(false);
  expect(isSlow({ timeSpentSeconds: 500, slowThresholdSeconds: null })).toBe(false);
  expect(isSlow({ timeSpentSeconds: null, slowThresholdSeconds: 120 })).toBe(false);
});

it('link ảnh trong nội dung: ghép gốc máy chủ, bỏ trùng và id không có link', () => {
  const media = { 'aa-1': '/api/media/aa-1?sig=x', 'bb-2': 'https://cdn.test/b.png' };
  const texts = ['![h](media:aa-1) ![](media:cc-3)', null, '![](media:aa-1) ![](media:bb-2)'];
  expect(contentImageUrls(texts, media, 'http://host:8099')).toEqual([
    'http://host:8099/api/media/aa-1?sig=x',
    'https://cdn.test/b.png',
  ]);
  expect(contentImageUrls(texts, null, 'http://host')).toEqual([]);
  expect(absoluteUrl('/api/attempt-images/1', 'https://sclass.vn')).toBe('https://sclass.vn/api/attempt-images/1');
});

describe('nút "Xem lớn"', () => {
  const chars = { content: 40, option: 32 };
  it('câu ngắn thì không có', () => {
    const value = question({ content: 'Tính $1+1$', options: [{ code: 'A', content: '$2$' }] });
    expect(needsLargeView(value, chars)).toBe(false);
  });

  it.each([
    ['bảng', { content: '| a | b |\n|---|---|\n| 1 | 2 |' }],
    ['công thức riêng dòng', { content: 'Tính\n$$\\int_0^1 x\\,dx$$' }],
    ['công thức riêng dòng ở lựa chọn', { options: [{ code: 'A', content: '$$x^2$$' }] }],
    ['bảng ở lời giải', { explanation: '| a |\n|---|\n| 1 |' }],
    ['công thức dài không ngắt được', { content: `Cho $\\begin{pmatrix} ${'a & '.repeat(20)}a \\end{pmatrix}$` }],
  ])('%s thì có', (_, over) => {
    expect(needsLargeView(question(over), chars)).toBe(true);
  });
});
