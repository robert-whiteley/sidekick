/**
 * Files that are text, written from an answer's blocks or tables (engine/save-as.ts): CSV, TSV,
 * a web page (HTML), rich text (RTF), JSON and XML. Each writer escapes what its format needs
 * and adds nothing of its own. Pure.
 */
import type { DocBlock } from './doc-blocks';
import { formatValue, msFromSerial, type Scalar, type Sheet, toCsv, XDate, XErr } from './sheet';
import { scanXml } from './xml';

/** Dates as 2026-01-03 (with the time when they have one), all else as shown. */
const fieldText = (v: Scalar): string => {
  if (v instanceof XDate) {
    const t = new Date(msFromSerial(v.serial)).toISOString();
    return v.serial % 1 ? t.slice(0, 16).replace('T', ' ') : t.slice(0, 10);
  }
  return formatValue(v);
};

/** Several tables in one CSV: one after the other, a blank line between. */
export function sheetsCsv(sheets: Sheet[]): string {
  return sheets.map(toCsv).join('\r\n');
}

/** Tab-separated: a tab or line break inside a cell becomes a space (TSV has no quoting). */
export function sheetsTsv(sheets: Sheet[]): string {
  return sheets
    .map(
      (s) =>
        s.rows
          .map((r) => r.map((v) => fieldText(v).replace(/[\t\r\n]+/g, ' ')).join('\t'))
          .join('\n') + '\n',
    )
    .join('\n');
}

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A whole web page: the blocks as headings, paragraphs, nested lists and tables. */
export function toHtml(blocks: DocBlock[], title: string): string {
  const out: string[] = [];
  let depth = -1;
  const lists = (to: number) => {
    for (; depth < to; depth++) out.push('<ul>');
    for (; depth > to; depth--) out.push('</ul>');
  };
  for (const b of blocks) {
    if (b.type !== 'item') lists(-1);
    switch (b.type) {
      case 'heading': {
        const h = Math.min(Math.max(b.level, 1), 6);
        out.push(`<h${h}>${escHtml(b.text)}</h${h}>`);
        break;
      }
      case 'item':
        lists(b.depth);
        out.push(`<li>${escHtml(b.text)}</li>`);
        break;
      case 'table':
        out.push(
          '<table>',
          ...b.rows.map((r, i) => {
            const tag = i === 0 ? 'th' : 'td';
            return `<tr>${r.map((c) => `<${tag}>${escHtml(c)}</${tag}>`).join('')}</tr>`;
          }),
          '</table>',
        );
        break;
      default:
        out.push(`<p>${escHtml(b.text)}</p>`);
    }
  }
  lists(-1);
  return (
    '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    `<title>${escHtml(title)}</title>\n` +
    '<style>body{font-family:sans-serif;line-height:1.5;max-width:46em;margin:2em auto;padding:0 1em}' +
    'table{border-collapse:collapse}th,td{border:1px solid #999;padding:.3em .6em;text-align:left}</style>\n' +
    `</head>\n<body>\n${out.join('\n')}\n</body>\n</html>\n`
  );
}

/** RTF text: its three special characters escaped, anything outside ASCII as \uN. */
function rtfText(s: string): string {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const code = s.charCodeAt(i);
    if (ch === '\\' || ch === '{' || ch === '}') out += `\\${ch}`;
    else if (ch === '\n') out += '\\line ';
    else if (code < 0x20) out += ' ';
    else if (code < 0x80) out += ch;
    // UTF-16 units, signed 16-bit, each with "?" for readers that know no Unicode.
    else out += `\\u${code > 0x7fff ? code - 0x10000 : code}?`;
  }
  return out;
}

/** Rich text (RTF 1.x): opens in Word, Pages, TextEdit, WordPad and LibreOffice. Any script. */
export function toRtf(blocks: DocBlock[]): string {
  const SIZE = [32, 28, 24, 22];
  const parts: string[] = [];
  for (const b of blocks) {
    switch (b.type) {
      case 'heading':
        parts.push(
          `{\\pard\\sb240\\sa120\\keepn\\b\\fs${SIZE[Math.min(b.level, 4) - 1]} ${rtfText(b.text)}\\par}`,
        );
        break;
      case 'item':
        parts.push(`{\\pard\\li${360 * (b.depth + 1)}\\fi-240 \\u8226? ${rtfText(b.text)}\\par}`);
        break;
      case 'table': {
        const cols = Math.max(...b.rows.map((r) => r.length), 1);
        const w = Math.floor(9000 / cols);
        const border = '\\clbrdrt\\brdrs\\clbrdrl\\brdrs\\clbrdrb\\brdrs\\clbrdrr\\brdrs';
        for (const [i, r] of b.rows.entries()) {
          const defs = [...Array(cols).keys()].map((c) => `${border}\\cellx${w * (c + 1)}`);
          const cells = [...Array(cols).keys()].map(
            (c) =>
              `\\pard\\intbl ${i === 0 ? '\\b ' : ''}${rtfText(r[c] ?? '')}${i === 0 ? '\\b0' : ''}\\cell`,
          );
          parts.push(`{\\trowd\\trgaph100 ${defs.join('')}${cells.join('')}\\row}`);
        }
        parts.push('{\\pard\\par}');
        break;
      }
      default:
        parts.push(`{\\pard\\sa160 ${rtfText(b.text)}\\par}`);
    }
  }
  return `{\\rtf1\\ansi\\ansicpg1252\\deff0\\uc1{\\fonttbl{\\f0\\fswiss Helvetica;}}\\paperw11906\\paperh16838\\margl1440\\margr1440\\margt1440\\margb1440\\f0\\fs22\n${parts.join('\n')}\n}\n`;
}

