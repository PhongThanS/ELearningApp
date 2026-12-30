import type { ContentFormat, PlayerOption } from '@/lib/api/types';
import { normalizeContent } from './rich-content/normalize';

interface LargeViewContent {
  content: string;
  contentFormat: ContentFormat;
  options: PlayerOption[];
  theoryBasis?: string | null;
  explanation?: string | null;
}

/**
 * Câu có bảng, công thức riêng dòng hoặc công thức có thể bị cắt thì cần nút "Xem lớn". `maxChars` là số ký tự vừa một
 * dòng của nội dung và của một lựa chọn (hẹp hơn).
 */
export function needsLargeView(question: LargeViewContent, maxChars: { content: number; option: number }): boolean {
  const wide = (text: string | null | undefined, chars: number) => {
    if (!text) return false;
    const result = normalizeContent(text, { maxChars: chars });
    return result.hasTable || result.hasBlockMath || result.hasClippedMath;
  };
  return (
    (question.contentFormat === 'MARKDOWN' && wide(question.content, maxChars.content)) ||
    question.options.some((o) => wide(o.content, maxChars.option)) ||
    wide(question.theoryBasis, maxChars.content) ||
    wide(question.explanation, maxChars.content)
  );
}
