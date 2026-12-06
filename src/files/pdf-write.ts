/**
 * A PDF from document blocks: headings, wrapped paragraphs, bulleted items and simple tables on
 * A4 pages. Own small writer, no library: the PDF's built-in Helvetica (every reader has it, so
 * no font is embedded and the file stays a few kilobytes), widths from Adobe's public metrics.
 *
 * Limit, stated to the user by save-as.ts: the built-in fonts hold Western European letters
 * only (Windows-1252). Other scripts can't be written without embedding a font; such characters
 * are counted in `replaced` and written as "?", and a Word file is offered instead. Pure.
 */
import { zlibSync } from 'fflate';

import type { DocBlock } from './doc-blocks';

/** Helvetica advance widths (1/1000 em) for characters 32–126. */
// prettier-ignore
const W = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778,
  667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556,
  556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];

/** Windows-1252's characters outside Latin-1, by code point → byte. */
const CP1252: Record<number, number> = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
};

/** Widths of the bytes above 127 that differ much from a letter (the rest count as 556). */
const WIDE: Record<number, number> = {
  0x85: 1000,
  0x97: 1000,
  0x99: 1000,
  0x89: 1000,
  0x8c: 1000,
  0x9c: 944,
  0x95: 350,
  0x91: 222,
  0x92: 222,
  0x93: 333,
  0x94: 333,
  0xa0: 278,
  0xb7: 278,
  0xcc: 278,
  0xcd: 278,
  0xce: 278,
  0xcf: 278,
  0xec: 278,
  0xed: 278,
  0xee: 278,
  0xef: 278,
};

/** The Windows-1252 byte of a character, or null when the built-in fonts can't write it. */
export function winAnsi(ch: string): number | null {
  const c = ch.codePointAt(0) ?? 0;
  if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) return c;
  return CP1252[c] ?? null;
}

const widthOf = (byte: number) => (byte <= 126 ? W[byte - 32] : (WIDE[byte] ?? 556));

type Encoded = { bytes: number[]; replaced: number };

/** Text as bytes; tabs and other spaces become a space, unwritable characters "?". */
export function encode(text: string): Encoded {
  const bytes: number[] = [];
  let replaced = 0;
  for (const ch of text.normalize('NFC')) {
    if (/\s/.test(ch)) {
      bytes.push(32);
      continue;
    }
    const b = winAnsi(ch);
    if (b === null) {
      // Joiners and variation marks have no shape of their own.
      if (/[​-‏︀-️̀-ͯ]/.test(ch)) continue;
      replaced++;
      bytes.push(63);
    } else bytes.push(b);
  }
  return { bytes, replaced };
}

/** The width of [bytes] at [size] points ([bold] runs about 6% wider). */
export function textWidth(bytes: number[], size: number, bold = false): number {
  let w = 0;
  for (const b of bytes) w += widthOf(b);
  return (w * size * (bold ? 1.06 : 1)) / 1000;
}

