/**
 * Receipts to rows, on the phone (logic: receipts-logic.ts). Each photo is read by OCR and by the
 * model looking at it, the model fills the fixed shape, and a card shows the rows and the sheet
 * they go to. Nothing is written until the card is tapped. The sheets are Excel files kept in
 * the app's own folder (one per name the user gives); after the rows are added the sheet can be
 * opened or saved to a folder like any made file (save-as.ts).
 */
import { Directory, File, Paths } from 'expo-file-system';

import { memorySource } from '@/files/bytes';
import { readFile } from '@/files/read';
import { toXlsx } from '@/files/xlsx-write';
import type { ItemLink, PlannedAction } from '@/integrations/types';

import { record } from './activity';
import { continueAfter } from './continue-request';
import { answerStopped, askLlm } from './llm';
import { errorLabel } from './log';
import { notices } from './notices';
import { photoTextOrNull } from './photo-ocr';
import {
  appended,
  MAX_RECEIPTS,
  newReceipts,
  parseReceipts,
  type Receipt,
  receiptCard,
  receiptPrompt,
  RECEIPT_SYSTEM,
  sheetFileName,
  sheetFor,
} from './receipts-logic';

const say = (text: string, links?: ItemLink[]): PlannedAction => ({ kind: 'reply', text, links });

const sheetsDir = () => new Directory(Paths.document, 'sheets');

/** The names of the sheets kept (without .xlsx). */
export function keptSheets(): string[] {
  try {
    const dir = sheetsDir();
    if (!dir.exists) return [];
    return dir
      .list()
      .flatMap((e) => (e instanceof File && /\.xlsx$/i.test(e.name) ? [e.name.slice(0, -5)] : []));
  } catch {
    return [];
  }
}

/** The rows of a kept sheet (its first sheet), or none. */
async function rowsOf(name: string) {
  const file = new File(sheetsDir(), sheetFileName(name));
  if (!file.exists) return [];
  const r = await readFile(memorySource(await file.bytes()), file.name);
  return r.kind === 'sheet' ? (r.sheets[0]?.rows ?? []) : [];
}

/** Writes [rows] as the sheet [name]; the file's address. */
async function writeSheet(name: string, rows: ReturnType<typeof appended>): Promise<File> {
  const dir = sheetsDir();
  if (!dir.exists) dir.create({ intermediates: true });
  const file = new File(dir, sheetFileName(name));
  if (file.exists) file.delete();
  file.create();
  await file.write(toXlsx([{ name: name.slice(0, 31), rows }]));
  return file;
}

/** Reads one photo: its text, then the model looking at it, into receipts. */
async function readOne(photo: string): Promise<Receipt[]> {
  const ocr = await photoTextOrNull(photo);
  const r = await askLlm(receiptPrompt(ocr), photo, () => {}, {
    system: RECEIPT_SYSTEM,
    maxTokens: 500,
    scratch: true,
  });
  return parseReceipts(r.text, new Date());
}

/**
 * The receipts in [photos] as rows for the sheet the user named ([said]; empty: "Receipts"): a
 * card with the rows, and on its tap the sheet is written. Returns the reply that shows the card.
 */
export async function receiptsToRows(
  photos: string[],
  said: string,
  status: (line: string) => void,
  offRecord = false,
): Promise<PlannedAction> {
  if (!photos.length) return say('Send me a photo of the receipt, and I will add it to a sheet.');
  const found: Receipt[] = [];
  let unread = 0;
  for (const [i, photo] of photos.slice(0, MAX_RECEIPTS).entries()) {
    if (answerStopped()) return say('Stopped. Nothing was added.');
    status(
      photos.length > 1 ? `Reading receipt ${i + 1} of ${photos.length}…` : 'Reading the receipt…',
    );
    try {
      const got = await readOne(photo);
      if (got.length) found.push(...got);
      else unread++;
    } catch (e) {
      unread++;
      console.log(`[receipts] read: ${errorLabel(e)}`);
    }
  }
  if (!found.length)
    return say(
      photos.length > 1
        ? 'I could not read a receipt in those photos. Try a flat, well lit photo of each one.'
        : 'I could not read a receipt in that photo. Try a flat, well lit photo with the whole receipt in view.',
    );
  const sheet = sheetFor(said, keptSheets());
  let existing: Awaited<ReturnType<typeof rowsOf>> = [];
  try {
    existing = sheet.isNew ? [] : await rowsOf(sheet.name);
  } catch (e) {
    console.log(`[receipts] sheet: ${errorLabel(e)}`);
  }
  const { add, repeats } = newReceipts(existing, found);
  if (!add.length)
    return say(
      `${found.length === 1 ? 'That receipt is' : 'Those receipts are'} already in “${sheet.name}”, so nothing was added.`,
    );
  const card = receiptCard(sheet, add, repeats, unread);
  continueAfter({
    key: 'receipt-rows',
    text: card,
    label: add.length === 1 ? 'Add row' : `Add ${add.length} rows`,
    noRerun: true,
    run: async () => {
      let file: File;
      try {
        // Read again: the sheet may have changed while the card waited.
        const now = sheet.isNew ? [] : await rowsOf(sheet.name);
        file = await writeSheet(sheet.name, appended(now, newReceipts(now, add).add));
      } catch (e) {
        console.log(`[receipts] write: ${errorLabel(e)}`);
        notices.post({
          key: `receipts-failed:${Date.now()}`,
          kind: 'info',
          text: `I could not write to “${sheet.name}”.`,
        });
        return false;
      }
      const text = `Added ${add.length === 1 ? '1 row' : `${add.length} rows`} to “${sheet.name}”.`;
      record(
        {
          tool: 'receipt_rows',
          kind: 'file',
          app: 'Sidekick',
          item: sheet.name,
          open: `doc:${file.uri}`,
          status: 'done',
          note: text,
          by: 'sidekick',
        },
        offRecord,
      );
      notices.post({
        key: `receipts-done:${Date.now()}`,
        kind: 'info',
        text,
        open: `doc:${file.uri}`,
      });
      return true;
    },
  });
  return say(
    `${add.length === 1 ? 'I read 1 receipt' : `I read ${add.length} receipts`}. Tap the button below to add ${add.length === 1 ? 'it' : 'them'} to “${sheet.name}”; to use another sheet, say its name.`,
  );
}
