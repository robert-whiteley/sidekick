/**
 * Simple slides (.pptx) from document blocks: each heading starts a slide and is its title, the
 * items and paragraphs under it are its bullet points, a table is a table on its own slide.
 * Plain white slides in the reading app's default font (PowerPoint, Keynote, Google Slides and
 * LibreOffice open them); any script is kept. Own small writer: the XML parts a presentation
 * must have (theme, master, one layout, the slides), zipped with fflate. Pure.
 */
import { strToU8, zipSync } from 'fflate';

import type { DocBlock } from './doc-blocks';

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

export type Slide = {
  title: string;
  /** Bullet points, with their depth (0 = top level). */
  points: { text: string; depth: number }[];
  table?: string[][];
};

/** Bullet points a slide holds before the rest goes on a slide of its own. */
const MAX_POINTS = 8;
const MAX_TABLE_ROWS = 10;

/** The blocks cut into slides; a long list carries on, on slides with the same title. */
export function slidesOf(blocks: DocBlock[]): Slide[] {
  const out: Slide[] = [];
  let title = '';
  /** The slide still taking points (none after a table). */
  let cur: Slide | null = null;
  const add = (): Slide => {
    const s: Slide = { title, points: [] };
    out.push(s);
    return s;
  };
  for (const b of blocks) {
    if (b.type === 'heading') {
      title = b.text;
      cur = add();
    } else if (b.type === 'table') {
      // The header row is repeated on each slide a long table runs over.
      const [first = [], ...rows] = b.rows;
      for (let i = 0; i < Math.max(rows.length, 1); i += MAX_TABLE_ROWS) {
        const s: Slide = cur && !cur.points.length ? cur : add();
        s.table = [first, ...rows.slice(i, i + MAX_TABLE_ROWS)];
        cur = null;
      }
    } else if (!out.length && !title && b.type === 'paragraph') {
      // With no heading yet, the first paragraph is the first slide's title.
      title = b.text;
      cur = add();
    } else {
      if (!cur || cur.points.length >= MAX_POINTS) cur = add();
      cur.points.push({ text: b.text, depth: b.type === 'item' ? Math.min(b.depth, 4) : 0 });
    }
  }
  return out.length ? out : [{ title: '', points: [] }];
}

const W = 12192000;
const H = 6858000;
const A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG = 'http://schemas.openxmlformats.org/package/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument';
const NS = `xmlns:a="${A}" xmlns:r="${R}" xmlns:p="${P}"`;
const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const GROUP =
  '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

const box = (x: number, y: number, w: number, h: number) =>
  `<a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm>`;

const TITLE_BOX = box(838200, 365125, 10515600, 1325563);
const BODY_BOX = box(838200, 1825625, 10515600, 4351338);

function shape(id: number, name: string, type: string, idx: number | null, body: string): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>` +
    `<p:nvPr><p:ph type="${type}"${idx == null ? '' : ` idx="${idx}"`}/></p:nvPr></p:nvSpPr>` +
    `<p:spPr/><p:txBody><a:bodyPr><a:normAutofit/></a:bodyPr><a:lstStyle/>${body}</p:txBody></p:sp>`
  );
}

const para = (text: string, depth = 0) =>
  `<a:p>${depth ? `<a:pPr lvl="${depth}"/>` : ''}<a:r><a:rPr lang="en-US" dirty="0"/><a:t>${esc(text)}</a:t></a:r></a:p>`;

function tableFrame(rows: string[][]): string {
  const cols = Math.max(...rows.map((r) => r.length), 1);
  const cw = Math.floor(10515600 / cols);
  const rh = 370840;
  const cell = (t: string, bold: boolean) =>
    `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1400"${bold ? ' b="1"' : ''} dirty="0"/><a:t>${esc(t)}</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc>`;
  return (
    '<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="4" name="Table"/>' +
    '<p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>' +
    `<p:xfrm><a:off x="838200" y="1825625"/><a:ext cx="${cw * cols}" cy="${rh * rows.length}"/></p:xfrm>` +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl>' +
    '<a:tblPr firstRow="1" bandRow="1"/>' +
    `<a:tblGrid>${`<a:gridCol w="${cw}"/>`.repeat(cols)}</a:tblGrid>` +
    rows
      .map(
        (r, i) =>
          `<a:tr h="${rh}">${[...Array(cols).keys()].map((c) => cell(r[c] ?? '', i === 0)).join('')}</a:tr>`,
      )
      .join('') +
    '</a:tbl></a:graphicData></a:graphic></p:graphicFrame>'
  );
}

function slideXml(s: Slide): string {
  const body = s.table
    ? tableFrame(s.table)
    : shape(
        3,
        'Content',
        'body',
        1,
        s.points.length ? s.points.map((p) => para(p.text, p.depth)).join('') : '<a:p/>',
      );
  return (
    `${head}<p:sld ${NS}><p:cSld><p:spTree>${GROUP}` +
    shape(2, 'Title', 'title', null, para(s.title)) +
    body +
    '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>'
  );
}