/** A code fence around the whole text (```json … ```), taken off. */
export function unfenced(text: string): string {
  const m = /^\s*```[a-z0-9_-]*[ \t]*\n([\s\S]*?)\n?```\s*$/i.exec(text);
  return (m ? m[1] : text).trim();
}

const jsonValue = (v: Scalar): unknown =>
  v instanceof XDate ? fieldText(v) : v instanceof XErr ? v.code : v;

/** One sheet as records: an object per row, keyed by the header row. */
function records(sheet: Sheet): Record<string, unknown>[] {
  const [head, ...rows] = sheet.rows;
  const keys = (head ?? []).map((h, i) => formatValue(h).trim() || `column${i + 1}`);
  return rows.map((r) => Object.fromEntries(keys.map((k, i) => [k, jsonValue(r[i] ?? null)])));
}

/**
 * JSON, exactly: text that already is JSON is parsed and written back out (so a file never holds
 * broken JSON); otherwise the answer's tables as records (one table: an array; several: an
 * object by sheet name), or with no table its headings, paragraphs and items in order.
 */
export function toJson(text: string, blocks: DocBlock[], sheets: Sheet[] | null): string {
  const raw = unfenced(text);
  if (/^[[{]/.test(raw)) {
    try {
      return `${JSON.stringify(JSON.parse(raw), null, 2)}\n`;
    } catch {
      // Not JSON after all: written from its blocks below.
    }
  }
  let value: unknown;
  if (sheets?.length === 1) value = records(sheets[0]);
  else if (sheets?.length) value = Object.fromEntries(sheets.map((s) => [s.name, records(s)]));
  else
    value = blocks.map((b) =>
      b.type === 'heading'
        ? { heading: b.text, level: b.level }
        : b.type === 'item'
          ? { item: b.text, depth: b.depth }
          : b.type === 'table'
            ? { table: b.rows }
            : { paragraph: b.text },
    );
  return `${JSON.stringify(value, null, 2)}\n`;
}

const escXml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

/** A header as an element name: letters, digits, "_" and "-", starting with a letter or "_". */
export function xmlName(s: string, fallback: string): string {
  const n = s
    .trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '_')
    .replace(/^_+|_+$/g, '');
  if (!n) return fallback;
  return /^[\p{L}_]/u.test(n) ? n : `_${n}`;
}

/** Whether [xml] is one well-formed element tree (every tag closed in order, one root). */
export function wellFormedXml(xml: string): boolean {
  const open: string[] = [];
  let roots = 0;
  let ok = true;
  let stray = false;
  scanXml(xml, {
    // A self-closing tag is reported as opened, then closed.
    open: (name) => {
      if (!name) ok = false;
      if (!open.length) roots++;
      open.push(name);
    },
    close: (name) => {
      if (open.pop() !== name) ok = false;
    },
    text: (t) => {
      if (!open.length && t.trim()) stray = true;
    },
  });
  return ok && !stray && roots === 1 && !open.length;
}

/**
 * XML, exactly: text that already is well-formed XML is kept (with a declaration); otherwise the
 * answer's tables as <rows><row><Header>value</Header>…, or its blocks as a small document.
 */
export function toXml(text: string, blocks: DocBlock[], sheets: Sheet[] | null): string {
  const head = '<?xml version="1.0" encoding="UTF-8"?>\n';
  const raw = unfenced(text);
  if (raw.startsWith('<') && wellFormedXml(raw))
    return `${raw.startsWith('<?xml') ? '' : head}${raw}\n`;
  const table = (s: Sheet, indent: string) => {
    const [h, ...rows] = s.rows;
    const keys = (h ?? []).map((x, i) => xmlName(formatValue(x), `column${i + 1}`));
    return rows
      .map(
        (r) =>
          `${indent}<row>\n${keys
            .map((k, i) => `${indent}  <${k}>${escXml(fieldText(r[i] ?? null))}</${k}>`)
            .join('\n')}\n${indent}</row>`,
      )
      .join('\n');
  };
  if (sheets?.length === 1) return `${head}<rows>\n${table(sheets[0], '  ')}\n</rows>\n`;
  if (sheets?.length)
    return `${head}<workbook>\n${sheets
      .map(
        (s) =>
          `  <sheet name="${escXml(s.name).replace(/"/g, '&quot;')}">\n${table(s, '    ')}\n  </sheet>`,
      )
      .join('\n')}\n</workbook>\n`;
  const body = blocks.map((b) =>
    b.type === 'heading'
      ? `  <heading level="${b.level}">${escXml(b.text)}</heading>`
      : b.type === 'item'
        ? `  <item depth="${b.depth}">${escXml(b.text)}</item>`
        : b.type === 'table'
          ? `  <table>\n${b.rows
              .map((r) => `    <row>${r.map((c) => `<cell>${escXml(c)}</cell>`).join('')}</row>`)
              .join('\n')}\n  </table>`
          : `  <paragraph>${escXml(b.text)}</paragraph>`,
  );
  return `${head}<document>\n${body.join('\n')}\n</document>\n`;
}
