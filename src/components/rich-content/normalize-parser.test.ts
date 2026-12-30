// Checks the normalized Markdown with the library's own parser: what it does not recognise is shown as raw $ or **.
import { formulasOf, loadMarkdownParser, type MarkdownNode, textOf } from '@/test/markdown-parser';

import { normalizeContent, type NormalizeOptions } from './normalize';

let parse: (markdown: string) => MarkdownNode;
beforeAll(async () => {
  parse = await loadMarkdownParser();
});

const show = (content: string, options?: NormalizeOptions) => {
  const result = normalizeContent(content, options);
  const root = parse(result.markdown);
  return { ...result, root, formulas: formulasOf(root), text: textOf(root) };
};

const tooLong = '\\left(x^3 - 3x^2 + 2x - 1 + 4x^5 - 6x^6 + 12345 - 67890 + 99999999\\right)';

describe('BUG-01: formulas touching any character', () => {
  it.each(['\u200b', '\u200c', '\u00ad', '\ufeff', '²', '³', '¹', '½', '¼', 'µ', 'ℝ', 'ℕ', 'ℤ', '①', 'Ⅱ', 'ⁿ', 'ₙ', '中', 'Ж', 'đ', '𝑥', '\u0301'])(
    'is still a formula next to %j',
    (char) => {
      expect(show(`Dài ${char}$x^2$${char} nhé`).formulas).toEqual(['x^2']);
    },
  );

  it('works for every character of the basic plane, on both sides', () => {
    const failed: string[] = [];
    for (let code = 0x21; code <= 0xffff; code++) {
      const char = String.fromCharCode(code);
      // Surrogates are not characters; the others are Markdown or math syntax themselves
      if ((code >= 0xd800 && code <= 0xdfff) || '$`\\<'.includes(char)) {
        continue;
      }
      if (show(`A ${char}$x$${char} B`).formulas.length !== 1) {
        failed.push(code.toString(16));
      }
    }
    expect(failed).toEqual([]);
  });

  it('looks past raw HTML, which is removed', () => {
    expect(show('$x$<b>là</b>$y$<i></i>$z$').formulas).toEqual(['x', 'y', 'z']);
  });
});

describe('BUG-02: a long formula inside formatted text', () => {
  it.each([
    ['bold', `**đề $${tooLong}$ hết**`, 'Strong'],
    ['italic', `*đề $${tooLong}$ hết*`, 'Emphasis'],
    ['underscores', `__đề $${tooLong}$ hết__`, 'Strong'],
    ['a bold display formula', `**đề\n$$${tooLong}$$\nhết**`, 'Strong'],
    ['a heading', `## đề $${tooLong}$ hết`, 'Heading'],
    ['a quote', `> đề $${tooLong}$ hết`, 'Blockquote'],
  ])('%s keeps its format around the formula', (_, content, type) => {
    const { root, text, formulas, hasClippedMath } = show(content);
    expect(formulas).toHaveLength(1);
    expect(text.replace(/\s+/g, ' ').trim()).toBe('đề hết');
    expect(root.children).toHaveLength(1);
    const top = root.children![0]!;
    const formatted = type === 'Strong' || type === 'Emphasis' ? top.children![0]! : top;
    expect(formatted.type).toBe(type);
    expect(textOf(formatted)).toContain('hết');
    expect(hasClippedMath).toBe(true);
  });

  it('still moves the formula to a block when the formatted text is elsewhere', () => {
    for (const content of [`**Câu 1** $${tooLong}$ **hết**`, `5 * 3 $${tooLong}$ 2 * 4`, `a_1 $${tooLong}$ b_2`]) {
      const { hasBlockMath, hasClippedMath } = show(content);
      expect([hasBlockMath, hasClippedMath]).toEqual([true, false]);
    }
  });

  it('a heading does not affect the lines below it', () => {
    expect(show(`## Câu 1\nCho $${tooLong}$`).hasBlockMath).toBe(true);
  });
});

