// Pure helpers for LaTeX source: estimate its rendered width and split it where TeX would allow a line break.

/** Relations: TeX puts the space on both sides, so the text space between two parts stands in for the right one. */
const RELATIONS = new Set([
  '=', '<', '>', '\\le', '\\leq', '\\leqslant', '\\ge', '\\geq', '\\geqslant', '\\ne', '\\neq', '\\approx', '\\equiv',
  '\\sim', '\\in', '\\notin', '\\subset', '\\subseteq', '\\to', '\\rightarrow', '\\longrightarrow', '\\Rightarrow',
  '\\Longrightarrow', '\\Leftrightarrow', '\\Longleftrightarrow', '\\iff', '\\implies', '\\mapsto',
]);
const BINARY = new Set(['+', '-', '\\cdot', '\\times', '\\pm', '\\mp', '\\cup', '\\cap', '\\div']);
const SPACES = new Set(['\\quad', '\\qquad']);
/** These change how the rest of the formula is typeset: splitting would change the meaning. */
const UNSPLITTABLE = /\\(?:color|over|atop|choose|not)(?![a-zA-Z])/;

/** Drawn as words, with a space after them. */
const FUNCTIONS =
  /\\(arcsin|arccos|arctan|arccot|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|log|ln|lg|exp|lim|max|min|sup|inf|det|gcd|deg|dim|ker|arg)(?![a-zA-Z])/g;
/** Environments that align at & without a gap; the others put 1em between columns. */
const TIGHT_COLUMNS = /^(?:aligned|align|split|alignat)\*?$/;

/**
 * Rough width in glyphs of half an em; only used to decide whether a formula may not fit on one line. Weights were
 * checked against RaTeX: too low hides the end of a formula, too high only breaks or moves it without need.
 */
export function estimateLength(latex: string): number {
  let source = latex.normalize('NFC');
  let previous = '';
  // Innermost pieces first: each is replaced by as many "x" as it is wide
  while (previous !== source) {
    previous = source;
    source = source
      .replace(ENVIRONMENT, (_, name: string, body: string) => glyphs(environmentWidth(name, body)))
      .replace(FRACTION, (_, top: string, bottom: string) => glyphs(Math.max(widthOf(top), widthOf(bottom))))
      // Sub- and superscripts are set at 0.7 of the size
      .replace(/([_^])\s*\{([^{}\\]*)\}/g, (_, script: string, body: string) => script + glyphs(widthOf(body) * 0.7));
  }
  return Math.ceil(Math.max(...source.split('\\\\').map(widthOf)));
}

