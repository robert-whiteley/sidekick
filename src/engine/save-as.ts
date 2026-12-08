/**
 * The save_as tool: "save that as a PDF", "make me a spreadsheet of …", "turn this into slides".
 * The model picks the format, a name and where the content comes from (the chat's last answer,
 * new content, the attached file); code writes the file (src/files/make-file.ts and its
 * writers). New content is written by the model in the kind's shape first (a table of events for
 * a calendar file), by whoever holds what it is about: the chat (assistant.ts) or the attachment
 * (attached-file.ts). The file is made in the app's cache, then saved where the user chooses:
 * Android's folder picker, the iPhone's share sheet (Save to Files). The reply has Open, and
 * Save when it has not been saved anywhere yet.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { AppState, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';

import { type SaveContent, safeFileName } from './device-tools-logic';
import { errorLabel } from './log';
import { lastAnswerText } from './last-answer';
import { answerStopped, askLlm } from './llm';
import { DOC_SYSTEM, docPrompt } from './shared-doc-logic';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import {
  chartOf,
  formatList,
  makeFile,
  type MadeFile,
  mimeOfName,
  needsShape,
  NothingToWrite,
  SAVE_KINDS,
  type SaveFormat,
  shapeIsRows,
  zipFiles,
} from '@/files/make-file';
import { type ChartKind, chartPicture, type ChartSpec } from '@/files/chart';
import type { Sheet } from '@/files/sheet';
import { sheetsMarkdown } from '@/files/tables';
import { toHtml, unfenced } from '@/files/text-write';
import { docBlocks } from '@/files/doc-blocks';

/** A reply; `done` is added by a path that acted (activity-logic.ts). */
type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const say = (text: string, links?: ItemLink[]): Reply => ({ kind: 'reply', text, links });

/** The answer the last file was made from, and what was said about it (see [sourceText]). */
let source = '';
let ownReply = '';

/**
 * The answer to save: the chat's last answer, or, when that is this tool's own "Saved …" line
 * ("now as a Word file too"), the answer that file was made from.
 */
function sourceText(): string {
  const last = lastAnswerText();
  return last && last === ownReply && source ? source : last;
}

/** Whether there is an answer to save (decide.ts offers save_as only then). */
export const hasAnswerToSave = () => !!sourceText().trim();

const madeDir = () => new Directory(Paths.cache, 'made');

/** What the model filled for one save_as call. */
export type FileAsk = {
  format: SaveFormat;
  name: string;
  content?: SaveContent;
  /** For a zip: the formats to put in it ("pdf, word"). */
  inside?: string;
  /** For a chart: bars, a line, a pie or points. */
  chart?: ChartKind;
};

/** How the kind's content is asked for, after the request ("turn these into a spreadsheet"). */
export const shapeFor = (ask: FileAsk): string =>
  SAVE_KINDS[ask.format === 'zip' ? (formatList(ask.inside ?? '')[0] ?? 'text') : ask.format].shape;

/** [shapeFor], and whether it is a table whose rows code can join part by part. */
export function shapeOf(ask: FileAsk): { shape: string; rows: boolean } {
  const format = ask.format === 'zip' ? (formatList(ask.inside ?? '')[0] ?? 'text') : ask.format;
  return { shape: SAVE_KINDS[format].shape, rows: shapeIsRows(format) };
}

/** Files made in this chat, newest last: what "zip those" puts together. */
let made: { name: string; path: string }[] = [];

/** A new chat starts with no files made. */
export function forgetMadeFiles() {
  made = [];
  source = '';
  ownReply = '';
}

/** Android: the folder picker, then the file written there. Null when the picker was closed. */
async function saveToChosenFolder(file: File, mime: string): Promise<string | null> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch {
    return null;
  }
  const out = dir.createFile(file.name, mime);
  await out.write(await file.bytes());
  return out.uri;
}

/** The Save button of a made file (open-item.ts "savedoc:"): true once it was saved or shared. */
export async function saveMadeFile(path: string): Promise<boolean> {
  const file = new File(path);
  if (!file.exists) return false;
  try {
    if (Platform.OS === 'android') {
      const uri = await saveToChosenFolder(file, mimeOf(file.name));
      if (!uri) return false;
      const { openOriginal } = await import('@/memory/gallery');
      openOriginal(uri, mimeOf(file.name));
      return true;
    }
    if (!(await Sharing.isAvailableAsync())) return false;
    await Sharing.shareAsync(file.uri, {
      mimeType: mimeOf(file.name),
      dialogTitle: `Save ${file.name}`,
    });
    return true;
  } catch (e) {
    console.log(`[save-as] save: ${errorLabel(e)}`);
    return false;
  }
}

/** The Open button of a made file (open-item.ts "doc:"): the phone's own app for it. */
export async function openMadeFile(path: string): Promise<boolean> {
  try {
    const file = new File(path);
    if (!file.exists) return false;
    await File.preview(file, { mimeType: mimeOf(file.name) });
    return true;
  } catch (e) {
    console.log(`[save-as] open: ${errorLabel(e)}`);
    return false;
  }
}

const mimeOf = mimeOfName;

