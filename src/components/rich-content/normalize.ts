// Turns question Markdown written for the web (remark-math + KaTeX) into Markdown that react-native-enriched-markdown
// shows with the same meaning. Pure, so it can be tested without a device.

import { engineSafe, estimateLength, splitLatex } from './math';

/**
 * What to do with an inline formula that may be wider than its line (the library clips it):
 * - auto: break at operators, and move to a scrollable block when a piece is still too wide;
 * - wrap: break at operators only;
 * - block: always move to a scrollable block;
 * - keep: hand formulas to the library untouched (no splitting, no Vietnamese letter fix), for comparison on the device.
 */
export type LongMathMode = 'auto' | 'wrap' | 'block' | 'keep';

export interface NormalizeOptions {
  /** `media:<id>` → URL, from the server. Any other image source is dropped, as on the web. */
  media?: Record<string, string> | null;
  /** Origin for relative media URLs such as /api/media/… */
  origin?: string | null;
  longMath?: LongMathMode;
  /** Estimated number of glyphs that fit on one line. */
  maxChars?: number;
  /** Android below 9: block math is drawn blank (library issue #1413), so show it inline. */
  blockAsInline?: boolean;
  missingImage?: string;
}

export interface NormalizedContent {
  markdown: string;
  hasTable: boolean;
  hasBlockMath: boolean;
  /** A formula stays inside its line although it is probably wider than it: the library clips the rest. */
  hasClippedMath: boolean;
}

type Token =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'image'; alt: string; source: string }
  | { type: 'math'; latex: string; display: boolean };

interface Context extends Required<Pick<NormalizeOptions, 'longMath' | 'maxChars' | 'blockAsInline' | 'missingImage'>> {
  media: Record<string, string>;
  origin: string;
  /** Link reference definitions of the whole text: label → target. */
  references: Map<string, string>;
  inTable: boolean;
  inList: boolean;
  inQuote: boolean;
  found: { blockMath: boolean; clippedMath: boolean; /** Moved to the left margin so far. */ blocks: number };
}

/**
 * The library opens or closes math only next to whitespace, punctuation or a symbol. Anything else (letters, digits, ²,
 * combining marks, invisible characters pasted from Word) needs a space. \s is not used: it also matches U+FEFF.
 */