// Moving a formula or an image to its own block, or dropping raw HTML, puts text from the middle of a line at its start.
// It must stay text there: "- 3 > 0" is not a bullet.
describe('BUG-07: text after something that was moved or removed', () => {
  const media = { a: '/api/media/a' };
  const types = (node: MarkdownNode): string[] => [node.type, ...(node.children ?? []).flatMap(types)];
  const BLOCKS = /List|Quote|Heading|Thematic|Code|Table/;
  const movers = {
    'a long formula': `$${tooLong}$`,
    'two long formulas': `$${tooLong}$ $${tooLong}$`,
    'an image': '![h](media:a)',
    'an image with math in its text': '![đồ thị $y=x$ [1]](media:a)',
    'a removed tag': '\n<b></b>',
  };
  const starts = [
    '- 3 > 0 là', '+ 1', '* 2', '-', '+', '*', '> 0', '>= 2', '# 1', '### 1', '2) b', '1. b', '12. b', '1.', '---', '- - -', '***', '___',
    '===', '~~~', '~~~ a', '```', '[1]: abc', '<div a', '<x',
  ];

  describe.each(Object.entries(movers))('after %s', (_, mover) => {
    it.each(starts)('%j stays text', (start) => {
      for (const space of ['', ' ', '      ', '\t']) {
        for (const options of [{ media }, { media, blockAsInline: true }]) {
          const { root, text } = show(`Cho ${mover}${space}${start}`, options);
          // U+200B is an invisible stand-in for a removed tag
          expect(text.replace(/[\s\u200b]/g, '')).toBe(`Cho${start.replace(/\s/g, '')}`);
          expect(types(root).filter((type) => BLOCKS.test(type))).toEqual([]);
        }
      }
    });
  });

  it('keeps the minus sign of the reported example', () => {
    const { text } = show('Điều kiện $\\left(x^3-3x^2+2x-1+4x^5-6x^6+12345-67890\\right)$ - 3 > 0 là');
    expect(text).toContain('- 3 > 0 là');
  });

  it.each(['$$y$$', '![h](media:a)'])('the line below a lone %s still belongs to the paragraph', (mover) => {
    for (const next of ['2) b', '12. b', '+', '[1]: abc', '     - 3', '     # 1', '     $x$ là']) {
      const { root, text, formulas } = show(`Cho\n${mover}\n${next}`, { media });
      expect(text.replace(/\s/g, '')).toBe(`Cho${next.replace(/\$x\$|\s/g, '')}`);
      expect(formulas).toHaveLength((mover === '$$y$$' ? 1 : 0) + (next.includes('$') ? 1 : 0));
      expect(types(root).filter((type) => BLOCKS.test(type))).toEqual([]);
    }
  });

  it('indented text below a block in a list item stays text', () => {
    expect(show('- mục\n$$y$$\n      - 3 > 0').text.replace(/\s/g, '')).toBe('mục-3>0');
    expect(show('1. mục\n$$y$$\n       # 1').text.replace(/\s/g, '')).toBe('mục#1');
  });

  it('real lists, quotes and headings below it are kept', () => {
    for (const mover of ['$$y$$', '![h](media:a)']) {
      expect(types(show(`Cho\n${mover}\n- a\n- b`, { media }).root).filter((type) => type === 'ListItem')).toHaveLength(2);
      expect(types(show(`Cho\n${mover}\n> a`, { media }).root)).toContain('Blockquote');
      expect(types(show(`Cho\n${mover}\n# a`, { media }).root)).toContain('Heading');
    }
  });

  it('text of a list item does not turn into code when a block ends the list', () => {
    for (const block of ['$$y$$', '$$\n    y\n    $$', '```\n    y\n    ```']) {
      const { root, formulas } = show(`- a\n    ${block}\n\n    Suy ra $x$\n\n    - **b**`);
      expect(formulas).toContain('x');
      expect(types(root)).toContain('Strong');
      expect(types(root).filter((type) => type === 'CodeBlock')).toHaveLength(block.startsWith('`') ? 1 : 0);
    }
  });

  it.each([
    ['**Hình ![h](media:a)**', 'Strong'],
    ['**![h](media:a) hình**', 'Strong'],
    ['**Hình\n![h](media:a)\nbên**', 'Strong'],
    ['**Câu 1 <br>**', 'Strong'],
    ['[xem ![h](media:a)](http://a.vn)', 'Link'],
    [`[xem $${tooLong}$ nhé](http://a.vn)`, 'Link'],
  ])('%j is not cut in two', (content, type) => {
    const { root, text } = show(content, { media });
    expect(types(root)).toContain(type);
    expect(text).not.toMatch(/\*|\]\(/);
    expect(types(root).filter((t) => t === 'Image')).toHaveLength(content.includes('media:') ? 1 : 0);
  });
});

describe('BUG-06: every way to write an image goes through the filter', () => {
  const urls = (node: MarkdownNode): string[] => [
    ...(node.type === 'Image' ? [node.attributes?.url ?? ''] : []),
    ...(node.children ?? []).flatMap(urls),
  ];
  const ways = (target: string) => [
    `![a](${target})`,
    `![đồ thị $y=x$](${target})`,
    `![hình [1]](${target})`,
    `![a \`c\`](${target})`,
    `![a](${target} 't')`,
    `![a](${target} (t))`,
    `![a](<${target}> "t")`,
    `![a\nb](\n${target}\n)`,
    `![a][r]\n\n[r]: ${target}`,
    `![r][]\n\n[r]: ${target} "t"`,
    `![R]\n\n[r]: <${target}>`,
  ];
  const options = { media: { a: '/api/media/a' }, origin: 'http://10.0.2.2:5199' };

  it.each(ways('media:a'))('%j is shown', (content) => {
    expect(urls(show(content, options).root)).toEqual(['http://10.0.2.2:5199/api/media/a']);
  });

  it.each([
    ...ways('https://sclass.vn/x.png'),
    '!<b></b>[a](https://sclass.vn/x.png)',
    '$a ![b$](https://sclass.vn/x.png)',
    '\u00a0```\n![a](https://sclass.vn/x.png)',
    '``` a`b\n![a](https://sclass.vn/x.png)',
    '- a\n  ```\nb ![a](https://sclass.vn/x.png)',
    '> ```\n![a](https://sclass.vn/x.png)\n```',
    '| a |\n|---|\n| ![a](https://sclass.vn/x.png) |',
    '<img src="https://sclass.vn/x.png">',
  ])('%j never reaches the library as an image', (content) => {
    for (const longMath of ['auto', 'keep'] as const) {
      expect(urls(show(content, { ...options, longMath }).root)).toEqual([]);
    }
  });
});

// BUG-10: \; and the strut must reach the math engine as written
it('hands formulas with Vietnamese letters over unchanged', () => {
  const expected = '\\text{{Đ\\;\\vphantom{(Ấ}}{ạ\\vphantom{(ấ}}t}';
  for (const content of ['Kết quả $\\text{Đạt}$ nhé', '- **a $\\text{Đạt}$**', '| a |\n|---|\n| $\\text{Đạt}$ |', '$$\n\\text{Đạt}\n$$']) {
    expect(show(content).formulas.map((latex) => latex.trim())).toEqual([expected]);
  }
});