/** Placeholders on the master and the layout: where the title and the body sit. */
function holder(id: number, name: string, type: string, idx: number | null, at: string): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>` +
    `<p:nvPr><p:ph type="${type}"${idx == null ? '' : ` idx="${idx}"`}/></p:nvPr></p:nvSpPr>` +
    `<p:spPr>${at}</p:spPr><p:txBody><a:bodyPr${type === 'title' ? ' anchor="ctr"' : ''}><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:endParaRPr lang="en-US"/></a:p></p:txBody></p:sp>`
  );
}

const levels = (sizes: number[], bullet: boolean) =>
  sizes
    .map(
      (sz, i) =>
        `<a:lvl${i + 1}pPr marL="${bullet ? 228600 + 457200 * i : 0}" indent="${bullet ? -228600 : 0}" algn="l">` +
        (bullet ? '<a:buFont typeface="Arial"/><a:buChar char="&#8226;"/>' : '<a:buNone/>') +
        `<a:defRPr sz="${sz}"><a:solidFill><a:schemeClr val="tx1"/></a:solidFill><a:latin typeface="+mn-lt"/><a:ea typeface="+mn-ea"/><a:cs typeface="+mn-cs"/></a:defRPr></a:lvl${i + 1}pPr>`,
    )
    .join('');

const MASTER =
  `${head}<p:sldMaster ${NS}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${GROUP}` +
  holder(2, 'Title', 'title', null, TITLE_BOX) +
  holder(3, 'Content', 'body', 1, BODY_BOX) +
  '</p:spTree></p:cSld>' +
  '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>' +
  '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
  `<p:txStyles><p:titleStyle>${levels([4000], false)}</p:titleStyle>` +
  `<p:bodyStyle>${levels([2800, 2400, 2000, 1800, 1800], true)}</p:bodyStyle>` +
  `<p:otherStyle>${levels([1800], false)}</p:otherStyle></p:txStyles></p:sldMaster>`;

const LAYOUT =
  `${head}<p:sldLayout ${NS} type="obj" preserve="1"><p:cSld name="Title and Content"><p:spTree>${GROUP}` +
  holder(2, 'Title', 'title', null, TITLE_BOX) +
  holder(3, 'Content', 'body', 1, BODY_BOX) +
  '</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>';

const fill = (c: string) => `<a:solidFill><a:schemeClr val="${c}"/></a:solidFill>`;
const lineStyle = (w: number) =>
  `<a:ln w="${w}" cap="flat" cmpd="sng" algn="ctr">${fill('phClr')}<a:prstDash val="solid"/></a:ln>`;
const THEME =
  `${head}<a:theme xmlns:a="${A}" name="Plain"><a:themeElements>` +
  '<a:clrScheme name="Plain"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1>' +
  [
    ['dk2', '44546A'],
    ['lt2', 'E7E6E6'],
    ['accent1', '4472C4'],
    ['accent2', 'ED7D31'],
    ['accent3', 'A5A5A5'],
    ['accent4', 'FFC000'],
    ['accent5', '5B9BD5'],
    ['accent6', '70AD47'],
    ['hlink', '0563C1'],
    ['folHlink', '954F72'],
  ]
    .map(([n, c]) => `<a:${n}><a:srgbClr val="${c}"/></a:${n}>`)
    .join('') +
  '</a:clrScheme>' +
  '<a:fontScheme name="Plain"><a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>' +
  '<a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>' +
  `<a:fmtScheme name="Plain"><a:fillStyleLst>${fill('phClr').repeat(3)}</a:fillStyleLst>` +
  `<a:lnStyleLst>${lineStyle(6350)}${lineStyle(12700)}${lineStyle(19050)}</a:lnStyleLst>` +
  `<a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>` +
  `<a:bgFillStyleLst>${fill('phClr').repeat(3)}</a:bgFillStyleLst></a:fmtScheme>` +
  '</a:themeElements></a:theme>';

const rels = (items: [string, string, string][]) =>
  `${head}<Relationships xmlns="${PKG}">${items
    .map(
      ([id, type, target]) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`,
    )
    .join('')}</Relationships>`;

/** The .pptx file's bytes (16:9 slides). */
export function toPptx(blocks: DocBlock[]): Uint8Array {
  const slides = slidesOf(blocks);
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(
      `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        `<Override PartName="/ppt/presentation.xml" ContentType="${CT}.presentationml.presentation.main+xml"/>` +
        `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}.presentationml.slideMaster+xml"/>` +
        `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}.presentationml.slideLayout+xml"/>` +
        `<Override PartName="/ppt/theme/theme1.xml" ContentType="${CT}.theme+xml"/>` +
        slides
          .map(
            (_, i) =>
              `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="${CT}.presentationml.slide+xml"/>`,
          )
          .join('') +
        '</Types>',
    ),
    '_rels/.rels': strToU8(rels([['rId1', 'officeDocument', 'ppt/presentation.xml']])),
    'ppt/presentation.xml': strToU8(
      `${head}<p:presentation ${NS}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
        `<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst>` +
        `<p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="${H}" cy="9144000"/></p:presentation>`,
    ),
    'ppt/_rels/presentation.xml.rels': strToU8(
      rels([
        ['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'],
        ['rId2', 'theme', 'theme/theme1.xml'],
        ...slides.map((_, i): [string, string, string] => [
          `rId${i + 3}`,
          'slide',
          `slides/slide${i + 1}.xml`,
        ]),
      ]),
    ),
    'ppt/theme/theme1.xml': strToU8(THEME),
    'ppt/slideMasters/slideMaster1.xml': strToU8(MASTER),
    'ppt/slideMasters/_rels/slideMaster1.xml.rels': strToU8(
      rels([
        ['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'],
        ['rId2', 'theme', '../theme/theme1.xml'],
      ]),
    ),
    'ppt/slideLayouts/slideLayout1.xml': strToU8(LAYOUT),
    'ppt/slideLayouts/_rels/slideLayout1.xml.rels': strToU8(
      rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]),
    ),
  };
  slides.forEach((s, i) => {
    files[`ppt/slides/slide${i + 1}.xml`] = strToU8(slideXml(s));
    files[`ppt/slides/_rels/slide${i + 1}.xml.rels`] = strToU8(
      rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml']]),
    );
  });
  return zipSync(files, { level: 6 });
}