const OPENS_AFTER = /(?:^|[\t\n\v\f\r\p{Zs}\p{P}\p{S}])$/u;
const CLOSES_BEFORE = /^(?:$|[\t\n\v\f\r\p{Zs}\p{P}\p{S}])/u;
/** Room taken by the marker and margin of a list item, and by the border of a quote, in glyphs. */
const LIST_INDENT = 5;
const QUOTE_INDENT = 3;
/** Font size of heading levels 1 to 6 relative to body text, as the library draws them. */
const HEADING_SCALE = [30 / 16, 24 / 16, 20 / 16, 18 / 16, 1, 14 / 16];
const HEADING_LINE = /(?:^|\n) {0,3}(#{1,6})[ \t][^\n]*$/;
const QUOTE_LINE = /^ {0,3}>/;
const FENCE = /^ {0,3}(?:(`{3,})[^`]*|(~{3,}).*)$/;
const DELIMITER_ROW = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const LIST_ITEM = /^\s*(?:[-*+]|\d{1,9}[.)])\s+/;
const REFERENCE = /^ {0,3}\[((?:\\.|[^\\[\]])+)\]:[ \t]*(?:<([^<>\n]*)>|(\S+))/;
/** Raw HTML as CommonMark defines it; the web renders none of it (skipHtml). */
const HTML_TAG =
  /\\[\s\S]|<\/[A-Za-z][A-Za-z0-9-]*\s*>|<[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<!--[\s\S]*?-->/g;

/**
 * Left where a block was moved out of a line or a tag was removed: on the web, what follows was in the middle of a line.
 * If it now starts a line, "- 3" must not become a bullet. guardLines() takes the marks out again.
 */
const MARK = '\u0001';
const MARKS = /\u0001/g;
/** Invisible, stands where something was taken out so that ** next to it still opens or closes. */
const PLACE = '\u200b';
/** What Markdown reads as the start of a block (list, quote, heading, rule, fence, definition, raw HTML). */
const BLOCK_START =
  /^[ \t]*(?:[-+*](?:[ \t]|$)|\d{1,9}[.)](?:[ \t]|$)|>|#{1,6}(?:[ \t]|$)|~{3,}|`{3,}[^`]*$|\[[^\]]*\]:|<(?!https?:|mailto:)|[-=]+[ \t]*$|([-*_])(?:[ \t]*\1){2,}[ \t]*$)/;

export function normalizeContent(content: string, options: NormalizeOptions = {}): NormalizedContent {
  const context: Context = {
    media: options.media ?? {},
    origin: (options.origin ?? '').replace(/\/+$/, ''),
    longMath: options.longMath ?? 'auto',
    maxChars: options.maxChars ?? 36,
    blockAsInline: options.blockAsInline ?? false,
    missingImage: options.missingImage ?? '(ảnh không hiển thị được)',
    references: new Map(),
    inTable: false,
    inList: false,
    inQuote: false,
    found: { blockMath: false, clippedMath: false, blocks: 0 },
  };
  const out: string[] = [];
  let hasTable = false;
  /** A list is open on the web, but here a block moved to the left margin has ended it. */
  let listOpen = false;
  let listEnded = false;

  const lines = content
    .replace(/\r\n?/g, '\n')
    // Never visible; one of them is used as a mark below
    .replace(/[\u0000\u0001]/g, '')
    .split('\n');
  for (const line of lines) {
    const [, label, bracketed, plain] = REFERENCE.exec(line) ?? [];
    if (label && !context.references.has(labelKey(label))) {
      context.references.set(labelKey(label), bracketed ?? plain ?? '');
    }
  }
  let chunk: string[] = [];
  const flush = () => {
    if (chunk.length === 0) {
      return;
    }
    const columns = indentOf(chunk[0]!);
    if (listOpen && listEnded && columns > 0) {
      chunk = chunk.map((line) => unindent(line, columns));
    } else if (hasListItem(chunk)) {
      listOpen = true;
      listEnded = false;
    } else if (columns === 0) {
      listOpen = false;
    }
    const blocksBefore = context.found.blocks;
    const table = chunk.findIndex((line, i) => i > 0 && line.includes('-') && DELIMITER_ROW.test(line) && chunk[i - 1]!.includes('|'));
    const end = table > 0 ? table - 1 : chunk.length;
    if (end > 0) {
      const paragraph = chunk.slice(0, end);
      const inList = hasListItem(paragraph);
      const inQuote = paragraph.some((line) => QUOTE_LINE.test(line));
      const maxChars = context.maxChars - (inList ? LIST_INDENT : 0) - (inQuote ? QUOTE_INDENT : 0);
      out.push(guardLines(renderText(paragraph.join('\n'), { ...context, inList, inQuote, maxChars })));
    }
    if (table > 0) {
      hasTable = true;
      out.push(chunk.slice(table - 1).map((line, i) => (i === 1 ? line : guardLines(renderRow(line, context)))).join('\n'));
    }
    listEnded ||= context.found.blocks > blocksBefore;
    chunk = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const opening = FENCE.exec(line);
    const fence = opening?.[1] ?? opening?.[2];
    if (fence) {
      flush();
      let end = i + 1;
      while (end < lines.length && !isClosingFence(lines[end]!, fence)) {
        end++;
      }
      // Written out at the left margin and always closed, so the library sees the code end where we do
      const code = lines.slice(i + 1, end).map((row) => unindent(row, indentOf(line)));
      out.push([line.trimStart(), ...code, fence].map(hideImageInCode).join('\n'));
      listEnded = true;
      i = end;
      continue;
    }
    if (line.trim() === '$$') {
      const end = lines.findIndex((other, j) => j > i && other.trim() === '$$');
      if (end > i) {
        flush();
        out.push(renderDisplay(lines.slice(i + 1, end).join('\n').trim(), context).trim());
        listEnded = true;
        i = end;
        continue;
      }
    }
    if (line.trim() === '') {
      flush();
      continue;
    }
    chunk.push(line);
  }
  flush();

  return {
    markdown: out.join('\n\n').replace(/\n{3,}/g, '\n\n').trim(),
    hasTable,
    hasBlockMath: context.found.blockMath,
    hasClippedMath: context.found.clippedMath,
  };
}

function isClosingFence(line: string, fence: string): boolean {
  const close = line.trim();
  return close.length >= fence.length && close === fence[0]!.repeat(close.length);
}

/** Whether line `line` is a list item; in the middle of a paragraph only a bullet or number 1 can start a list. */
const isListItem = (line: string, first: boolean, listOpen: boolean) =>
  LIST_ITEM.test(line) && (listOpen || (/^ {0,3}\S/.test(line) && (first || /^\s*(?:[-*+]|1[.)])/.test(line))));

