import { estimateLength, splitLatex } from './math';
import { normalizeContent, type NormalizeOptions } from './normalize';

const md = (content: string, options?: NormalizeOptions) => normalizeContent(content, options).markdown;

describe('dollar signs next to letters', () => {
  it('adds the space the library needs so the formula is still math, as on the web', () => {
    expect(md('Hàm số$y=x$đồng biến')).toBe('Hàm số $y=x$ đồng biến');
    expect(md('Cho $m$th và 2$x$')).toBe('Cho $m$ th và 2 $x$');
    expect(md('$a$ và$b$')).toBe('$a$ và $b$');
  });

  it('leaves punctuation and symbols alone', () => {
    expect(md('Góc ($60$°), tìm $x$.')).toBe('Góc ($60$°), tìm $x$.');
  });

  it('keeps a lone dollar as text', () => {
    expect(md('Giá 5$ một quyển')).toBe('Giá 5\\$ một quyển');
    expect(md('Đã thoát \\$ rồi')).toBe('Đã thoát \\$ rồi');
  });

  it('does not touch code', () => {
    expect(md('Lệnh `echo $PATH || true` và\n\n```\n$a || b$\n```')).toBe(
      'Lệnh `echo $PATH || true` và\n\n```\n$a || b$\n```',
    );
  });
});

describe('library-specific syntax', () => {
  it('escapes || outside math so it is not hidden as a spoiler', () => {
    expect(md('Chọn ||x|| đúng, $||a||$')).toBe('Chọn \\|\\|x\\|\\| đúng, $||a||$');
  });

  it('keeps empty table cells', () => {
    const table = '| a || c |\n|---|---|---|\n| 1 |$x$ | 3 |';
    expect(md(table)).toBe(table);
    expect(normalizeContent(table).hasTable).toBe(true);
  });

  it('drops raw HTML like the web, but not comparisons', () => {
    expect(md('Dòng<br>mới <u>gạch</u>, x<y và $a<b>c$')).toBe('Dòngmới gạch, x<y và $a<b>c$');
  });
});

describe('images', () => {
  const media = { abc: '/api/media/abc?exp=1&sig=2' };

  it('resolves media ids against the server origin and puts the image on its own paragraph', () => {
    expect(md('Xem hình ![đồ thị](media:abc) sau đó', { media, origin: 'https://example.test/' })).toBe(
      'Xem hình \n\n![đồ thị](https://example.test/api/media/abc?exp=1&sig=2)\n\n sau đó',
    );
  });

  it('drops unknown ids and outside images', () => {
    expect(md('![a](media:zzz)', { media })).toBe('_(ảnh không hiển thị được)_');
    expect(md('![a](https://evil.test/x.png)', { media })).toBe('_(ảnh không hiển thị được)_');
  });
});

describe('block math', () => {
  it('puts $$…$$ on its own paragraph and reports it', () => {
    const result = normalizeContent('Tính\n$$\\int_0^1 x dx$$\nrồi chọn');
    expect(result.markdown).toBe('Tính\n\n$$\n\\int_0^1 x dx\n$$\n\nrồi chọn');
    expect(result.hasBlockMath).toBe(true);
    expect(md('$$\na=b\n\nc\n$$')).toBe('$$\na=b\n\nc\n$$');
  });

  it('keeps $$…$$ inside a sentence inline, as the web does', () => {
    expect(md('Vì $$x=1$$ nên')).toBe('Vì $x=1$ nên');
  });

  it('shows block math inline on Android below 9', () => {
    const result = normalizeContent('$$\\frac{1}{2}$$', { blockAsInline: true });
    expect(result.markdown).toBe('$\\displaystyle \\frac{1}{2}$');
    expect(result.hasBlockMath).toBe(false);
  });
});

