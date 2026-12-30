import { needsLargeView } from './large-view-logic';

const question = (over: Partial<Parameters<typeof needsLargeView>[0]> = {}): Parameters<typeof needsLargeView>[0] => ({
  content: 'Câu hỏi',
  contentFormat: 'MARKDOWN',
  options: [],
  theoryBasis: null,
  explanation: null,
  ...over,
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
