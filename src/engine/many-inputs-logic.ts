/**
 * Several things sent with one request: photos, files, or a mix ("turn these receipts into a
 * spreadsheet", "compare these two contracts", "what do these have in common?"). Each is read
 * once into a named section (a photo: what the model sees in it and its exact text; a file: its
 * text) and together they are one attachment of kind "set", answered like any document
 * (long-read.ts) and kept for the next questions. Spreadsheets alone become one workbook, so
 * sums across them are worked out exactly (query_sheet). Pure; the reading is many-inputs.ts.
 * Tested in __tests__/many-inputs-test.ts.
 */
import type { Sheet } from '@/files/sheet';

import type { Section } from './long-read-logic';
import { type Attachment, docLabel } from './shared-doc-logic';

/** One thing sent with a request. */
export type ChatInput =
  { kind: 'photo'; path: string; name?: string } | { kind: 'file'; attachment: Attachment };

/** Things one message can carry (each photo is one look of the model, about 25 s on a slow phone). */
export const MAX_INPUTS = 20;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "3 photos", "2 files", "3 photos and 1 file": how a set is named to the user and the model. */
export function setName(inputs: ChatInput[]): string {
  const photos = inputs.filter((i) => i.kind === 'photo').length;
  const files = inputs.length - photos;
  return [photos && count(photos, 'photo', 'photos'), files && count(files, 'file', 'files')]
    .filter(Boolean)
    .join(' and ');
}

/** How one photo of a set is named in its section ("photo 2", or with its file name). */
export const photoLabel = (i: number, name?: string) =>
  name ? `photo ${i + 1} ("${name}")` : `photo ${i + 1}`;

/**
 * What the model is asked about each photo of a set, with the request in mind: what it shows and
 * the details the request needs, copied exactly. Its OCR text comes with it (photo-text.ts).
 */
export function photoNotePrompt(i: number, n: number, question: string, ocrLine: string): string {
  return (
    `${ocrLine}This is photo ${i + 1} of ${n} sent with one request: ${JSON.stringify(question.trim().slice(0, 300))}.\n` +
    'Do not answer the request yet. Say in one line what this photo shows, then list every ' +
    'detail in it the request may need (names, dates, amounts, totals), exactly as shown.'
  );
}

/** A photo's section: what the model saw, then the exact text read from it. */
export function photoSection(
  i: number,
  name: string | undefined,
  seen: string,
  ocr: string | null,
): Section {
  const text = [seen.trim(), ocr?.trim() ? `Text read from it (exact):\n${ocr.trim()}` : '']
    .filter(Boolean)
    .join('\n');
  return { label: photoLabel(i, name), text };
}

/** A file's section: its text (a spreadsheet: what is in it, then its cells). */
export function fileSection(a: Attachment): Section {
  const text =
    a.kind === 'sheet' ? [a.summary, a.text].filter(Boolean).join('\n\n') : (a.text ?? '');
  return { label: docLabel(a), text };
}

/**
 * Several spreadsheets as one workbook: every sheet of every file, named "file · sheet" where
 * names would clash, so one formula can use them all ('Name'!A:C).
 */
export function mergedSheets(files: { name: string; sheets: Sheet[] }[]): Sheet[] {
  const all = files.flatMap((f) =>
    f.sheets.map((s) => ({ file: f.name.replace(/\.[^.]+$/, ''), s })),
  );
  const seen = new Map<string, number>();
  for (const x of all)
    seen.set(x.s.name.toLowerCase(), (seen.get(x.s.name.toLowerCase()) ?? 0) + 1);
  const single = files.every((f) => f.sheets.length === 1);
  return all.map((x) => ({
    ...x.s,
    // One sheet per file: the file's name says more than "Sheet1".
    name: single
      ? x.file
      : seen.get(x.s.name.toLowerCase())! > 1
        ? `${x.file} · ${x.s.name}`
        : x.s.name,
  }));
}