/** An environment without another one inside, with its column specification left out. */
const ENVIRONMENT = /\\begin\{([a-zA-Z]+\*?)\}(?:\{[^{}]*\})?((?:(?!\\begin\{)[\s\S])*?)\\end\{\1\}/g;
const FRACTION = /\\[dtc]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g;

/** Spaces do not count; without them "\cdot" in front would swallow the letters: "\cdotxxx" reads as one command. */
const glyphs = (width: number) => ` ${'x'.repeat(Math.ceil(width))} `;

/** Every column is as wide as its widest cell. */
function environmentWidth(name: string, body: string): number {
  const columns: number[] = [];
  for (const row of body.split('\\\\')) {
    row.split(/(?<!\\)&/).forEach((cell, i) => {
      columns[i] = Math.max(columns[i] ?? 0, widthOf(cell));
    });
  }
  const gaps = TIGHT_COLUMNS.test(name) ? 0 : 2 * (columns.length - 1);
  // Brackets of pmatrix, cases…, or the side bearings of an array
  return columns.reduce((sum, width) => sum + width, gaps + 2);
}

/** Width of LaTeX on a single row, without environments. */
function widthOf(row: string): number {
  const visible = row
    .replace(FUNCTIONS, ' $1x ')
    // The root sign itself takes room
    .replace(/\\sqrt(?![a-zA-Z])/g, ' xx ')
    .replace(
      /\\(?:left|right|big|Big|bigg|Bigg|displaystyle|textstyle|limits|nolimits|text|mathrm|mathbf|mathbb|mathcal|mathit|operatorname|overrightarrow|vec|overline|widehat|hat)(?![a-zA-Z])/g,
      '',
    )
    .replace(/\\[a-zA-Z]+/g, (command) => (RELATIONS.has(command) || BINARY.has(command) ? '=' : 'x'))
    .replace(/\\[{}|]/g, 'x')
    .replace(/\\./g, '')
    .replace(/[{}^_&\s]/g, '');
  const operators = visible.match(/[=<>+-]/g)?.length ?? 0;
  const capitals = visible.match(/[A-Z]/g)?.length ?? 0;
  // Spaces around operators take room too
  return visible.length + operators * 1.5 + capitals * 0.6;
}

/** Vietnamese letters RaTeX 0.1.15 / 0.1.16 draws as the bare base letter ("đường" → "đưong"), without any error. */
const DROPPED_LETTERS = /[ẬậẶặỆệỘộỚớỜờỠỡỨứỪừỮữ]/;
/** Vietnamese letters missing from the math fonts: the phone draws them with its own font. */
const PHONE_FONT_LETTERS =
  /[ẢảẠạẲẳẶặẨẩẬậĐđẺẻẸẹỂểỆệỈỉỊịỎỏỌọỔổỘộƠơỚớỜờỞởỠỡỢợỦủỤụƯưỨứỪừỬửỮữỰựỶỷỴỵ]/g;

/**
 * Makes the engine draw Vietnamese letters whole. It takes every letter of the phone's font for a low, narrow "x" and the
 * library cuts the drawing at the size the engine reports, so marks above and below were lost. An invisible strut next
 * to the letter (so it shrinks with it in a subscript) reserves their height; capitals also get room on the right.
 */
export function engineSafe(latex: string): string {
  return latex.normalize('NFC').replace(PHONE_FONT_LETTERS, (letter) => {
    const capital = letter === letter.toUpperCase();
    // \char"XXXX keeps the whole letter
    const glyph = DROPPED_LETTERS.test(letter) ? `\\char"${letter.codePointAt(0)!.toString(16).toUpperCase()}` : letter;
    // Not \kern: the engine cannot read a length inside \ce
    const room = capital && !/[ỈỊ]/.test(letter) ? '\\;' : '';
    // The bracket reaches as low as a dot below, "ấ" and "Ấ" higher than any mark; the engine measures these correctly
    return `{${glyph}${room}\\vphantom{(${capital ? 'Ấ' : 'ấ'}}}`;
  });
}

const TOKEN = /\\[a-zA-Z]+|\\.|\s+|./gsu;

/**
 * Splits at top level after relations, binary operators and list separators, like KaTeX breaks inline math on the web.
 * Never splits inside braces, brackets, \left…\right or environments. Returns [latex] when there is no safe point.
 */
export function splitLatex(latex: string): string[] {
  if (UNSPLITTABLE.test(latex)) {
    return [latex];
  }
  const tokens = latex.match(TOKEN) ?? [];
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  let delimiter = false;
  /** Last non-space token, to tell a binary minus from a sign. */
  let previous = '';

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    current += token;
    if (/^\s+$/.test(token)) {
      continue;
    }
    // The delimiter right after \left or \right belongs to it and is not counted
    if (delimiter) {
      delimiter = false;
      previous = token;
      continue;
    }
    if (token === '\\left' || token === '\\right') {
      depth += token === '\\left' ? 1 : -1;
      delimiter = true;
    } else if (['{', '(', '[', '\\{', '\\begin'].includes(token)) {
      // \begin{x} also opens a brace pair, which closes itself
      depth += 1;
    } else if (['}', ')', ']', '\\}'].includes(token)) {
      depth -= 1;
    } else if (token === '\\end') {
      depth -= 1;
    } else if (depth === 0 && isBreak(token, previous, tokens, i)) {
      parts.push(BINARY.has(token) ? `${current.trim()}{}` : current.trim());
      current = '';
    }
    previous = token;
  }
  if (current.trim()) {
    parts.push(current.trim());
  }
  if (parts.length < 2) {
    return [latex];
  }
  const style = /^\s*(\\displaystyle)(?![a-zA-Z])/.exec(latex)?.[1];
  return style ? parts.map((part, i) => (i === 0 ? part : `${style} ${part}`)) : parts;
}

function isBreak(token: string, previous: string, tokens: string[], index: number): boolean {
  const rest = tokens.slice(index + 1);
  const next = rest.find((t) => !/^\s+$/.test(t));
  // Nothing to move to the next line, or a sub/superscript attached to the operator
  if (next === undefined || next === '^' || next === '_' || previous === '^' || previous === '_' || previous === '') {
    return false;
  }
  if (RELATIONS.has(token)) {
    return !RELATIONS.has(next);
  }
  if (BINARY.has(token)) {
    // A sign (-1, = -x, (+2)) is not a break point
    return !(RELATIONS.has(previous) || BINARY.has(previous) || ['{', '(', '[', ',', ';'].includes(previous));
  }
  if (token === ',' || token === ';') {
    // "3,5" is a Vietnamese decimal number
    return /^\s|^\\/.test(rest[0] ?? '');
  }
  return SPACES.has(token);
}