/** Breaks [bytes] into lines no wider than [max] points, at spaces (a longer word is split). */
export function wrap(bytes: number[], size: number, max: number, bold = false): number[][] {
  const lines: number[][] = [];
  let line: number[] = [];
  let word: number[] = [];
  const fits = (xs: number[]) => textWidth(xs, size, bold) <= max;
  const pushWord = () => {
    if (!word.length) return;
    const joined = line.length ? [...line, 32, ...word] : word;
    if (fits(joined)) line = joined;
    else {
      if (line.length) lines.push(line);
      line = [];
      // A word wider than the line (a long link): cut where it stops fitting.
      let rest = word;
      while (rest.length && !fits(rest)) {
        let n = rest.length - 1;
        while (n > 1 && !fits(rest.slice(0, n))) n--;
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    word = [];
  };
  for (const b of bytes) {
    if (b === 32) pushWord();
    else word.push(b);
  }
  pushWord();
  if (line.length || !lines.length) lines.push(line);
  return lines;
}

const PAGE = { w: 595, h: 842, margin: 56 };
const BODY = 11;
const LEAD = 1.4;
const HEAD_SIZE = [18, 15, 13, 11];

const hex = (bytes: number[]) => bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
const n2 = (n: number) => String(Math.round(n * 100) / 100);

export type PdfFile = {
  bytes: Uint8Array;
  pages: number;
  /** Characters the built-in fonts couldn't write (shown as "?"). */
  replaced: number;
};

/** The PDF's bytes. */
export function toPdf(blocks: DocBlock[]): PdfFile {
  const width = PAGE.w - 2 * PAGE.margin;
  const pages: string[] = [];
  let ops: string[] = [];
  let y = PAGE.h - PAGE.margin;
  let replaced = 0;
  const newPage = () => {
    pages.push(ops.join('\n'));
    ops = [];
    y = PAGE.h - PAGE.margin;
  };
  const room = (h: number) => {
    if (y - h < PAGE.margin && ops.length) newPage();
  };
  const enc = (t: string) => {
    const e = encode(t);
    replaced += e.replaced;
    return e.bytes;
  };
  const line = (bytes: number[], x: number, size: number, bold: boolean) => {
    room(size * LEAD);
    y -= size * LEAD;
    if (bytes.length)
      ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${n2(x)} ${n2(y)} Td <${hex(bytes)}> Tj ET`);
  };
  const para = (text: string, x: number, size: number, bold: boolean) => {
    for (const l of wrap(enc(text), size, PAGE.w - PAGE.margin - x, bold)) line(l, x, size, bold);
  };
  const gap = (h: number) => {
    if (ops.length) y -= h;
  };
  for (const b of blocks) {
    switch (b.type) {
      case 'heading': {
        const size = HEAD_SIZE[Math.min(b.level, 4) - 1];
        gap(size * 0.6);
        // A heading is kept with at least the line after it.
        room(size * LEAD + BODY * LEAD);
        para(b.text, PAGE.margin, size, true);
        gap(size * 0.2);
        break;
      }
      case 'item': {
        const x = PAGE.margin + 14 * (b.depth + 1);
        const lines = wrap(enc(b.text), BODY, PAGE.w - PAGE.margin - x);
        lines.forEach((l, i) => {
          line(l, x, BODY, false);
          if (i === 0) ops.push(`BT /F1 ${BODY} Tf ${n2(x - 10)} ${n2(y)} Td <95> Tj ET`);
        });
        break;
      }
      case 'table': {
        const cols = Math.max(...b.rows.map((r) => r.length), 1);
        const colW = width / cols;
        const pad = 4;
        gap(4);
        b.rows.forEach((r, ri) => {
          const cells = [...Array(cols).keys()].map((c) =>
            wrap(enc(r[c] ?? ''), BODY - 1, colW - 2 * pad, ri === 0),
          );
          const h = Math.max(...cells.map((c) => c.length)) * (BODY - 1) * LEAD + 2 * pad;
          room(h);
          const top = y;
          cells.forEach((cell, c) =>
            cell.forEach((l, i) => {
              if (!l.length) return;
              const ly = top - pad - (i + 1) * (BODY - 1) * LEAD + 3;
              ops.push(
                `BT /${ri === 0 ? 'F2' : 'F1'} ${BODY - 1} Tf ${n2(PAGE.margin + c * colW + pad)} ${n2(ly)} Td <${hex(l)}> Tj ET`,
              );
            }),
          );
          y = top - h;
          // A hairline under each row.
          ops.push(
            `0.6 G 0.5 w ${n2(PAGE.margin)} ${n2(y)} m ${n2(PAGE.margin + width)} ${n2(y)} l S`,
          );
        });
        gap(8);
        break;
      }
      default:
        para(b.text, PAGE.margin, BODY, false);
        gap(BODY * 0.6);
    }
  }
  if (ops.length || !pages.length) newPage();

  // Objects: 1 catalog, 2 pages, 3 and 4 fonts, then a page and its content for each page.
  const objects: PdfObject[] = [];
  const kids = pages.map((_, i) => `${5 + 2 * i} 0 R`).join(' ');
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objects.push(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  );
  pages.forEach((content, i) => {
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.w} ${PAGE.h}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + 2 * i} 0 R >>`,
    );
    const data = zlibSync(ascii(content), { level: 6 });
    objects.push({ dict: `<< /Length ${data.length} /Filter /FlateDecode >>`, stream: data });
  });

  const bytes = pdfBytes(objects);
  return { bytes, pages: pages.length, replaced };
}

type PdfObject = string | { dict: string; stream: Uint8Array };

