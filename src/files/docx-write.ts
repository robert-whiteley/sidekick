/**
 * A Word (.docx) file from document blocks: headings, paragraphs, bulleted items and simple
 * tables, in the reading app's default font (Word, Google Docs, LibreOffice and Pages open it).
 * Own small writer (three XML parts zipped with fflate, MIT). Any script is kept: the file
 * holds the text and the reading app brings the fonts. Pure.
 */
import { strToU8, zipSync } from 'fflate';

import type { DocBlock } from './doc-blocks';

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // Characters XML 1.0 can't hold (control codes) would make Word refuse the file.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

function run(text: string, bold = false, halfPoints = 0): string {
  const props = `${bold ? '<w:b/>' : ''}${halfPoints ? `<w:sz w:val="${halfPoints}"/>` : ''}`;
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
}

/** Heading sizes in half-points: level 1 = 16 pt, 2 = 14 pt, 3 = 12 pt, deeper = 11 pt bold. */
const HEADING = [32, 28, 24, 22];

function table(rows: string[][]): string {
  const cols = Math.max(...rows.map((r) => r.length), 1);
  const border = (side: string) =>
    `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`;
  const body = rows
    .map((r, i) => {
      const cells = [...Array(cols).keys()].map(
        (c) =>
          `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p>${run(r[c] ?? '', i === 0)}</w:p></w:tc>`,
      );
      return `<w:tr>${cells.join('')}</w:tr>`;
    })
    .join('');
  return (
    '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('') +
    `</w:tblBorders></w:tblPr>${body}</w:tbl><w:p/>`
  );
}

function block(b: DocBlock): string {
  switch (b.type) {
    case 'heading':
      return `<w:p><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/></w:pPr>${run(b.text, true, HEADING[Math.min(b.level, 4) - 1])}</w:p>`;
    case 'item':
      return `<w:p><w:pPr><w:ind w:left="${360 * (b.depth + 1)}" w:hanging="240"/></w:pPr>${run(`• ${b.text}`)}</w:p>`;
    case 'table':
      return table(b.rows);
    default:
      return `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr>${run(b.text)}</w:p>`;
  }
}

/** The .docx file's bytes (A4, 2.5 cm margins). */
export function toDocx(blocks: DocBlock[]): Uint8Array {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  return zipSync(
    {
      '[Content_Types].xml': strToU8(
        head +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          '</Types>',
      ),
      '_rels/.rels': strToU8(
        head +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
          '</Relationships>',
      ),
      'word/document.xml': strToU8(
        head +
          `<w:document xmlns:w="${W}"><w:body>${blocks.map(block).join('')}` +
          '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>' +
          '</w:body></w:document>',
      ),
    },
    { level: 6 },
  );
}