const hasListItem = (lines: string[]) => lines.some((line, i) => isListItem(line, i === 0, false));

/** Columns of white space at the start of a line. */
const indentOf = (line: string) => /^[ \t]*/.exec(line)![0].replace(/\t/g, '    ').length;
const unindent = (line: string, columns: number) => ' '.repeat(Math.max(0, indentOf(line) - columns)) + line.trimStart();

/** Escapes what became the start of a block only because something before it was moved or removed. */
function guardLines(text: string): string {
  const lines = text
    // A line that held only a tag must not leave a blank one, which would end the paragraph
    .replace(/([^\n])\n[ \t]*\u0001+[ \t]*(?=\n|$)/g, '$1')
    .split('\n');
  /** Where the text of the last list item starts; 0 before any list. */
  let listOffset = 0;
  const guard = (marked: string, i: number) => {
    const at = marked.indexOf(MARK);
    const line = marked.replace(MARKS, '');
    if (at >= 0) {
      const start = BLOCK_START.exec(line)?.[0];
      if (start !== undefined && (at < start.length || start === line)) {
        return escapeBlockStart(line.trimStart());
      }
      // Four spaces would make it a code block
      return line.slice(0, at).trim() ? line : line.replace(/^[ \t]+/, ' ');
    }
    const above = lines[i - 1];
    if (!above?.includes(MARK) || above.replace(MARKS, '').trim()) {
      return line;
    }
    // Something moved stood alone above this line, which on the web went on with the same paragraph. There a heading or
    // a bullet still starts a block, but not when indented, nor an empty item, a number other than 1 or a definition.
    if (!listOffset && /^ {0,3}(?:=+|-+)[ \t]*$/.test(line)) {
      return ''; // underlined the paragraph above as a heading
    }
    const body = line.trimStart();
    const indented = indentOf(line) >= listOffset + 4;
    const plain = /^\[[^\]]*\]:/.test(body) || (!listOffset && /^(?:[-+*]|\d{1,9}[.)])[ \t]*$|^(?!1[.)])\d/.test(body));
    // Never left indented: the list it belonged to ended at the moved block, so it would become code
    return indented || plain ? escapeBlockStart(body) : body;
  };
  return lines
    .map((marked, i) => {
      const line = guard(marked, i);
      if (isListItem(line, i === 0, listOffset > 0)) {
        listOffset = LIST_ITEM.exec(line)![0].length;
      }
      return line;
    })
    .join('\n');
}