/**
 * [text] rewritten by the model in the kind's shape, when the kind needs one the text doesn't
 * have (a calendar file from an answer in sentences). Otherwise the text as it is.
 */
async function shaped(text: string, ask: FileAsk): Promise<string> {
  if (ask.format === 'zip' || !needsShape(text, ask.format)) return text;
  const r = await askLlm(docPrompt(shapeFor(ask), 'the text', text), null, () => {}, {
    system: DOC_SYSTEM,
    maxTokens: 700,
    scratch: true,
  });
  return r.text;
}

/** The file (or, for a zip, the files inside it) made from [text]. */
function build(text: string, ask: FileAsk, base: string): MadeFile {
  if (ask.format === 'chart') throw new NothingToWrite('a chart is drawn, not written');
  if (ask.format !== 'zip') return makeFile(text, ask.format, { title: base, now: new Date() });
  const inside = formatList(ask.inside ?? '');
  const files = inside.map((f) => {
    const m = makeFile(text, f, { title: base, now: new Date() });
    return { name: `${base}.${SAVE_KINDS[f].ext}`, bytes: m.bytes, note: m.note };
  });
  return { bytes: zipFiles(files), note: files.map((f) => f.note).join('') };
}

/**
 * Runs one validated save_as call on the chat's last answer ("save that as a PDF"), or, for a
 * zip with nothing named to put in it, on the files made in this chat.
 */
export async function runSaveAs(ask: FileAsk): Promise<PlannedAction> {
  if (ask.format === 'zip' && !formatList(ask.inside ?? '').length) return zipMade(ask.name);
  const text = sourceText();
  if (!text.trim()) return say('There is no answer to save yet. Ask me something first.');
  return saveText(text, ask);
}

/** The files made in this chat, in one zip. */
async function zipMade(name: string): Promise<PlannedAction> {
  const files: { name: string; bytes: Uint8Array }[] = [];
  for (const m of made) {
    const f = new File(m.path);
    if (f.exists) files.push({ name: m.name, bytes: await f.bytes() });
  }
  if (!files.length)
    return say('There are no files from this chat to zip yet. Ask me to make one first.');
  const fileName = safeFileName(name, 'Sidekick files', 'zip');
  return deliver(
    fileName,
    zipFiles(files),
    `, holding ${files.length === 1 ? '1 file' : `${files.length} files`}`,
    '',
  );
}

/** A spreadsheet's sheets (an attached one, in another format) as a file, cell for cell. */
export function saveSheets(sheets: Sheet[], ask: FileAsk): Promise<PlannedAction> {
  return saveText(sheetsMarkdown(sheets), ask, true);
}

/**
 * [text] (an answer, or content the model wrote in the kind's shape) as the asked file: made,
 * then saved where the user chooses. [given]: the text is the user's own (an attached file), so
 * it is not remembered as the answer a next "now as a Word file" is made from.
 */
export async function saveText(text: string, ask: FileAsk, given = false): Promise<PlannedAction> {
  const kind = SAVE_KINDS[ask.format];
  const fileName = safeFileName(ask.name, text, kind.ext);
  let file: MadeFile;
  try {
    const content = await shaped(text, ask);
    // Stopped while the content was written: half of it is not saved as if it were all.
    if (answerStopped()) return say('Stopped. No file was made.');
    if (ask.format === 'chart') {
      const spec = chartOf(content, ask.chart ?? 'bar', chartTitle(ask.name));
      if (!spec) return say("I couldn't make the chart: I found no numbers to draw.");
      if (!given) source = text;
      return drawChart(spec, fileName);
    }
    file = build(content, ask, fileName.replace(/\.[^.]+$/, ''));
    // Letters the built-in PDF font lacks (Greek, Cyrillic, Chinese, Arabic…): the phone
    // prints the same content to a PDF with its own fonts instead.
    if (ask.format === 'pdf' && file.note) {
      const printed = await printedPdf(content, fileName.replace(/\.[^.]+$/, ''));
      if (printed?.length) file = { bytes: printed, note: '' };
    }
  } catch (e) {
    console.log(`[save-as] write: ${errorLabel(e)}`);
    return say(
      e instanceof NothingToWrite
        ? ask.format === 'calendar'
          ? "I couldn't make the calendar file: I found no events with dates to put in it."
          : "I couldn't make the contact file: I found no people to put in it."
        : `I couldn't make the ${kind.label}.`,
    );
  }
  if (!given) source = text;
  return deliver(fileName, file.bytes, '', file.note);
}

/**
 * [text] as a PDF in any script: laid out as a page (text-write.ts toHtml) and printed to a file
 * by the phone's own renderer with its own fonts (expo-print: nothing is loaded from anywhere,
 * the page holds no links to follow). Null when the phone could not, and the caller keeps the
 * PDF it wrote itself.
 */
