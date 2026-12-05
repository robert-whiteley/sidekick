/**
 * An answer's text as the blocks of a document (headings, paragraphs, list items, tables), for
 * the file writers (docx-write.ts, pdf-write.ts) and "save that as …" (engine/save-as.ts). The
 * answer is written as light Markdown by the model; nothing is added or reworded here. Pure.
 */
import { parseMarkdown } from '@/content/markdown-lite';

import type { Scalar, Sheet } from './sheet';

export type DocBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'item'; depth: number; text: string }
  | { type: 'table'; rows: string[][] };

/** Emphasis marks the Markdown reader leaves in place (*word*, __word__) are dropped. */
const clean = (t: string) =>
  t.replace(/(\*\*|__)(.+?)\1/g, '$2').replace(/(^|\s)\*(\S[^*]*)\*/g, '$1$2');

/** Stands in for a "|" written inside a table cell as "\\|" while the rows are split. */
const BAR = '\ue000';
const bars = (t: string) => t.replaceAll(BAR, '|');

/** Consecutive table rows become one table. A cell may hold a "|" written as "\\|". */
export function docBlocks(text: string): DocBlock[] {
  const out: DocBlock[] = [];
  for (const b of parseMarkdown(text.replace(/\r\n?/g, '\n').replace(/\\\|/g, BAR))) {
    if (b.type === 'row') {
      const cells = b.cells.map((c) => bars(clean(c)));
      const last = out.at(-1);
      if (last?.type === 'table') last.rows.push(cells);
      else out.push({ type: 'table', rows: [cells] });
    } else out.push({ ...b, text: bars(clean(b.text)) });
  }
  return out;
}

/** A cell as written: a plain number becomes a number (so sums work), all else stays text. */
export function cellValue(text: string): Scalar {
  const t = text.trim();
  if (/^-?\d+(\.\d+)?$/.test(t) && !/^-?0\d/.test(t)) return Number(t);
  return t;
}

/**
 * The answer as spreadsheet rows: its tables when it has any (one sheet each), else one row per
 * heading, paragraph or list item, in the first column.
 */
export function docSheets(blocks: DocBlock[]): Sheet[] {
  const sheet = (name: string, rows: Scalar[][]): Sheet => ({
    name,
    rows,
    truncated: false,
    formulas: 0,
    uncached: 0,
  });
  const tables = blocks.filter((b) => b.type === 'table');
  if (tables.length)
    return tables.map((t, i) =>
      sheet(
        `Sheet${i + 1}`,
        t.rows.map((r) => r.map(cellValue)),
      ),
    );
  const rows = blocks.flatMap((b) => (b.type === 'table' ? [] : [[cellValue(b.text)]]));
  return [sheet('Sheet1', rows)];
}

/** The answer as plain text: headings on their own line, list items with a dash, tables tabbed. */
export function docText(blocks: DocBlock[]): string {
  const parts = blocks.map((b) => {
    switch (b.type) {
      case 'heading':
        return `${b.text}\n`;
      case 'item':
        return `${'  '.repeat(b.depth)}- ${b.text}`;
      case 'table':
        return `${b.rows.map((r) => r.join('\t')).join('\n')}\n`;
      default:
        return `${b.text}\n`;
    }
  });
  return `${parts
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}
