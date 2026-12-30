import { attemptOutcome, canOpenResult, evaluateScore } from './attempt-logic';

const attempt = (over: Partial<Parameters<typeof attemptOutcome>[0]>): Parameters<typeof attemptOutcome>[0] => ({
  status: 'SUBMITTED',
  scoreVisible: true,
  totalScore: 8,
  maxScore: 10,
  percentage: 80,
  pendingManualGrading: false,
  ...over,
});

it('đánh giá theo thang 10 của web', () => {
  expect([4.99, 5, 6.99, 7, 8, 8.01, 8.99, 9].map(evaluateScore)).toEqual([
    'FAILED',
    'PASSED',
    'PASSED',
    'FAIR',
    'FAIR',
    'GOOD',
    'GOOD',
    'EXCELLENT',
  ]);
});

it('được xem điểm: có điểm và đánh giá, kể cả điểm 0', () => {
  expect(attemptOutcome(attempt({}))).toEqual({ kind: 'SCORED', totalScore: 8, maxScore: 10, evaluation: 'FAIR' });
  expect(attemptOutcome(attempt({ status: 'AUTO_SUBMITTED', totalScore: 0, percentage: 0 }))).toMatchObject({
    kind: 'SCORED',
    totalScore: 0,
    evaluation: 'FAILED',
  });
});

it('scoreVisible = false: không lộ điểm hay đánh giá, kể cả khi dữ liệu có sẵn điểm', () => {
  expect(attemptOutcome(attempt({ scoreVisible: false }))).toEqual({ kind: 'SCORE_HIDDEN' });
  expect(attemptOutcome(attempt({ scoreVisible: false, pendingManualGrading: true }))).toEqual({ kind: 'GRADING' });
});

it('lượt đang làm và lượt đã hủy không có điểm', () => {
  expect(attemptOutcome(attempt({ status: 'IN_PROGRESS' }))).toEqual({ kind: 'IN_PROGRESS' });
  expect(attemptOutcome(attempt({ status: 'CANCELLED' }))).toEqual({ kind: 'CANCELLED' });
});

it.each([
  ['SUBMITTED', true],
  ['AUTO_SUBMITTED', true],
  ['IN_PROGRESS', false],
  ['CANCELLED', false],
] as const)('lượt %s bấm mở Kết quả được: %s', (status, expected) => {
  expect(canOpenResult(status)).toBe(expected);
});