function escapeBlockStart(line: string): string {
  if (!BLOCK_START.test(line)) {
    return line;
  }
  return line
    .replace(/^(\d+)([.)])/, '$1\\$2')
    .replace(/^(?:~+|`+)/, (run) => run.replace(/./g, '\\$&'))
    .replace(/^[-+*_>#=[<]/, '\\$&');
}

/** Math never crosses a table cell, so every cell is handled on its own. */
function renderRow(row: string, context: Context): string {
  return row
    .split(/(?<!\\)\|/)
    .map((cell) => renderText(cell, { ...context, inTable: true, maxChars: Math.min(context.maxChars, 36) }))
    .join('|');
}

function tokenize(source: string, context: Context): Token[] {
  const tokens: Token[] = [];
  let text = '';
  const push = (token: Token) => {
    if (text) {
      tokens.push({ type: 'text', value: text });
      text = '';
    }
    tokens.push(token);
  };

  for (let i = 0; i < source.length; ) {
    const char = source[i]!;
    if (char === '\\' && i + 1 < source.length) {
      text += source.slice(i, i + 2);
      i += 2;
      continue;
    }
    const image = char === '!' ? readImage(source, i, context.references) : null;
    if (image) {
      push({ type: 'image', alt: image.alt, source: image.source });
      i = image.end;
      continue;
    }
    if (char !== '$' && char !== '`') {
      text += char;
      i++;
      continue;
    }
    let size = 1;
    while (source[i + size] === char) {
      size++;
    }
    const close = char === '$' && size > 2 ? -1 : findRun(source, char, size, i + size);
    if (close < 0) {
      // A lone dollar stays a dollar; escaped so the library cannot pair it with another one
      text += char === '$' ? '\\$'.repeat(size) : source.slice(i, i + size);
      i += size;
      continue;
    }
    if (char === '`') {
      push({ type: 'code', value: source.slice(i, close + size) });
    } else {
      const latex = source.slice(i + size, close).replace(/\n/g, ' ').trim();
      const before = source.slice(0, i);
      const after = source.slice(close + size);
      // $$…$$ is a block only when nothing else is on its lines
      const display = size === 2 && /(^|\n)[ \t]*$/.test(before) && /^[ \t]*($|\n)/.test(after);
      push({ type: 'math', latex, display });
    }
    i = close + size;
  }
  if (text) {
    tokens.push({ type: 'text', value: text });
  }
  return tokens;
}

/** Start of the next run of exactly `size` characters, -1 if none before the end. */
function findRun(source: string, char: string, size: number, from: number): number {
  for (let i = from; i < source.length; i++) {
    if (char === '$' && source[i] === '\\') {
      i++;
      continue;
    }
    if (source[i] !== char) {
      continue;
    }
    let length = 1;
    while (source[i + length] === char) {
      length++;
    }
    if (length === size) {
      return i;
    }
    i += length - 1;
  }
  return -1;
}

const labelKey = (label: string) => label.trim().replace(/\s+/g, ' ').toLowerCase();

/** Target and optional title of ![…](target "title"), from just after the opening parenthesis. */
const TARGET =
  /^\s*(?:<((?:\\.|[^\\<>\n])*)>|((?:\\.|[^\\\s()<]|\((?:\\.|[^\\\s()])*\))(?:\\.|[^\\\s()]|\((?:\\.|[^\\\s()])*\))*))?(?:\s+(?:"(?:\\.|[^\\"])*"|'(?:\\.|[^\\'])*'|\((?:\\.|[^\\()])*\)))?\s*\)/;

/** Reads ![alt](target), ![alt][label], ![label][] or ![label] at `start`; the alt text may hold math, code and brackets. */
function readImage(source: string, start: number, references: Map<string, string>) {
  if (source[start + 1] !== '[') {
    return null;
  }
  const from = start + 2;
  let end = from;
  for (let depth = 1; ; end++) {
    if (end >= source.length) {
      return null;
    }
    const char = source[end]!;
    if (char === '\\') {
      end++;
    } else if (char === '`') {
      let size = 1;
      while (source[end + size] === '`') {
        size++;
      }
      const close = findRun(source, '`', size, end + size);
      end = (close < 0 ? end : close) + size - 1;
    } else if (char === '[') {
      depth++;
    } else if (char === ']' && --depth === 0) {
      break;
    }
  }
  const alt = source.slice(from, end);
  const rest = source.slice(end + 1);
  const target = rest.startsWith('(') ? TARGET.exec(rest.slice(1)) : null;
  if (target) {
    return { alt, source: target[1] ?? target[2] ?? '', end: end + 2 + target[0].length };
  }
  const label = /^\[((?:\\.|[^\\[\]])*)\]/.exec(rest);
  const reference = references.get(labelKey(label?.[1]?.trim() ? label[1] : alt));
  return reference === undefined ? null : { alt, source: reference, end: end + 1 + (label?.[0].length ?? 0) };
}

