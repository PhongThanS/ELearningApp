import type { AnswerState, PlayerOption } from '@/lib/api/types';

// Quy tắc về nội dung và câu trả lời dùng chung cho màn làm bài và màn xem lại.

/** Đúng / Sai kiểu cũ: một mệnh đề, hai lựa chọn mã TRUE / FALSE (hoặc không có lựa chọn). */
export function isClassicTrueFalse(options: PlayerOption[]): boolean {
  if (options.length === 0) return true;
  const codes = options.map((o) => o.code.toUpperCase()).sort();
  return codes.join(',') === 'FALSE,TRUE';
}

type StatementAnswer = Pick<AnswerState, 'selectedOptions' | 'answerText'>;

/**
 * Các ý đã chọn của câu Đúng / Sai nhiều ý (mã viết hoa → Đúng / Sai), đọc đúng như cách server chấm (TrueFalseGrader):
 * JSON trong `answerText`; không có JSON thì mã đã chọn là "Đúng", các ý còn lại là chưa chọn, không suy thành "Sai".
 */
export function readStatements({ selectedOptions, answerText }: StatementAnswer): Map<string, boolean> {
  return readChoices(answerText) ?? new Map(selectedOptions.map((code) => [code.toUpperCase(), true]));
}

/** Chọn Đúng hoặc Sai cho một ý. Gửi lên server: mã các ý chọn Đúng, và JSON đủ mọi ý đã chọn (cùng dạng với web). */
export function chooseStatement(
  answer: StatementAnswer,
  code: string,
  value: boolean,
): { selectedOptions: string[]; answerText: string } {
  const choices = [...readStatements(answer).set(code.toUpperCase(), value)].sort(([a], [b]) => (a < b ? -1 : 1));
  return {
    selectedOptions: choices.filter(([, picked]) => picked).map(([key]) => key),
    answerText: JSON.stringify(Object.fromEntries(choices)),
  };
}

/** null khi không phải JSON object chỉ gồm true / false. */
function readChoices(text: string | null): Map<string, boolean> | null {
  if (!text?.trimStart().startsWith('{')) return null;
  try {
    const entries = Object.entries(JSON.parse(text) as Record<string, unknown>);
    if (!entries.every(([, value]) => typeof value === 'boolean')) return null;
    return new Map(entries.map(([code, value]) => [code.toUpperCase(), value as boolean]));
  } catch {
    return null;
  }
}

/** Link ảnh mà các đoạn nội dung tham chiếu (`media:<id>`), để kiểm ảnh nào tải lỗi. */
export function contentImageUrls(
  texts: (string | null)[],
  media: Record<string, string> | null | undefined,
  origin: string | null,
): string[] {
  const ids = texts.flatMap((text) => [...(text ?? '').matchAll(/media:([A-Za-z0-9-]+)/g)].map((match) => match[1]));
  const urls = ids.map((id) => media?.[id]).filter((url): url is string => !!url);
  return [...new Set(urls)].map((url) => absoluteUrl(url, origin));
}

/** Server trả link tương đối (`/api/media/…`, `/api/attempt-images/…`). */
export function absoluteUrl(url: string, origin: string | null): string {
  return url.startsWith('/') ? (origin ?? '') + url : url;
}
