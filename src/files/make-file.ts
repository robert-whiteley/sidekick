/**
 * Every kind of file Sidekick can make (engine/save-as.ts, the save_as tool): what it is, the
 * shape its content is asked for in, and the writer. The model writes content (an answer, or new
 * content in the asked shape: a table of events for a calendar file, headings and bullet points
 * for slides); code turns that into the file's exact bytes. One table, so a new kind is one
 * entry here and nothing else. Pure; tested in __tests__/make-file-test.ts.
 */
import { zipSync } from 'fflate';

import { type ChartKind, chartFromRows, type ChartSpec, drawable } from './chart';
import { docBlocks, type DocBlock, docText } from './doc-blocks';
import { toDocx } from './docx-write';
import { contactColumns, contactsOf, eventColumns, eventsOf, toIcs, toVcf } from './ics-write';
import { toPdf } from './pdf-write';
import { toPptx } from './pptx-write';
import { docWorkbook, plainSheets } from './tables';
import { sheetsCsv, sheetsTsv, toHtml, toJson, toRtf, toXml, unfenced } from './text-write';
import { toXlsx } from './xlsx-write';

export const SAVE_FORMATS = [
  'pdf',
  'word',
  'spreadsheet',
  'text',
  'csv',
  'tsv',
  'markdown',
  'html',
  'json',
  'xml',
  'calendar',
  'contact',
  'slides',
  'rtf',
  'chart',
  'zip',
] as const;
export type SaveFormat = (typeof SAVE_FORMATS)[number];

/** The shapes new content is asked for in (said to the model after the request). */
const ONLY = 'Write only the content of the file: no opening or closing remark.';
const DOC = `${ONLY} Use Markdown headings, lists and tables where they help.`;
const TABLE =
  'Reply with only a Markdown table: a header row, then one row for each item. Numbers as ' +
  'plain numbers, dates as YYYY-MM-DD.';
const SHAPES = {
  doc: DOC,
  table: TABLE,
  sheet: `${TABLE} A cell may hold a formula like =B2*C2. For several sheets, a heading before each table.`,
  json: 'Reply with only JSON.',
  xml: 'Reply with only XML.',
  calendar:
    'Reply with only a Markdown table with the columns Title | Start | End | Place | Notes, ' +
    'one row for each event. Start and End as YYYY-MM-DD HH:MM, or YYYY-MM-DD for a whole day.',
  contact:
    'Reply with only a Markdown table with the columns Name | Phone | Email | Company | ' +
    'Address | Notes, one row for each person.',
  slides: `${ONLY} A Markdown heading for each slide, then a few short bullet points under it.`,
  chart: `${TABLE} The first column holds the labels, the others the numbers to draw.`,
} as const;

export type SaveKind = {
  ext: string;
  mime: string;
  label: string;
  /** How new content for this kind is asked for. */
  shape: string;
};

/**
 * Whether a kind's shape is a table: read from a long text part by part, the parts' rows are
 * then joined by code (engine/long-read.ts), so no row is lost in a summary.
 */
export const shapeIsRows = (format: SaveFormat) =>
  (
    [SHAPES.table, SHAPES.sheet, SHAPES.calendar, SHAPES.contact, SHAPES.chart] as string[]
  ).includes(SAVE_KINDS[format].shape);

