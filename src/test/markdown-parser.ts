import createParser from 'react-native-enriched-markdown/src/web/wasm/md4c';

export interface MarkdownNode {
  type: string;
  content?: string;
  attributes?: Record<string, string>;
  children?: MarkdownNode[];
}

/** The parser the library runs on the phone (same C++ code, WASM build shipped in the package). */
export async function loadMarkdownParser(): Promise<(markdown: string) => MarkdownNode> {
  const parser = await createParser();
  const parse = parser.cwrap('parseMarkdown', 'string', ['string', ...Array<string>(9).fill('number')]);
  // underline, latexMath, superscript, subscript, highlight, hard breaks, blank lines, admonitions, autolinks:
  // the values RichContent ends up with
  return (markdown) => JSON.parse(parse(markdown, 0, 1, 0, 0, 0, 0, 0, 0, 1) as string) as MarkdownNode;
}

const flatten = (node: MarkdownNode): MarkdownNode[] => [node, ...(node.children ?? []).flatMap(flatten)];
const contentOf = (node: MarkdownNode) =>
  flatten(node)
    .map((n) => n.content ?? '')
    .join('');

export const formulasOf = (root: MarkdownNode) =>
  flatten(root)
    .filter((node) => node.type.startsWith('LatexMath'))
    .map(contentOf);

/** Everything shown as text: formulas and the alternative text of images are left out. */
export function textOf(node: MarkdownNode): string {
  if (node.type === 'LineBreak' || node.type === 'SoftBreak') {
    return '\n';
  }
  return node.type.startsWith('LatexMath') || node.type === 'Image'
    ? ''
    : (node.content ?? '') + (node.children ?? []).map(textOf).join('');
}