/** An image the library might still find where we see code or math would be loaded from anywhere: keep "![" apart. */
const hideImageInCode = (code: string) => code.replace(/!\[/g, '!\u200b[');
const hideImageInMath = (latex: string) => latex.replace(/!\s*\[/g, '!{}[');

function renderText(source: string, context: Context): string {
  // Cleaned first: what touches a formula is what is left once raw HTML is gone
  const tokens = tokenize(source, context)
    .map((token): Token => (token.type === 'text' ? { type: 'text', value: cleanText(token.value) } : token))
    .filter((token) => (token.type === 'math' ? token.latex : token.type === 'image' || token.value));
  let out = '';
  /** Images inside bold text or a link go after the paragraph: cutting it in two would show its ** or ]( marks. */
  let after = '';
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token.type === 'image') {
      const image = renderImage(token, context);
      if (context.inTable || context.inList) {
        out += image;
      } else if (insideFormat(tokens, i)) {
        after += `\n\n${image}`;
        out += (out.endsWith('$') ? ' ' : '') + PLACE;
      } else {
        // An image touching text is shrunk to a small icon
        out += `\n\n${image}\n\n${MARK}`;
      }
      continue;
    }
    if (token.type !== 'math') {
      out += token.type === 'code' ? hideImageInCode(token.value) : token.value;
      continue;
    }
    const heading = HEADING_LINE.exec(out)?.[1];
    const line = heading
      ? { ...context, maxChars: Math.floor(context.maxChars / HEADING_SCALE[heading.length - 1]!) }
      : context;
    // A block in the middle of bold or italic text would cut it in two and show its ** marks
    const wantsBlock = (token.display && !context.inTable) || (!heading && asBlock(token.latex, line));
    if (wantsBlock && !insideFormat(tokens, i)) {
      // Punctuation right after a formula moves into the block with it
      const following = tokens[i + 1];
      const punctuation =
        !token.display && following?.type === 'text' ? (/^[.,;:]+/.exec(following.value)?.[0] ?? '') : '';
      out += renderDisplay(token.latex + punctuation, line) + MARK;
      context.found.blocks++;
      if (following?.type === 'text' && punctuation) {
        tokens[i + 1] = { type: 'text', value: following.value.slice(punctuation.length) };
      }
      continue;
    }
    if (!OPENS_AFTER.test(out.replace(/\u0001+$/, '').slice(-2))) {
      out += ' ';
    }
    out += inline(token.display && !context.inTable ? `\\displaystyle ${token.latex}` : token.latex, line);
    const next = tokens.slice(i + 1).find((other) => other.type !== 'text' || other.value.replace(MARKS, ''));
    if (next?.type === 'math' || (next?.type === 'text' && !CLOSES_BEFORE.test(next.value.replace(MARKS, '')))) {
      out += ' ';
    }
  }
  return out + after;
}

const flat = (tokens: Token[]) =>
  tokens
    .map((token) => (token.type === 'text' ? token.value.replace(MARKS, '') : { math: '$', code: '`', image: '!' }[token.type]))
    .join('');

const insideFormat = (tokens: Token[], index: number) => insideEmphasis(tokens, index) || insideLink(tokens, index);

