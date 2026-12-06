/**
 * Photos of pages made into one scanned PDF: each photo's page is found (src/files/doc-edges.ts),
 * pulled straight and cleaned by the phone (PageScan.kt, PageScan.swift), its words are read
 * (the app's own OCR) and laid unseen over the page so the PDF can be searched, and the pages go
 * into one file (pdf-write.ts imagesPdf). Reached through save_as: photos sent with a request
 * for a PDF of them ("scan these into one PDF"), so there is no scanner mode to choose.
 * Everything runs on the phone with no library added.
 */
import { Directory, File, Paths } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import type { PlannedAction } from '@/integrations/types';
import { findPage, grayFromBase64, inkAndPaper, pageSize, type Quad } from '@/files/doc-edges';
import { imagesPdf, type ScanPage } from '@/files/pdf-write';

import { safeFileName } from './device-tools-logic';
import { modelPath } from './downloads';
import { answerStopped } from './llm';
import { errorLabel } from './log';
import { OCR_FILES } from './models';
import { ocrReady } from './photo-ocr';
import { deliver } from './save-as';

/** The grey copy the corners are found in, and the longest edge a page is written at. */
const FIND_EDGE = 256;
const PAGE_EDGE = 2000;
const WHOLE: Quad = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 1, y: 1 },
  { x: 0, y: 1 },
];

const plain = (uri: string) => decodeURI(uri.replace(/^file:\/\//, ''));
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One photo as a page: straightened when its edges are found, else as photographed. */
async function pageOf(photo: string, out: string): Promise<{ path: string; found: boolean }> {
  if (!SidekickNative.pageGray || !SidekickNative.pageStraighten)
    return { path: photo, found: false };
  const g = await SidekickNative.pageGray(photo, FIND_EDGE);
  const gray = { width: g.width, height: g.height, pixels: grayFromBase64(g.pixels) };
  const quad = findPage(gray);
  const { black, white } = inkAndPaper(gray, quad);
  const q = quad ?? WHOLE;
  // The page's shape from the small copy, written at the size the photo allows.
  const small = pageSize(q, g.width, g.height);
  const scale = PAGE_EDGE / Math.max(small.width, small.height);
  const numbers = [
    ...q.flatMap((p) => [p.x, p.y]),
    Math.round(small.width * scale),
    Math.round(small.height * scale),
    black,
    white,
    PAGE_EDGE,
  ];
  const made = await SidekickNative.pageStraighten(photo, numbers, out);
  return { path: made.path, found: !!quad };
}

/** The words on a page, top to bottom; none when text reading is not set up on this phone. */
async function wordsOn(path: string): Promise<string[]> {
  if (!ocrReady()) return [];
  const r = await SidekickNative.ocrPhoto(
    modelPath(OCR_FILES.det),
    modelPath(OCR_FILES.rec),
    modelPath(OCR_FILES.dict),
    path,
  );
  return r.lines;
}

/** [photos] (file paths, in page order) as one PDF named [name], saved like any made file. */
export async function scanToPdf(
  photos: string[],
  name: string,
  onStatus: (line: string) => void,
): Promise<PlannedAction> {
  const t0 = Date.now();
  const dir = new Directory(Paths.cache, 'scan');
  if (!dir.exists) dir.create({ intermediates: true });
  const pages: ScanPage[] = [];
  let asTaken = 0;
  let unread = 0;
  for (const [i, photo] of photos.entries()) {
    if (answerStopped()) return { kind: 'reply', text: 'Stopped. No file was made.' };
    onStatus(`Scanning page ${i + 1} of ${photos.length}…`);
    let page = { path: plain(photo), found: false };
    try {
      page = await pageOf(plain(photo), plain(new File(dir, `page-${t0}-${i}.jpg`).uri));
    } catch (e) {
      console.log(`[scan] straighten: ${errorLabel(e)}`);
    }
    if (!page.found) asTaken++;
    let lines: string[] = [];
    try {
      lines = await wordsOn(page.path);
    } catch (e) {
      unread++;
      console.log(`[scan] words: ${errorLabel(e)}`);
    }
    try {
      pages.push({ jpeg: await new File(`file://${encodeURI(page.path)}`).bytes(), lines });
    } catch (e) {
      console.log(`[scan] page: ${errorLabel(e)}`);
    }
  }
  if (answerStopped()) return { kind: 'reply', text: 'Stopped. No file was made.' };
  const pdf = imagesPdf(pages);
  // The straightened copies are in the PDF now.
  for (const f of dir.list()) if (f instanceof File && f.name.startsWith(`page-${t0}-`)) f.delete();
  if (!pdf.pages) return { kind: 'reply', text: "I couldn't make a PDF from these photos." };
  const left = photos.length - pdf.pages;
  const words = pages.reduce((n, p) => n + (p.lines?.length ?? 0), 0);
  console.log(
    `[scan] pages=${pdf.pages} straightened=${photos.length - asTaken} lines=${words} ${Date.now() - t0} ms`,
  );
  const notes = [
    asTaken && SidekickNative.pageStraighten
      ? `On ${count(asTaken, 'page', 'pages')} I found no page edge: ${asTaken === 1 ? 'it is' : 'they are'} in as photographed.`
      : '',
    !ocrReady()
      ? 'Text reading is not set up on this phone, so the PDF cannot be searched.'
      : !words || unread
        ? 'I could read no words on some pages; those cannot be searched.'
        : pdf.unwritten
          ? 'Words in scripts the PDF’s built-in font cannot write are not searchable.'
          : '',
    left ? `${count(left, 'photo', 'photos')} could not be put in.` : '',
  ].filter(Boolean);
  return deliver(
    safeFileName(name, 'Scan', 'pdf'),
    pdf.bytes,
    `, ${count(pdf.pages, 'page', 'pages')}`,
    notes.length ? ` ${notes.join(' ')}` : '',
  );
}
