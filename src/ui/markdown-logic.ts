/**
 * The small markdown subset typed answers may use (prompts.ts): paragraphs, headings (# and
 * underlined), bullet and numbered lists (a step's lines that go on under it stay in that step;
 * "1. 1. 1." is drawn 1. 2. 3.), bold / italic, inline code, fenced code blocks, links, a line
 * across (---) and small tables (with the columns' alignment, figures to the right).
 * Anything else stays plain text.
 * Our own few lines instead of a library: nothing to licence, and it copes with half-written
 * text while an answer streams in. Pure; tested in __tests__/markdown-test.ts.
 */

export type Span = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  /** `inline code`: shown monospace. */
  code?: boolean;
  /** A web or mail link ([text](url) or a bare https:// address): opened only when tapped. */
  href?: string;
};

/** A table column's alignment: from its rule (:--, :-:, --:), or right for a column of figures. */
export type Align = 'left' | 'center' | 'right';

export type Block =
  | { kind: 'para'; spans: Span[] }
  /** level: 1 for # (or a line underlined ===), 2 for ## (or ---), and so on to 6. */
  | { kind: 'heading'; spans: Span[]; level: number }
  | { kind: 'item'; marker: string; spans: Span[]; indent: number }
  /** A "> quoted" line: drawn with a bar beside it. */
  | { kind: 'quote'; spans: Span[] }
  | { kind: 'table'; header: Span[][]; rows: Span[][][]; align: Align[] }
  /** A line across (---, ***, ___ on a line of its own): a divider, never read out. */
  | { kind: 'rule' }
  /** A fenced ``` block: monospace, kept exactly (no inline marks). lang '' when not given. */
  | { kind: 'code'; lang: string; text: string };

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
/** A line under a one-line paragraph that makes it a heading: === level 1, --- level 2. */
const SETEXT = /^\s{0,3}(={2,}|-{3,})\s*$/;
const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
/** Lines that go on under a list item: indented at least two spaces, not a new item. */
const CONTINUED = /^\s{2,}\S/;
const BULLET = /^(\s*)[-*+•]\s+(.*)$/;
const NUMBERED = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
const TABLE_ROW = /^\s*\|.*\|?\s*$/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const TASK = /^\[( |x|X)\]\s+(.*)$/;
const FENCE = /^\s{0,3}(`{3,}|~{3,})\s*([\w+#.-]*)/;

/** Only these open from a tap (in the phone's browser or mail app); anything else stays text. */
const SAFE_LINK = /^(https?:\/\/|mailto:|tel:)/i;

/** A bare address: trailing punctuation (end of a sentence, a closing bracket) is not part of it. */
const trimUrl = (u: string) => {
  let url = u.replace(/[.,;:!?'"’”]+$/, '');
  // "(see https://x.org/a)": the bracket closes the sentence unless the address opened one.
  while (url.endsWith(')') && (url.match(/\(/g) ?? []).length < (url.match(/\)/g) ?? []).length)
    url = url.slice(0, -1).replace(/[.,;:!?'"’”]+$/, '');
  return url;
};
/**
 * Bold (**x** / __x__), italic (*x* / _x_), `code`, [links](https://…) and bare https:// addresses.
 * Unclosed marks drop.
 */
export function parseInline(text: string): Span[] {
  const out: Span[] = [];
  const re =
    /`([^`]+)`|\[([^\]\n]+)\]\(<?((?:https?:\/\/|mailto:)[^\s<>]+?)>?\)|\b(https?:\/\/[^\s<>`]+)|\*\*(.+?)\*\*|__(.+?)__|(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?!\w)|(?<!\w)_(?!\s)(.+?)(?<!\s)_(?!\w)|(?<![\w.+-])([\w.+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)|(?<![\w+])(\+\d[\d\s().-]{7,}\d|\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4})(?![\w-])/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  const plain = (s: string) => {
    // A mark still open while the answer streams ("**Ste"): hidden, not shown as stars.
    const t = s.replace(/\*\*|__|`/g, '');
    if (t) out.push({ text: t });
  };
  while ((m = re.exec(text))) {
    plain(text.slice(last, m.index));
    let end = m.index + m[0].length;
    if (m[1]) out.push({ text: m[1], code: true });
    else if (m[2] && m[3]) out.push({ text: m[2].replace(/\*\*|__|`/g, ''), href: m[3] });
    else if (m[4]) {
      const url = trimUrl(m[4]);
      end = m.index + url.length;
      re.lastIndex = end;
      if (SAFE_LINK.test(url)) out.push({ text: url, href: url });
      else plain(url);
    } else if (m[9]) out.push({ text: m[9], href: `mailto:${m[9]}` });
    else if (m[10]) {
      const digits = m[10].replace(/[^\d+]/g, '');
      if (digits.replace(/\D/g, '').length >= 7) out.push({ text: m[10], href: `tel:${digits}` });
      else plain(m[10]);
    } else if (m[5] ?? m[6]) out.push({ text: (m[5] ?? m[6])!, bold: true });
    else out.push({ text: (m[7] ?? m[8])!, italic: true });
    last = end;
  }
  plain(text.slice(last));
  return out;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => parseInline(c.trim()));

/** Each column's alignment from the rule line under the header. */
const ruleAlign = (rule: string): (Align | null)[] =>
  rule
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => {
      const t = c.trim();
      const l = t.startsWith(':');
      const r = t.endsWith(':');
      return l && r ? 'center' : r ? 'right' : l ? 'left' : null;
    });

/** A cell that is a figure: an amount, a count, a percentage, a time (any script's digits). */
const FIGURE =
  /^[^\p{L}]*\p{Nd}[\p{Nd}\s.,:'’/%+-]*[^\p{L}]*$|^\p{Sc}?\s?[\p{Nd}.,]+\s?\p{L}{0,3}$/u;
const isFigure = (spans: Span[]) => {
  const t = spans
    .map((x) => x.text)
    .join('')
    .trim();
  return t !== '' && t !== '-' && FIGURE.test(t);
};

/**
 * The alignment of each of [width] columns: the rule's own, else right for a column whose cells
 * are all figures (so amounts line up), else left.
 */
export function columnAlign(rule: string, rows: Span[][][], width: number): Align[] {
  const given = ruleAlign(rule);
  return Array.from({ length: width }, (_, c) => {
    if (given[c]) return given[c]!;
    const col = rows.map((r) => r[c] ?? []).filter((x) => x.length);
    return col.length && col.every(isFigure) ? 'right' : 'left';
  });
}

/** A row cut or padded to the header's width (a model's row can have a cell too many or few). */
const fitRow = (row: Span[][], width: number): Span[][] =>
  Array.from({ length: width }, (_, c) => row[c] ?? []);

/**
 * "1. 1. 1." or "1. 2. 2.": a step's number that does not follow the one before it in the same
 * list is drawn as the next one, as markdown readers do. A list starts again after anything that
 * is not one of its items (a paragraph, a heading) at its own depth.
 */
function renumber(blocks: Block[]): Block[] {
  const last: (number | null)[] = [null, null, null];
  for (const b of blocks) {
    if (b.kind !== 'item') {
      last.fill(null);
      continue;
    }
    // A deeper list ends where its parent's next item is.
    for (let d = b.indent + 1; d < last.length; d++) last[d] = null;
    const n = /^(\d+)\.$/.exec(b.marker);
    if (!n) {
      last[b.indent] = null;
      continue;
    }
    const want = last[b.indent];
    const num = want != null && Number(n[1]) <= want ? want + 1 : Number(n[1]);
    b.marker = `${num}.`;
    last[b.indent] = num;
  }
  return blocks;
}

/** Splits an answer into blocks. Plain text with no markdown gives one paragraph per blank line. */
export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  /** The list item lines may go on under (its words so far), until a blank line or a block. */
  let item: { block: Extract<Block, { kind: 'item' }>; words: string } | null = null;
  const flush = () => {
    if (para.length) blocks.push({ kind: 'para', spans: parseInline(para.join('\n')) });
    para = [];
    item = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // A fenced code block runs to its closing fence (or to the end while the answer streams).
    const f = FENCE.exec(line);
    if (f) {
      flush();
      const close = new RegExp(`^\\s{0,3}${f[1][0] === '`' ? '`' : '~'}{${f[1].length},}\\s*$`);
      const code: string[] = [];
      i++;
      while (i < lines.length && !close.test(lines[i])) code.push(lines[i++]);
      blocks.push({ kind: 'code', lang: f[2] ?? '', text: code.join('\n') });
      continue;
    }
    if (!line.trim()) {
      flush();
      continue;
    }
    // A step's text that goes on, indented, on the next line: still that step.
    if (item && CONTINUED.test(line) && !BULLET.test(line) && !NUMBERED.test(line)) {
      item.words = `${item.words} ${line.trim()}`;
      item.block.spans = parseInline(item.words);
      continue;
    }
    // A one-line paragraph underlined with === or ---: a heading.
    const under = SETEXT.exec(line);
    if (under && para.length === 1 && !item) {
      const words = para[0];
      para = [];
      blocks.push({
        kind: 'heading',
        spans: parseInline(words.trim()),
        level: under[1][0] === '=' ? 1 : 2,
      });
      continue;
    }
    if (RULE.test(line) && !(TABLE_ROW.test(line) && line.includes('|'))) {
      flush();
      blocks.push({ kind: 'rule' });
      continue;
    }
    // A table needs its |---| line under the header (otherwise it is ordinary text).
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush();
      const header = cells(line);
      const rule = lines[i + 1];
      const rows: Span[][][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i]) && lines[i].includes('|')) {
        rows.push(fitRow(cells(lines[i]), header.length));
        i++;
      }
      i--;
      blocks.push({
        kind: 'table',
        header,
        rows,
        align: columnAlign(rule, rows, header.length),
      });
      continue;
    }
    const qt = QUOTE.exec(line);
    if (qt) {
      flush();
      const quoted = [qt[1]];
      while (i + 1 < lines.length && QUOTE.test(lines[i + 1]))
        quoted.push(QUOTE.exec(lines[++i])![1]);
      blocks.push({ kind: 'quote', spans: parseInline(quoted.join('\n').trim()) });
      continue;
    }
    const h = HEADING.exec(line);
    if (h) {
      flush();
      blocks.push({ kind: 'heading', spans: parseInline(h[2]), level: h[1].length });
      continue;
    }
    const b = BULLET.exec(line);
    // "**Bold** start" is not a bullet: the marker needs a space after one star.
    if (b && !/^\s*\*\*/.test(line)) {
      flush();
      // "- [ ] buy milk" / "- [x] done": a checklist, with a box in place of the dot.
      const task = TASK.exec(b[2]);
      const words = task ? task[2] : b[2];
      const block: Extract<Block, { kind: 'item' }> = {
        kind: 'item',
        marker: task ? (task[1] === ' ' ? '☐' : '☑') : '•',
        spans: parseInline(words),
        indent: indentOf(b[1]),
      };
      blocks.push(block);
      item = { block, words };
      continue;
    }
    const n = NUMBERED.exec(line);
    if (n) {
      flush();
      const block: Extract<Block, { kind: 'item' }> = {
        kind: 'item',
        marker: `${n[2]}.`,
        spans: parseInline(n[3]),
        indent: indentOf(n[1]),
      };
      blocks.push(block);
      item = { block, words: n[3] };
      continue;
    }
    // Words straight after a step with no indent start a paragraph of their own.
    if (item) flush();
    para.push(line);
  }
  flush();
  return renumber(blocks);
}

const indentOf = (ws: string) => Math.min(2, Math.floor(ws.replace(/\t/g, '  ').length / 2));

const spanText = (spans: Span[]) => spans.map((s) => s.text).join('');

const columnNames = (header: Span[][]) => header.map((h) => spanText(h).trim());

/** One table row as a screen reader says it ("Plan: Basic, Price: £5"), empty cells left out. */
export function tableRowText(header: Span[][], row: Span[][]): string {
  const names = columnNames(header);
  return row
    .map((cell, c) => {
      const v = spanText(cell).trim();
      return !v ? '' : names[c] ? `${names[c]}: ${v}` : v;
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * A table as it is read out by a screen reader: each row with its column names, so a cell is
 * never heard without what it is; the header alone when there are no rows yet (an answer still
 * streaming).
 */
function tableText(header: Span[][], rows: Span[][][]): string {
  if (!rows.length) return columnNames(header).filter(Boolean).join(', ');
  return rows.map((row) => tableRowText(header, row)).join('\n');
}

/**
 * The words of an answer with the formatting marks taken out, one block per line: the accessible
 * name of an answer bubble (what a screen reader says and a UI dump shows).
 */
export function plainText(text: string): string {
  return parseMarkdown(text)
    .map((b) => {
      switch (b.kind) {
        case 'para':
        case 'heading':
        case 'quote':
          return spanText(b.spans);
        case 'item':
          return `${b.marker} ${spanText(b.spans)}`;
        case 'code':
          return b.text;
        case 'table':
          return tableText(b.header, b.rows);
        case 'rule':
          return '';
      }
    })
    .filter((line) => line.trim())
    .join('\n');
}
