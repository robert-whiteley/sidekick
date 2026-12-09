/**
 * The small markdown subset typed answers may use (prompts.ts): paragraphs, headings, bullet and
 * numbered lists, bold / italic, inline code, fenced code blocks, links and small tables.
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

export type Block =
  | { kind: 'para'; spans: Span[] }
  | { kind: 'heading'; spans: Span[] }
  | { kind: 'item'; marker: string; spans: Span[]; indent: number }
  /** A "> quoted" line: drawn with a bar beside it. */
  | { kind: 'quote'; spans: Span[] }
  | { kind: 'table'; header: Span[][]; rows: Span[][][] }
  /** A fenced ``` block: monospace, kept exactly (no inline marks). lang '' when not given. */
  | { kind: 'code'; lang: string; text: string };

const HEADING = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/;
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

/** Splits an answer into blocks. Plain text with no markdown gives one paragraph per blank line. */
export function parseMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: 'para', spans: parseInline(para.join('\n')) });
    para = [];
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
    // A table needs its |---| line under the header (otherwise it is ordinary text).
    if (TABLE_ROW.test(line) && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1])) {
      flush();
      const header = cells(line);
      const rows: Span[][][] = [];
      i += 2;
      while (i < lines.length && TABLE_ROW.test(lines[i]) && lines[i].includes('|')) {
        rows.push(cells(lines[i]));
        i++;
      }
      i--;
      blocks.push({ kind: 'table', header, rows });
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
      blocks.push({ kind: 'heading', spans: parseInline(h[1]) });
      continue;
    }
    const b = BULLET.exec(line);
    // "**Bold** start" is not a bullet: the marker needs a space after one star.
    if (b && !/^\s*\*\*/.test(line)) {
      flush();
      // "- [ ] buy milk" / "- [x] done": a checklist, with a box in place of the dot.
      const task = TASK.exec(b[2]);
      blocks.push({
        kind: 'item',
        marker: task ? (task[1] === ' ' ? '☐' : '☑') : '•',
        spans: parseInline(task ? task[2] : b[2]),
        indent: indentOf(b[1]),
      });
      continue;
    }
    const n = NUMBERED.exec(line);
    if (n) {
      flush();
      blocks.push({
        kind: 'item',
        marker: `${n[2]}.`,
        spans: parseInline(n[3]),
        indent: indentOf(n[1]),
      });
      continue;
    }
    para.push(line);
  }
  flush();
  return blocks;
}

const indentOf = (ws: string) => Math.min(2, Math.floor(ws.replace(/\t/g, '  ').length / 2));

const spanText = (spans: Span[]) => spans.map((s) => s.text).join('');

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
          return [b.header, ...b.rows].map((row) => row.map(spanText).join(', ')).join('\n');
      }
    })
    .filter((line) => line.trim())
    .join('\n');
}
