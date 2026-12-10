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
 * What the model is asked about each photo of a set, with the request in mind. The note is a
 * plain look at the photo (subject, setting, light, colours, composition) with any text copied
 * exactly: a note that only listed "names, dates, amounts" left nothing to judge a landscape by
 * (phone, build 32: "which of these two is nicer to post?" could not be answered). Its OCR text
 * comes with it (photo-text.ts).
 */
export function photoNotePrompt(i: number, n: number, question: string, ocrLine: string): string {
  return (
    `${ocrLine}This is photo ${i + 1} of ${n} sent with one request: ${JSON.stringify(question.trim().slice(0, 300))}.\n` +
    'Do not answer the request yet. Describe this photo in two or three plain sentences: what it ' +
    'shows (subject, place, time of day), the light and colours, how it is framed, and anything ' +
    'weak in it (blur, clutter, a tilted horizon). Then copy any visible text, names, dates or ' +
    'amounts exactly. Say only what you can see.'
  );
}

/** Most photos of a set answered with their pixels again (each costs the model a look). */
export const PIXEL_PHOTOS_MAX = 4;

/**
 * The photos of an attached set the model should look at again for a question about them: all of
 * them while there are few and each file is still on the phone, else none (the notes answer).
 * Pure: [exists] says whether a file is still there.
 */
export function pixelPhotos(
  a: { kind: string; photos?: string[] },
  exists: (path: string) => boolean,
): string[] {
  if (a.kind !== 'set' || !a.photos?.length || a.photos.length > PIXEL_PHOTOS_MAX) return [];
  const here = a.photos.filter(exists);
  return here.length === a.photos.length ? here : [];
}

/** The system prompt for a question about photos the model is shown again. */
export const SET_PHOTOS_SYSTEM =
  "You are Sidekick, the user's assistant on their phone. The pictures sent with the request are " +
  'shown to you in order (photo 1, photo 2, …). Look at them, and answer plainly and briefly from ' +
  'what you see; the notes written about them earlier help but the pictures win. When asked to ' +
  'compare or choose, always pick one and give two or three concrete reasons (subject, light, ' +
  'colour, composition); a matter of taste is still answered with an opinion, never refused. ' +
  'Never mention something you cannot see in them. Use the language of the request.';

/** The question with the earlier notes, for the model that is shown the pictures again. */
export function setPhotosPrompt(question: string, sections: Section[]): string {
  const notes = sections
    .filter((s) => s.text.trim())
    .map((s) => `[${s.label}]\n${s.text.trim()}`)
    .join('\n\n');
  return `${notes ? `Notes written about them before:\n${notes}\n\n` : ''}Request: ${question.trim()}`;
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