const OOXML = 'application/vnd.openxmlformats-officedocument';
export const SAVE_KINDS: Record<SaveFormat, SaveKind> = {
  pdf: { ext: 'pdf', mime: 'application/pdf', label: 'PDF', shape: SHAPES.doc },
  word: {
    ext: 'docx',
    mime: `${OOXML}.wordprocessingml.document`,
    label: 'Word file',
    shape: SHAPES.doc,
  },
  spreadsheet: {
    ext: 'xlsx',
    mime: `${OOXML}.spreadsheetml.sheet`,
    label: 'spreadsheet',
    shape: SHAPES.sheet,
  },
  text: { ext: 'txt', mime: 'text/plain', label: 'text file', shape: SHAPES.doc },
  csv: { ext: 'csv', mime: 'text/csv', label: 'CSV file', shape: SHAPES.table },
  tsv: { ext: 'tsv', mime: 'text/tab-separated-values', label: 'TSV file', shape: SHAPES.table },
  markdown: { ext: 'md', mime: 'text/markdown', label: 'Markdown file', shape: SHAPES.doc },
  html: { ext: 'html', mime: 'text/html', label: 'web page', shape: SHAPES.doc },
  json: { ext: 'json', mime: 'application/json', label: 'JSON file', shape: SHAPES.json },
  xml: { ext: 'xml', mime: 'application/xml', label: 'XML file', shape: SHAPES.xml },
  calendar: { ext: 'ics', mime: 'text/calendar', label: 'calendar file', shape: SHAPES.calendar },
  contact: { ext: 'vcf', mime: 'text/vcard', label: 'contact file', shape: SHAPES.contact },
  slides: {
    ext: 'pptx',
    mime: `${OOXML}.presentationml.presentation`,
    label: 'slides',
    shape: SHAPES.slides,
  },
  rtf: { ext: 'rtf', mime: 'application/rtf', label: 'rich text file', shape: SHAPES.doc },
  // A picture: drawn by the phone from the table's numbers (chart.ts), not written as bytes here.
  chart: { ext: 'png', mime: 'image/png', label: 'chart', shape: SHAPES.chart },
  zip: { ext: 'zip', mime: 'application/zip', label: 'zip file', shape: SHAPES.doc },
};

/** Every ending a made file can have (a name the model gave with one loses it). */
export const SAVE_EXTS = [...new Set(Object.values(SAVE_KINDS).map((k) => k.ext)), 'doc', 'xls'];

/** The MIME type of a made file, by its name. */
export const mimeOfName = (name: string) =>
  Object.values(SAVE_KINDS).find((k) => name.toLowerCase().endsWith(`.${k.ext}`))?.mime ??
  'application/octet-stream';

/** The kinds written as bytes here: all but a zip (of these) and a chart (a picture, drawn). */
export type WrittenFormat = Exclude<SaveFormat, 'zip' | 'chart'>;

/**
 * "pdf, word and csv" → the formats named (for a zip's `inside`); unknown words are left out,
 * a zip or a chart can't go in one.
 */
export function formatList(given: string): WrittenFormat[] {
  const out: WrittenFormat[] = [];
  for (const w of given.toLowerCase().split(/[^a-z]+/)) {
    const f =
      (SAVE_FORMATS as readonly string[]).includes(w) && w !== 'zip' && w !== 'chart'
        ? (w as WrittenFormat)
        : (Object.entries(SAVE_KINDS).find(
            ([k, v]) => v.ext === w && k !== 'zip' && k !== 'chart',
          )?.[0] as WrittenFormat | undefined);
    if (f && !out.includes(f)) out.push(f);
  }
  return out;
}

const firstTable = (blocks: DocBlock[], fits: (head: string[]) => boolean) =>
  blocks.find((b) => b.type === 'table' && fits(b.rows[0] ?? []));

/**
 * Whether [text] must first be written in the kind's shape by the model: a calendar file needs
 * a table of events with their dates, a contact file a table of people, a chart a table with
 * numbers. Every other kind is
 * written from any text as it stands.
 */
export function needsShape(text: string, format: SaveFormat): boolean {
  if (format === 'chart') return !chartOf(text, 'bar');
  if (format !== 'calendar' && format !== 'contact') return false;
  return !firstTable(docBlocks(text), format === 'calendar' ? eventColumns : contactColumns);
}

/**
 * The chart of [text]: its first table that holds numbers, read as typed cells (money, per cent
 * and formulas as their numbers). Null when there is nothing to draw.
 */
