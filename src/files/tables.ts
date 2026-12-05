/**
 * The tables of an answer as typed spreadsheet cells, for the files made from answers
 * (engine/save-as.ts): real numbers, dates and formulas instead of text, so the file adds up in
 * Excel. The model writes a light Markdown table; code reads each cell the way the CSV reader
 * does (sheet.ts), column by column, and never rewords one. Pure.
 */
import type { DocBlock } from './doc-blocks';
import { FormulaError, runFormula, type Value } from './formula';
import {
  columnMonthFirst,
  csvValue,
  formatValue,
  msFromSerial,
  parseNumber,
  type Scalar,
  type Sheet,
  XDate,
  XErr,
} from './sheet';
import { type WriteCell, type WriteSheet, XFormula, XStyled } from './xlsx-write';

/** One table as written, and the heading above it (its sheet's name). */
export type DocTable = { name: string; rows: string[][] };

/**
 * The answer's tables, each named by the heading just before it. With no table, every heading,
 * paragraph and list item is a row of one column, so nothing is lost.
 */
export function docTables(blocks: DocBlock[]): DocTable[] {
  const out: DocTable[] = [];
  let heading = '';
  for (const b of blocks) {
    if (b.type === 'heading') heading = b.text;
    else if (b.type === 'table') {
      out.push({ name: heading, rows: b.rows });
      heading = '';
    }
  }
  if (out.length) return out;
  const rows = blocks.flatMap((b) => (b.type === 'table' ? [] : [[b.text]]));
  return [{ name: '', rows }];
}

const MONEY = /^[-+(]?\s?([$€£¥₹])|([$€£¥₹])\)?$/;

/** The Excel number format of a number written with a currency sign or a per cent sign. */
function formatOf(raw: string): string | null {
  const s = raw.trim();
  if (s.endsWith('%')) {
    const decimals = /[.,](\d+)\s?%$/.exec(s)?.[1].length ?? 0;
    return decimals ? `0.${'0'.repeat(Math.min(decimals, 6))}%` : '0%';
  }
  const m = MONEY.exec(s);
  if (!m) return null;
  return m[1] ? `"${m[1]}"#,##0.00` : `#,##0.00 "${m[2]}"`;
}

/** Whether a column writes its decimals with a comma ("12,50"), judged on all its cells. */
function decimalComma(values: string[]): boolean {
  let comma = 0;
  let point = 0;
  for (const v of values) {
    if (/\d,\d{1,2}(\D*)$/.test(v) && !/\d,\d{3}/.test(v)) comma++;
    else if (/\d\.\d{1,2}(\D*)$/.test(v) && !/\d\.\d{3}/.test(v)) point++;
  }
  return comma > 0 && point === 0;
}

/**
 * A table's cells as values: the first row is the header (text); under it a cell starting with
 * "=" is a formula, and dates, numbers, money and per cent are read as such. Codes with leading
 * zeros and anything else stay text, as written.
 */
function typedRows(rows: string[][]): WriteCell[][] {
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  const body = rows.slice(1);
  const cols = Array.from({ length: width }, (_, c) => {
    const values = body.map((r) => r[c] ?? '');
    return { monthFirst: columnMonthFirst(values, false), comma: decimalComma(values) };
  });
  return rows.map((r, i) =>
    r.map((raw, c): WriteCell => {
      const s = raw.trim();
      if (i === 0 || !s) return s || null;
      if (s.startsWith('=') && s.length > 1) return new XFormula(s);
      const v = csvValue(s, cols[c].monthFirst, cols[c].comma);
      if (typeof v === 'number') {
        const fmt = formatOf(s);
        // parseNumber is asked again without the sign's help only to keep the two in step.
        return fmt && parseNumber(s, cols[c].comma) != null ? new XStyled(v, fmt) : v;
      }
      return typeof v === 'string' ? s : v;
    }),
  );
}

const plainValue = (v: WriteCell): Scalar =>
  v instanceof XFormula ? v.cached : v instanceof XStyled ? v.value : v;

const scalarResult = (v: Value): Scalar | undefined =>
  typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' || v instanceof XDate
    ? v
    : undefined;

/**
 * The answer's tables as workbook sheets. Each formula's result is worked out here with the
 * app's own formula engine (formula.ts) and saved beside it, so apps that don't recalculate (a
 * phone's preview, Sidekick's own reader) still show the number; Excel works it out again.
 */
export function docWorkbook(blocks: DocBlock[], now = Date.now()): WriteSheet[] {
  const sheets: WriteSheet[] = docTables(blocks).map((t, i) => ({
    name: t.name || `Sheet${i + 1}`,
    rows: typedRows(t.rows),
  }));
  const values = (): Sheet[] =>
    sheets.map((s) => ({
      name: s.name,
      rows: s.rows.map((r) => r.map(plainValue)),
      truncated: false,
      formulas: 0,
      uncached: 0,
    }));
  // Twice, so a formula over other formulas (a total of line totals) gets its result too.
  for (let pass = 0; pass < 2; pass++) {
    const ctx = values();
    let again = false;
    sheets.forEach((s, si) =>
      s.rows.forEach((r, ri) =>
        r.forEach((v, ci) => {
          if (!(v instanceof XFormula)) return;
          try {
            const got = scalarResult(runFormula(v.src, { sheets: ctx, sheet: si, now }));
            if (got !== undefined && !(got instanceof XErr) && got !== v.cached) {
              r[ci] = new XFormula(v.src, got);
              again = true;
            }
          } catch (e) {
            if (!(e instanceof FormulaError)) throw e;
          }
        }),
      ),
    );
    if (!again) break;
  }
  return sheets;
}

/** The sheets' values without formulas and formats (CSV, JSON and the like). */
export function plainSheets(sheets: WriteSheet[]): Sheet[] {
  return sheets.map((s) => ({
    name: s.name,
    rows: s.rows.map((r) => r.map(plainValue)),
    truncated: false,
    formulas: 0,
    uncached: 0,
  }));
}

/**
 * Read sheets written back as the Markdown tables [docWorkbook] reads (a heading with the
 * sheet's name, then its rows), so an attached spreadsheet goes through the same writers as an
 * answer: dates as 2026-01-03, a "|" or line break inside a cell as a space.
 */
export function sheetsMarkdown(sheets: Sheet[]): string {
  const cell = (v: Scalar) => {
    let s: string;
    if (v instanceof XDate) {
      const t = new Date(msFromSerial(v.serial)).toISOString();
      s = v.serial % 1 ? t.slice(0, 16).replace('T', ' ') : t.slice(0, 10);
    } else if (typeof v === 'number') s = String(v);
    else s = formatValue(v);
    return s.replace(/[\r\n]+/g, ' ').replace(/\|/g, '\\|');
  };
  return sheets
    .filter((s) => !s.hidden && s.rows.length)
    .map((s) => {
      const width = s.rows.reduce((w, r) => Math.max(w, r.length), 0);
      const row = (r: Scalar[]) =>
        `| ${Array.from({ length: width }, (_, c) => cell(r[c] ?? null)).join(' | ')} |`;
      return `## ${s.name}\n\n${s.rows.map(row).join('\n')}`;
    })
    .join('\n\n');
}