describe('inline formulas wider than the line', () => {
  const long = 'S = a_1 + a_2 + a_3 + a_4 + a_5 + a_6 + a_7 + a_8 + a_9 + a_{10}';

  it('breaks at operators so the text can wrap', () => {
    const out = md(`Tổng $${long}$ là`, { maxChars: 20 });
    expect(out.startsWith('Tổng $S =$ $a_1 +{}$ $a_2 +{}$')).toBe(true);
    expect(out).not.toContain('$$');
    expect(out.endsWith('$a_{10}$ là')).toBe(true);
  });

  it('moves a formula that cannot be broken into a scrollable block, keeping its punctuation', () => {
    const matrix = '\\begin{pmatrix} 1111111111 & 2222222222 & 3333333333 \\end{pmatrix}';
    expect(md(`Ma trận $${matrix}$. Tính`, { maxChars: 20 })).toBe(`Ma trận \n\n$$\n${matrix}.\n$$\n\n Tính`);
  });

  it('never creates a block inside a table or a list', () => {
    expect(md(`| x |\n|---|\n| $${long}$ |`, { maxChars: 20, longMath: 'block' })).not.toContain('$$');
    expect(md(`- $${long}$`, { maxChars: 20, longMath: 'block' })).not.toContain('$$');
  });

  // BUG-03: the viewer offers "view large" from this flag
  it('reports a formula that stays inside its line but may be cut off', () => {
    const wide = `\\begin{pmatrix} ${[1, 2, 3, 4, 5].map((i) => `a_{1${i}}+b_{1${i}}`).join(' & ')} \\end{pmatrix}`;
    const clipped = (content: string, options?: NormalizeOptions) => normalizeContent(content, options).hasClippedMath;
    expect(clipped(`- ma trận $${wide}$`)).toBe(true);
    expect(clipped(`| x |\n|---|\n| $${wide}$ |`)).toBe(true);
    expect(clipped(`$${wide}$`, { longMath: 'wrap' })).toBe(true);
    expect(clipped(`$${long}$`, { longMath: 'keep' })).toBe(true);
    // Moved to a scrollable block, broken into pieces, or short: nothing is cut off
    expect(clipped(`Ma trận $${wide}$`)).toBe(false);
    expect(clipped(`- $${long}$`)).toBe(false);
    expect(clipped('- $x^2$')).toBe(false);
  });

  // BUG-12: 49 half ems wide but estimated at 46, so a line of 47 (411dp) kept it whole and nearly all of it was lost
  it('BUG-12: breaks a formula that is only estimated to fit', () => {
    const sum = `S=1+${[2, 4, 8, 16, 32, 64, 128, 256, 512].map((n) => `\\dfrac{1}{${n}}`).join('+')}`;
    expect(estimateLength(sum)).toBeLessThan(47);
    for (const blockAsInline of [false, true]) {
      const { markdown, hasClippedMath } = normalizeContent(`cho tổng $${sum}$. Giá trị`, { maxChars: 47, blockAsInline });
      expect(markdown.match(/\$[^$]+\$/g)).toHaveLength(11);
      expect(hasClippedMath).toBe(false);
    }
  });

  it('BUG-12: moves a formula without a break point to a block when it is only estimated to fit', () => {
    const matrix = '\\begin{pmatrix} 1111111111 & 2222222222 & 3333333333 \\end{pmatrix}';
    const maxChars = Math.ceil(estimateLength(matrix) * 1.1);
    expect(normalizeContent(`Cho $${matrix}$ nhé`, { maxChars }).hasBlockMath).toBe(true);
    expect(normalizeContent(`Cho $${matrix}$ nhé`, { maxChars, blockAsInline: true }).hasClippedMath).toBe(true);
  });

  it('can be left as the library draws it, for comparison', () => {
    expect(md(`$${long}$`, { maxChars: 20, longMath: 'keep' })).toBe(`$${long}$`);
  });
});