export function chartOf(text: string, kind: ChartKind, title?: string): ChartSpec | null {
  const blocks = docBlocks(unfenced(text));
  if (!blocks.some((b) => b.type === 'table')) return null;
  for (const sheet of plainSheets(docWorkbook(blocks))) {
    const spec = chartFromRows(sheet.rows, kind, title);
    if (spec && drawable(spec)) return spec;
  }
  return null;
}

export type MadeFile = {
  bytes: Uint8Array;
  /** Said after "Saved …": what could not be written as asked. Empty when all of it was. */
  note: string;
};

export class NothingToWrite extends Error {}

const utf8 = (s: string) => new TextEncoder().encode(s);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The file's bytes in [format] from [text] (an answer, or content written in the kind's shape).
 * Throws [NothingToWrite] when a calendar or contact file has nothing to hold.
 */
export function makeFile(
  text: string,
  format: WrittenFormat,
  opts: { title?: string; now?: Date } = {},
): MadeFile {
  const blocks = docBlocks(unfenced(text));
  const hasTable = blocks.some((b) => b.type === 'table');
  const sheets = () => docWorkbook(blocks, opts.now?.getTime());
  switch (format) {
    case 'pdf': {
      const pdf = toPdf(blocks);
      return {
        bytes: pdf.bytes,
        note: pdf.replaced
          ? ` ${count(pdf.replaced, 'character is', 'characters are')} shown ` +
            'as “?”: a PDF made here holds Western European letters only. A Word file keeps ' +
            'every script.'
          : '',
      };
    }
    case 'word':
      return { bytes: toDocx(blocks), note: '' };
    case 'spreadsheet':
      return { bytes: toXlsx(sheets()), note: '' };
    case 'csv':
      return { bytes: utf8(sheetsCsv(plainSheets(sheets()))), note: '' };
    case 'tsv':
      return { bytes: utf8(sheetsTsv(plainSheets(sheets()))), note: '' };
    case 'markdown':
      return { bytes: utf8(`${unfenced(text).replace(/\r\n?/g, '\n')}\n`), note: '' };
    case 'html':
      return { bytes: utf8(toHtml(blocks, opts.title ?? '')), note: '' };
    case 'rtf':
      return { bytes: utf8(toRtf(blocks)), note: '' };
    case 'json':
      return {
        bytes: utf8(toJson(text, blocks, hasTable ? plainSheets(sheets()) : null)),
        note: '',
      };
    case 'xml':
      return {
        bytes: utf8(toXml(text, blocks, hasTable ? plainSheets(sheets()) : null)),
        note: '',
      };
    case 'slides':
      return { bytes: toPptx(blocks), note: '' };
    case 'calendar': {
      const table = firstTable(blocks, eventColumns);
      const { events, skipped } =
        table?.type === 'table' ? eventsOf(table.rows) : { events: [], skipped: 0 };
      if (!events.length) throw new NothingToWrite('no events with a date');
      return {
        bytes: utf8(toIcs(events, opts.now)),
        note:
          ` It holds ${count(events.length, 'event', 'events')}.` +
          (skipped
            ? ` ${count(skipped, 'row had', 'rows had')} no date I could read and ${skipped === 1 ? 'was' : 'were'} left out.`
            : ''),
      };
    }
    case 'contact': {
      const table = firstTable(blocks, contactColumns);
      const people = table?.type === 'table' ? contactsOf(table.rows) : [];
      if (!people.length) throw new NothingToWrite('no people with a name');
      return {
        bytes: utf8(toVcf(people)),
        note: ` It holds ${count(people.length, 'contact', 'contacts')}.`,
      };
    }
    default:
      return { bytes: utf8(docText(blocks)), note: '' };
  }
}

/** Several files in one zip; two files of one name get " (2)" before the ending. */
export function zipFiles(files: { name: string; bytes: Uint8Array }[]): Uint8Array {
  const out: Record<string, Uint8Array> = {};
  for (const f of files) {
    let name = f.name;
    for (let k = 2; name in out; k++) name = f.name.replace(/(\.[^.]*)?$/, ` (${k})$1`);
    out[name] = f.bytes;
  }
  return zipSync(out, { level: 6 });
}
