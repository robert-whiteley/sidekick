/**
 * The save_as tool: "save that as a PDF / Word file / spreadsheet / text file". Code writes the
 * file from the chat's last answer as it stands (src/files: pdf-write, docx-write, xlsx-write);
 * the model only picked the format and a name. The file is made in the app's cache, then saved
 * where the user chooses: Android's folder picker, the iPhone's share sheet (Save to Files).
 * The reply has Open, and Save when it has not been saved anywhere yet.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { AppState, Platform } from 'react-native';

import { SAVE_KINDS, type SaveFormat, safeFileName } from './device-tools-logic';
import { errorLabel } from './log';
import { lastAnswerText } from './last-answer';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import { docBlocks, docSheets, docText } from '@/files/doc-blocks';
import { toDocx } from '@/files/docx-write';
import { toPdf } from '@/files/pdf-write';
import { toXlsx } from '@/files/xlsx-write';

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

/** The file's bytes in [format], and a note when something could not be written. */
export function makeFile(text: string, format: SaveFormat): { bytes: Uint8Array; note: string } {
  const blocks = docBlocks(text);
  switch (format) {
    case 'pdf': {
      const pdf = toPdf(blocks);
      return {
        bytes: pdf.bytes,
        note: pdf.replaced
          ? ` ${pdf.replaced} ${pdf.replaced === 1 ? 'character is' : 'characters are'} shown ` +
            'as “?”: a PDF made here holds Western European letters only. A Word file keeps ' +
            'every script.'
          : '',
      };
    }
    case 'word':
      return { bytes: toDocx(blocks), note: '' };
    case 'spreadsheet':
      return { bytes: toXlsx(docSheets(blocks)), note: '' };
    default:
      return { bytes: new TextEncoder().encode(docText(blocks)), note: '' };
  }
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
  out.write(await file.bytes());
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

const mimeOf = (name: string) =>
  Object.values(SAVE_KINDS).find((k) => name.toLowerCase().endsWith(`.${k.ext}`))?.mime ??
  'application/octet-stream';

/** Runs one validated save_as call. */
export async function runSaveAs(format: SaveFormat, name: string): Promise<PlannedAction> {
  const text = sourceText();
  if (!text.trim()) return say('There is no answer to save yet. Ask me something first.');
  const kind = SAVE_KINDS[format];
  const fileName = safeFileName(name, text, kind.ext);
  let file: File;
  let note = '';
  try {
    const made = makeFile(text, format);
    note = made.note;
    const dir = madeDir();
    if (!dir.exists) dir.create({ intermediates: true });
    file = new File(dir, fileName);
    if (file.exists) file.delete();
    file.create();
    file.write(made.bytes);
  } catch (e) {
    console.log(`[save-as] write: ${errorLabel(e)}`);
    return say(`I couldn't make the ${kind.label}.`);
  }
  source = text;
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
  // Android, app in front: the folder picker opens now, and the reply says where it went.
  if (Platform.OS === 'android' && AppState.currentState === 'active') {
    try {
      const uri = await saveToChosenFolder(file, kind.mime);
      if (uri) {
        const { folderLabel } = await import('@/memory/sources');
        const folder = folderLabel(uri.replace(/%2F[^%]*$/i, ''));
        return reply(`Saved “${fileName}”${folder ? ` in ${folder}` : ''}.${note}`, [
          { label: 'Open', open: `found:${uri}` },
        ]);
      }
    } catch (e) {
      console.log(`[save-as] folder: ${errorLabel(e)}`);
    }
  }
  return reply(`“${fileName}” is ready. It is not saved to a folder yet.${note}`, [
    saveLink,
    openLink,
  ]);
}