/** The file from its objects (object 1 is the catalog): header, objects, cross-reference table. */
function pdfBytes(objects: PdfObject[]): Uint8Array {
  const parts: Uint8Array[] = [];
  let length = 0;
  const put = (x: string | Uint8Array) => {
    const u = typeof x === 'string' ? ascii(x) : x;
    parts.push(u);
    length += u.length;
  };
  // The second line's high bytes tell tools the file is binary.
  put('%PDF-1.4\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(length);
    put(`${i + 1} 0 obj\n`);
    if (typeof o === 'string') put(`${o}\n`);
    else {
      put(`${o.dict}\nstream\n`);
      put(o.stream);
      put('\nendstream\n');
    }
    put('endobj\n');
  });
  const xref = length;
  put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) put(`${String(off).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const bytes = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    bytes.set(p, at);
    at += p.length;
  }
  return bytes;
}

function ascii(s: string): Uint8Array {
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i) & 0xff;
  return u;
}

/** What a JPEG says of itself: its size and whether it is grey (1) or colour (3 or 4 parts). */
export function jpegInfo(b: Uint8Array): { width: number; height: number; parts: number } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    const length = (b[i + 2] << 8) | b[i + 3];
    // Start of frame (baseline, progressive…), not the tables that share the 0xC0 range.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
      return {
        height: (b[i + 5] << 8) | b[i + 6],
        width: (b[i + 7] << 8) | b[i + 8],
        parts: b[i + 9],
      };
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}

export type ScanPage = {
  jpeg: Uint8Array;
  /** The words read on the page (OCR), in reading order: written unseen, so the PDF can be searched. */
  lines?: string[];
};

/**
 * A PDF of pictures, one a page (a scanned document): each JPEG is put in as it is, the page
 * takes its shape (595 points wide), and the page's words lie over it unseen (text mode 3), so
 * a reader can search and copy them. They are spread down the page in reading order, not placed
 * on their words. `unwritten`: characters of the words the built-in font cannot write (left as
 * "?", so text in other scripts is not searchable); `skipped`: pictures that were not JPEGs.
 */
export function imagesPdf(pages: ScanPage[]): {
  bytes: Uint8Array;
  pages: number;
  unwritten: number;
  skipped: number;
} {
  const objects: PdfObject[] = [];
  const good = pages.flatMap((p) => {
    const info = jpegInfo(p.jpeg);
    return info && info.width > 0 && info.height > 0 ? [{ ...p, info }] : [];
  });
  let unwritten = 0;
  // Objects: 1 catalog, 2 pages, 3 font, then a page, its content and its picture for each.
  const kids = good.map((_, i) => `${4 + 3 * i} 0 R`).join(' ');
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${good.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  good.forEach((p, i) => {
    const w = PAGE.w;
    const h = Math.round(Math.min(Math.max((w * p.info.height) / p.info.width, 60), 14400));
    const at = 4 + 3 * i;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /Font << /F1 3 0 R >> ` +
        `/XObject << /Im ${at + 2} 0 R >> >> /Contents ${at + 1} 0 R >>`,
    );
    const ops = [`q ${w} 0 0 ${h} 0 0 cm /Im Do Q`];
    const lines = (p.lines ?? []).flatMap((l) => {
      const e = encode(l);
      unwritten += e.replaced;
      // A line of nothing but unwritable characters adds nothing to search for.
      return e.bytes.some((b) => b !== 63 && b !== 32) ? wrap(e.bytes, 8, w - 40) : [];
    });
    if (lines.length) {
      const step = Math.min(12, (h - 40) / lines.length);
      const size = Math.max(1, Math.min(8, step * 0.8));
      ops.push(`BT 3 Tr /F1 ${n2(size)} Tf`);
      lines.forEach((l, k) =>
        ops.push(`1 0 0 1 20 ${n2(h - 20 - (k + 1) * step)} Tm <${hex(l)}> Tj`),
      );
      ops.push('ET');
    }
    const data = zlibSync(ascii(ops.join('\n')), { level: 6 });
    objects.push({ dict: `<< /Length ${data.length} /Filter /FlateDecode >>`, stream: data });
    const space =
      p.info.parts === 1 ? '/DeviceGray' : p.info.parts === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    objects.push({
      dict:
        `<< /Type /XObject /Subtype /Image /Width ${p.info.width} /Height ${p.info.height} ` +
        `/ColorSpace ${space} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>`,
      stream: p.jpeg,
    });
  });
  return {
    bytes: pdfBytes(objects),
    pages: good.length,
    unwritten,
    skipped: pages.length - good.length,
  };
}