/** Whether token `index` is in the text of a link: [… here …](target). */
function insideLink(tokens: Token[], index: number): boolean {
  let open = 0;
  for (const [mark] of flat(tokens.slice(0, index)).matchAll(/\\[\s\S]|[[\]]/g)) {
    open = mark === '[' ? open + 1 : mark === ']' ? Math.max(0, open - 1) : open;
  }
  const rest = flat(tokens.slice(index + 1));
  for (const match of rest.matchAll(/\\[\s\S]|[[\]]/g)) {
    if (match[0] === '[') {
      open++;
    } else if (match[0] === ']') {
      if (open > 0 && /[([]/.test(rest[match.index + 1] ?? '')) {
        return true;
      }
      open--;
    }
    if (open <= 0) {
      return false;
    }
  }
  return false;
}

/**
 * Whether bold, italic or strikethrough text opened before token `index` is closed after it. Simpler than the CommonMark
 * rules; when unsure it says yes, which only keeps a formula inside its line.
 */
function insideEmphasis(tokens: Token[], index: number): boolean {
  const open: Record<string, number> = { '*': 0, _: 0, '~': 0 };
  /** Returns true when a run closes something still open. */
  const scan = (text: string, stopAtClose: boolean) => {
    for (const match of text.matchAll(/\\[\s\S]|([*_~])\1*/g)) {
      const mark = match[1];
      if (!mark) {
        continue;
      }
      const previous = text[match.index - 1] ?? ' ';
      const next = text[match.index + match[0].length] ?? ' ';
      // Unlike *, an underscore inside a word is only an underscore
      const canClose = /\S/.test(previous) && !(mark === '_' && /[\p{L}\p{N}]/u.test(next));
      const canOpen = /\S/.test(next) && !(mark === '_' && /[\p{L}\p{N}]/u.test(previous));
      if (canClose && open[mark]! > 0) {
        if (stopAtClose) {
          return true;
        }
        open[mark] = Math.max(0, open[mark]! - match[0].length);
      } else if (canOpen && !stopAtClose) {
        open[mark]! += match[0].length;
      }
    }
    return false;
  };
  scan(`${flat(tokens.slice(0, index))}$`, false);
  return scan(`$${flat(tokens.slice(index + 1))}`, true);
}

/** The estimate can be up to 15 % too low: better a break or a "view large" button too many than a hidden formula. */
const ESTIMATE_MARGIN = 1.15;

const isLong = (latex: string, context: Context) => estimateLength(latex) * ESTIMATE_MARGIN > context.maxChars;

function asBlock(latex: string, context: Context): boolean {
  // A block inside a table, a list item or a quote would break their structure
  if (context.inTable || context.inList || context.inQuote || context.blockAsInline) {
    return false;
  }
  if (context.longMath === 'keep' || context.longMath === 'wrap' || !isLong(latex, context)) {
    return false;
  }
  return context.longMath === 'block' || splitLatex(latex).some((part) => isLong(part, context));
}

function inline(latex: string, context: Context): string {
  const parts = context.longMath !== 'keep' && isLong(latex, context) ? splitLatex(latex) : [latex];
  if (parts.some((part) => isLong(part, context))) {
    context.found.clippedMath = true;
  }
  return parts.map((part) => `$${hideImageInMath(context.longMath === 'keep' ? part : engineSafe(part))}$`).join(' ');
}

function renderDisplay(latex: string, context: Context): string {
  if (context.blockAsInline) {
    return `\n\n${inline(`\\displaystyle ${latex}`, context)}\n\n`;
  }
  context.found.blockMath = true;
  return `\n\n$$\n${hideImageInMath(context.longMath === 'keep' ? latex : engineSafe(latex))}\n$$\n\n`;
}

function cleanText(text: string): string {
  return (
    text
      .replace(HTML_TAG, (match) => (match[0] === '\\' ? match : MARK))
      // "**a <br>**" would become "**a **", which is not bold
      .replace(/(?<=\s)\u0001+(?=[*_~]+(?:\s|$))|(?<=(?:\s|^)[*_~]+)\u0001+(?=\s)/g, PLACE)
      // Every real image is a token of its own; whatever else looks like one must not be loaded by the library
      .replace(/\\[\s\S]|!(\u0001*)\[/g, (match, marks: string | undefined) => (marks === undefined ? match : `!${marks}\\[`))
      // An unfinished tag at the start of a line would hide the whole line
      .replace(/^([ \t\u0001]*)<(?=[a-z/!?])(?!https?:|mailto:)/gim, '$1\\<')
      // The library hides ||text|| as a spoiler
      .replace(/\|(\u0001*)(?=\|)/g, '\\|$1')
      .replace(/(\\\|\u0001*)\|/g, '$1\\|')
  );
}

function renderImage({ alt, source }: { alt: string; source: string }, context: Context): string {
  const url = resolveImage(source, context);
  if (!url) {
    return `_${context.missingImage}_`;
  }
  // Read by screen readers only: plain words, nothing that could end the image early
  const label = alt.replace(/[\\`*_$<>[\]|!~]/g, ' ').replace(/\s+/g, ' ').trim();
  return `![${label}](${url.replace(/[\s()<>\\]/g, (char) => `%${char.charCodeAt(0).toString(16).padStart(2, '0')}`)})`;
}

function resolveImage(source: string, context: Context): string | null {
  if (!source.startsWith('media:')) {
    return null;
  }
  const url = context.media[source.slice('media:'.length)];
  if (!url) {
    return null;
  }
  return url.startsWith('/') ? context.origin + url : url;
}