describe('splitLatex', () => {
  it('does not split signs, decimals or anything inside brackets', () => {
    expect(splitLatex('x = -1')).toEqual(['x =', '-1']);
    expect(splitLatex('3,5')).toEqual(['3,5']);
    expect(splitLatex('f(x+1)')).toEqual(['f(x+1)']);
    expect(splitLatex('\\left( a+b \\right)')).toEqual(['\\left( a+b \\right)']);
    expect(splitLatex('\\frac{a+b}{c}')).toEqual(['\\frac{a+b}{c}']);
    expect(splitLatex('\\begin{cases} a=1 \\\\ b=2 \\end{cases}')).toHaveLength(1);
    expect(splitLatex('x^-1')).toEqual(['x^-1']);
  });

  it('loses no symbol', () => {
    const latex = '\\left\\{ 1; 2 \\right\\} \\cup [3; +\\infty) \\Rightarrow x \\ge 0, y \\le 1';
    expect(splitLatex(latex).join('').replace(/\{\}|\s/g, '')).toBe(latex.replace(/\s/g, ''));
  });

  const system = '\\left\\{\\begin{array}{l} x+y=10 \\\\ 2x-y=4 \\end{array}\\right.';

  it('a chain of systems wider than the line is broken between them', () => {
    const chain = Array(3).fill(system).join('\\Leftrightarrow ');
    expect(md(`Ta có $${chain}$`, { maxChars: 33 }).match(/\$[^$]+\$/g)).toHaveLength(3);
  });

  // Real widths from RaTeX 0.1.15, in half ems
  it.each([
    ['\\begin{pmatrix} 1 & 2 & 3 & 4 & 5 & 6 & 7 & 8 & 9 & 10 \\end{pmatrix}', 30.8],
    ['\\cos 2\\alpha=\\cos^2\\alpha-\\sin^2\\alpha=2\\cos^2\\alpha-1=1-2\\sin^2\\alpha', 45.2],
    ['\\sqrt{x+1}+\\sqrt{x+2}+\\sqrt{x+3}', 23.7],
    // BUG-08: systems of equations one after another
    [Array(3).fill(system).join('\\Leftrightarrow '), 44.6],
  ])('does not underestimate %s', (latex, width) => {
    expect(estimateLength(latex) * 1.12).toBeGreaterThanOrEqual(width);
  });

  // BUG-09: a command written right before a fraction, a root, a system or a function used to swallow its width
  it.each(['\\Rightarrow', '\\cdot', '\\alpha', '\\in'])('a piece glued to %s is as wide as one after a space', (command) => {
    for (const piece of [
      '\\dfrac{x^2+2x+3+4x^3}{2}', '\\frac{1}{x+1}', '\\sqrt{x+1}', '\\begin{cases} x+y=1 \\\\ x-y=0 \\end{cases}', system,
      '\\sin x', '\\log_2 x', '\\lim_{x\\to 0} x', '\\text{abc}', '\\mathrm{abc}', '\\overrightarrow{AB}', '\\left(x+1\\right)', '\\{1;2\\}',
    ]) {
      expect(estimateLength(`${command}${piece}`)).toBe(estimateLength(`${command} ${piece}`));
      expect(estimateLength(`${command}${piece}`)).toBeGreaterThan(estimateLength(piece));
    }
  });

  it('BUG-09: the reported formula is broken after the arrow instead of being cut off', () => {
    const wide = 'f(x)=0\\Rightarrow\\dfrac{x^2+2x+3+4x^3+5x^4+6x^5+7x^6+8x^7}{2}';
    // 48 half ems wide in RaTeX
    expect(estimateLength(wide)).toBeGreaterThanOrEqual(43);
    expect(md(`$${wide}$`, { maxChars: 45 }).match(/\$[^$]+\$/g)!.length).toBeGreaterThan(1);
    // On a narrower phone the fraction itself may not fit
    expect(normalizeContent(`$${wide}$`, { maxChars: 41 })).toMatchObject({ hasBlockMath: true, hasClippedMath: false });
  });

  it('counts a fraction by its longer half', () => {
    expect(estimateLength('\\frac{abcdef}{a}')).toBe(6);
  });
});

describe('Vietnamese letters inside formulas', () => {
  // BUG-10: reserves the height of the marks (measured with the real engine in spike/letter-marks-check.mjs)
  const strut = '\\vphantom{(ấ}';

  it('spells out the letters the math engine would draw without their marks', () => {
    expect(md('$\\text{hường}$')).toBe(`$\\text{h{ư${strut}}{\\char"1EDD${strut}}ng}$`);
    expect(md('$$\n\\text{Một}\n$$')).toContain(`M{\\char"1ED9${strut}}t`);
    expect(md('$\\text{Ứng}$')).toContain('{\\char"1EE8\\;\\vphantom{(Ấ}}ng');
  });

  it('accepts decomposed input, leaves other letters and text outside formulas alone', () => {
    expect(md(`$\\text{${'một'.normalize('NFD')}}$`)).toBe(`$\\text{m{\\char"1ED9${strut}}t}$`);
    expect(md('Một $\\text{nếu có}$')).toBe('Một $\\text{nếu có}$');
  });
});