async function printedPdf(text: string, title: string): Promise<Uint8Array | null> {
  try {
    // Loaded when first needed: most files never print.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Print = require('expo-print') as typeof import('expo-print');
    const html = toHtml(docBlocks(unfenced(text)), title).replace(
      '<style>',
      '<style>@page{margin:18mm}',
    );
    // A4 at 72 points an inch.
    const { uri } = await Print.printToFileAsync({
      html,
      width: 595,
      height: 842,
      margins: { top: 50, bottom: 50, left: 50, right: 50 },
    });
    const file = new File(uri);
    const bytes = await file.bytes();
    file.delete();
    return bytes;
  } catch (e) {
    console.log(`[save-as] print: ${errorLabel(e)}`);
    return null;
  }
}

/** The name the model gave the chart, as its title (no file ending). */
const chartTitle = (name: string) =>
  name
    .trim()
    .replace(/\.[a-z]{2,4}$/i, '')
    .slice(0, 60);

/**
 * A chart drawn as a picture by the phone (the native module's drawPicture) and shown in the
 * chat, with Save under it. The numbers are [spec]'s, worked out or read before this.
 */
export async function drawChart(spec: ChartSpec, fileName: string): Promise<PlannedAction> {
  if (!SidekickNative.drawPicture) return say('This phone cannot draw charts yet.');
  const picture = chartPicture(spec);
  let file: File;
  try {
    const dir = madeDir();
    if (!dir.exists) dir.create({ intermediates: true });
    file = new File(dir, fileName);
    if (file.exists) file.delete();
    await SidekickNative.drawPicture(
      JSON.stringify(picture.ops),
      picture.width,
      picture.height,
      decodeURI(file.uri.replace(/^file:\/\//, '')),
    );
  } catch (e) {
    console.log(`[save-as] chart: ${errorLabel(e)}`);
    return say("I couldn't draw the chart.");
  }
  made = [...made.filter((m) => m.name !== fileName), { name: fileName, path: file.uri }].slice(
    -20,
  );
  console.log(`[save-as] chart ${spec.kind} points=${spec.labels.length}`);
  ownReply = `Here is the chart, “${fileName}”.`;
  return {
    ...say(ownReply, [
      {
        label: Platform.OS === 'android' ? 'Save to a folder' : 'Save or share',
        open: `savedoc:${file.uri}`,
      },
      { label: 'Open', open: `doc:${file.uri}` },
    ]),
    done: true,
    picture: decodeURI(file.uri.replace(/^file:\/\//, '')),
  };
}

/** Writes the made file to the cache, then saves it where the user chooses and says where. */
export async function deliver(
  fileName: string,
  bytes: Uint8Array,
  detail: string,
  note: string,
): Promise<PlannedAction> {
  const mime = mimeOf(fileName);
  let file: File;
  try {
    const dir = madeDir();
    if (!dir.exists) dir.create({ intermediates: true });
    file = new File(dir, fileName);
    if (file.exists) file.delete();
    file.create();
    await file.write(bytes);
  } catch (e) {
    console.log(`[save-as] write: ${errorLabel(e)}`);
    return say(`I couldn't make “${fileName}”.`);
  }
  if (!fileName.endsWith('.zip'))
    made = [...made.filter((m) => m.name !== fileName), { name: fileName, path: file.uri }].slice(
      -20,
    );
  // The file is made: a row in the record of what Sidekick did (activity-logic.ts).
  const reply = (t: string, links: ItemLink[]): PlannedAction => {
    ownReply = t;
    return { ...say(t, links), done: true };
  };
  const openLink: ItemLink = { label: 'Open', open: `doc:${file.uri}` };
  const saveLink: ItemLink = {
    label: Platform.OS === 'android' ? 'Save to a folder' : 'Save or share',
    open: `savedoc:${file.uri}`,
  };
  // Android 10+: saved straight into Downloads, no picker (the picker cannot choose Downloads and
  // was a dead end on the emulator, h2h F09, F10). Older phones, or a refusal, use the picker.
  if (Platform.OS === 'android' && SidekickNative.saveToDownloads) {
    try {
      const path = decodeURI(file.uri.replace(/^file:\/\//, ''));
      const uri = await SidekickNative.saveToDownloads(path, fileName, mime);
      if (uri) {
        console.log('[save-as] saved to Downloads');
        return reply(`Saved “${fileName}” in Downloads${detail}.${note}`, [
          { label: 'Open', open: `found:${uri}` },
        ]);
      }
    } catch (e) {
      console.log(`[save-as] downloads: ${errorLabel(e)}`);
    }
  }
  // Android, app in front: the folder picker opens now, and the reply says where it went.
  if (Platform.OS === 'android' && AppState.currentState === 'active') {
    try {
      const uri = await saveToChosenFolder(file, mime);
      if (uri) {
        const { folderLabel } = await import('@/memory/sources');
        const folder = folderLabel(uri.replace(/%2F[^%]*$/i, ''));
        return reply(`Saved “${fileName}”${folder ? ` in ${folder}` : ''}${detail}.${note}`, [
          { label: 'Open', open: `found:${uri}` },
        ]);
      }
    } catch (e) {
      console.log(`[save-as] folder: ${errorLabel(e)}`);
    }
  }
  return reply(`“${fileName}” is ready${detail}. It is not saved to a folder yet.${note}`, [
    saveLink,
    openLink,
  ]);
}

export { makeFile };
