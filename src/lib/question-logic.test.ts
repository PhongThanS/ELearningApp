import { absoluteUrl, chooseStatement, contentImageUrls, isClassicTrueFalse, readStatements } from './question-logic';

const options = (...codes: string[]) => codes.map((code) => ({ code, content: `Ý ${code}` }));

it('Đúng / Sai kiểu cũ nhận theo mã TRUE, FALSE', () => {
  expect(isClassicTrueFalse(options('TRUE', 'FALSE'))).toBe(true);
  expect(isClassicTrueFalse([])).toBe(true);
  expect(isClassicTrueFalse(options('A', 'B'))).toBe(false);
  expect(isClassicTrueFalse(options('A'))).toBe(false);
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

describe('chọn từng ý của câu Đúng / Sai nhiều ý', () => {
  const empty = { selectedOptions: [], answerText: null };

  it('"Sai" khác với "chưa chọn"; đổi ý thì ghi đè', () => {
    const first = chooseStatement(empty, 'B', false);
    expect(first).toEqual({ selectedOptions: [], answerText: '{"B":false}' });
    const second = chooseStatement(first, 'a', true);
    expect(second).toEqual({ selectedOptions: ['A'], answerText: '{"A":true,"B":false}' });
    expect(readStatements(second).get('C')).toBeUndefined();
    expect(chooseStatement(second, 'A', false)).toEqual({ selectedOptions: [], answerText: '{"A":false,"B":false}' });
  });

  it('bài cũ chỉ có mã đã chọn: giữ các ý đó là Đúng khi chọn thêm', () => {
    expect(chooseStatement({ selectedOptions: ['C'], answerText: null }, 'A', false)).toEqual({
      selectedOptions: ['C'],
      answerText: '{"A":false,"C":true}',
    });
  });
});
