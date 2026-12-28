import { Directory, File } from 'expo-file-system';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { whileAsking } from '@/engine/permission-guard';
import { modelPath } from '@/engine/downloads';
import { OCR_FILES } from '@/engine/models';
import { ocrReady } from '@/engine/photo-ocr';
import { getSettings, updateSettings } from '@/engine/settings';
import { mayGrowMemory } from '@/engine/storage-guard';
import { readDeviceFile } from '@/files/device';
import { type PdfReadOptions, readPdfPages } from './pdf-read';
import { getDb } from './db';
import { deleteOrigin, syncFolderImages } from './gallery';
import { folderOrigin, isImageFile } from './gallery-logic';
import {
  CALENDAR_AHEAD_MS,
  CALENDAR_PAST_MS,
  type ContactRow,
  eventItem,
  type Existing,
  findContacts,
  FILE_LIMITS,
  fileItems,
  fileKeyPrefix,
  folderKeyPrefix,
  indexableKind,
  isDue,
  notificationKey,
  keptWithoutCodes,
  notificationText,
  numberAnswer,
  PDF_LIMITS,
  pdfUnchanged,
  pdfVer,
  planSync,
  retentionCutoff,
  type NotificationEntry,
  type SourceItem,
  type SourceKind,
  type SyncedSource,
} from './sources-logic';
import { deleteKind, deleteMoment } from './store';
import { errorLabel, fileKind } from '@/engine/log';
import { contactLink } from '@/integrations/open-item';
import type { ItemLink } from '@/integrations/types';

/**
 * "Your data sources": notes, picked folders, calendar, contacts and (Android) notifications.
 * Each is off until the user turns it on. Imported items are ordinary moments in the encrypted
 * database (kinds note / file / event / notification), so search and embedding work as for
 * anything heard; contacts live in their own table and are used for names and phone numbers.
 */

const isAndroid = Platform.OS === 'android';

// Loaded only when a source is used: nothing extra at app start for people who never turn them on.
const calendarApi = () => import('expo-calendar');
const contactsApi = () => import('expo-contacts');

let indexed = false;
async function db() {
  const d = await getDb();
  if (!indexed) {
    await d.execute('CREATE INDEX IF NOT EXISTS moments_source_key ON moments(source_key)');
    indexed = true;
  }
  return d;
}

async function existingUnder(prefix: string): Promise<Existing[]> {
  const d = await db();
  // substr instead of LIKE: content:// URIs contain % and _.
  const r = await d.execute(
    'SELECT id, source_key, source_ver FROM moments WHERE source_key IS NOT NULL AND substr(source_key, 1, ?) = ?',
    [prefix.length, prefix],
  );
  return r.rows.map((x) => ({
    id: x.id as number,
    key: x.source_key as string,
    ver: (x.source_ver as string | null) ?? null,
  }));
}

/** Makes the stored items under [prefix] match [incoming]; returns how many changed. */
async function syncItems(
  kind: SourceKind,
  prefix: string,
  incoming: SourceItem[],
  now = Date.now(),
): Promise<number> {
  const cutoff = retentionCutoff(getSettings().retentionDays, now);
  const plan = planSync(
    await existingUnder(prefix),
    incoming.filter((i) => i.at >= cutoff),
  );
  const d = await db();
  await d.transaction(async (tx) => {
    for (const i of plan.insert) {
      await tx.execute(
        'INSERT INTO moments (kind, at, text, source_key, source_ver) VALUES (?, ?, ?, ?, ?)',
        [kind, i.at, i.text, i.key, i.ver],
      );
    }
    for (const u of plan.update) {
      await tx.execute(
        'UPDATE moments SET text = ?, at = ?, source_ver = ?, embedded = 0 WHERE id = ?',
        [u.text, u.at, u.ver, u.id],
      );
    }
  });
  for (const id of plan.remove) await deleteMoment(id);
  const n = plan.insert.length + plan.update.length + plan.remove.length;
  if (n)
    console.log(
      `[sources] ${kind}: +${plan.insert.length} ~${plan.update.length} -${plan.remove.length}`,
    );
  return n;
}

async function lastRun(source: SyncedSource): Promise<number | null> {
  const d = await db();
  const r = await d.execute('SELECT value FROM meta WHERE key = ?', [`sync.${source}`]);
  const v = r.rows[0]?.value as string | undefined;
  return v ? Number(v) : null;
}

async function markRun(source: SyncedSource, at: number | null) {
  const d = await db();
  if (at == null) await d.execute('DELETE FROM meta WHERE key = ?', [`sync.${source}`]);
  else
    await d.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
      `sync.${source}`,
      String(at),
    ]);
}

// --- Notes ---

/** Saves a typed note as a memory. */
export async function addNote(text: string, at = Date.now()) {
  const t = text.trim();
  if (!t) return;
  const d = await db();
  await d.execute('INSERT INTO moments (kind, at, text) VALUES (?, ?, ?)', ['note', at, t]);
}

/**
 * A file shared into Sidekick (a recording's transcript), kept as 'file' moments in passages like
 * a folder file, so search finds it and Delete by source removes it. [key] names the share.
 */
export async function addSharedFile(key: string, label: string, text: string, at = Date.now()) {
  const items = fileItems('shared:', key, label, at, text, '1', 400);
  if (!items.length) return 0;
  const d = await db();
  await d.transaction(async (tx) => {
    for (const i of items)
      await tx.execute(
        'INSERT INTO moments (kind, at, text, source_key, source_ver) VALUES (?, ?, ?, ?, ?)',
        ['file', i.at, i.text, i.key, i.ver],
      );
  });
  return items.length;
}

export async function countKind(kind: SourceKind): Promise<number> {
  const d = await db();
  const r = await d.execute('SELECT COUNT(*) AS n FROM moments WHERE kind = ?', [kind]);
  return (r.rows[0]?.n as number | undefined) ?? 0;
}

// --- Folders ---

/**
 * Where the system pickers open (Android hints; the user can still go anywhere). Android doesn't
 * let apps pick the whole Download folder, so its files are picked one by one.
 */
export const PICK_START = {
  documents: 'content://com.android.externalstorage.documents/document/primary%3ADocuments',
  downloads: 'content://com.android.externalstorage.documents/document/primary%3ADownload',
};

/** Lets the user pick a folder (system picker; access is kept across restarts). */
export async function pickFolder(initialUri?: string): Promise<string | null> {
  try {
    const dir = await Directory.pickDirectoryAsync(isAndroid ? initialUri : undefined);
    const uris = getSettings().folderUris;
    if (!uris.includes(dir.uri)) updateSettings({ folderUris: [...uris, dir.uri] });
    await markRun('folders', null);
    return dir.uri;
  } catch (e) {
    // Cancelled.
    console.log(`[sources] folder pick: ${errorLabel(e)}`);
    return null;
  }
}

export async function removeFolder(uri: string) {
  updateSettings({ folderUris: getSettings().folderUris.filter((u) => u !== uri) });
  await (await db()).execute('DELETE FROM meta WHERE key = ?', [`pdf.empty.${uri}`]);
  for (const e of await existingUnder(folderKeyPrefix(uri))) await deleteMoment(e.id);
  await deleteOrigin(folderOrigin(uri));
}

/**
 * Folders and files off: everything read from them is deleted and the picks are forgotten (the
 * files themselves are not touched). Shared-in files stay (they have their own delete).
 */
export async function stopFolders() {
  const { folderUris } = getSettings();
  updateSettings({ sourceFolders: false });
  for (const uri of folderUris) await removeFolder(uri);
  for (const e of await existingUnder(folderKeyPrefix(PICKED))) await deleteMoment(e.id);
  updateSettings({ folderUris: [], fileUris: [] });
  await markRun('folders', null);
}

/** Picked single files share one key space (no folder). */
const PICKED = 'picked';

/**
 * Lets the user pick files (several at once). Android keeps access to them across restarts; the
 * iPhone gives a copy, so it is read now and kept until removed (pick it again to update it).
 */
export async function pickFiles(initialUri?: string): Promise<number> {
  try {
    const r = await File.pickFileAsync({
      multipleFiles: true,
      initialUri: isAndroid ? initialUri : undefined,
    });
    if (r.canceled) return 0;
    const picked = r.result.map((f) => f.uri);
    const uris = getSettings().fileUris;
    updateSettings({ fileUris: [...uris, ...picked.filter((u) => !uris.includes(u))] });
    return await syncPickedFiles();
  } catch (e) {
    console.log(`[sources] file pick: ${errorLabel(e)}`);
    return 0;
  }
}

export async function removePickedFile(uri: string) {
  updateSettings({ fileUris: getSettings().fileUris.filter((u) => u !== uri) });
  for (const e of await existingUnder(fileKeyPrefix(PICKED, uri))) await deleteMoment(e.id);
}

/** A readable name for a picked file URI. */
export const fileLabel = folderLabel;

/**
 * One file's text, whatever its type, or null when it isn't a type Sidekick reads: PDFs through
 * the phone's PDF reader (and OCR), everything else through the one file reader (src/files:
 * text, Office, sheets, e-books…). Picked files and folder files both read through it.
 */
export async function readAnyFile(
  file: File,
): Promise<{ text: string; complete: boolean; ocrPages: number } | null> {
  const kind = indexableKind(file.name, file.size, isAndroid);
  if (kind === 'pdf') return readPdf(file.uri);
  if (kind) return { text: await documentText(file), complete: true, ocrPages: 0 };
  return null;
}

async function syncPickedFiles(): Promise<number> {
  const uris = getSettings().fileUris;
  const existing = await existingUnder(folderKeyPrefix(PICKED));
  const incoming: SourceItem[] = [];
  for (const uri of uris) {
    const prefix = fileKeyPrefix(PICKED, uri);
    const old = existing.filter((e) => e.key.startsWith(prefix));
    const file = new File(uri);
    const keepOld = (at: number) =>
      old.forEach((e) => incoming.push({ key: e.key, ver: e.ver!, at, text: '' }));
    let exists = false;
    try {
      exists = file.exists;
    } catch {
      exists = false;
    }
    if (!exists) {
      // iPhone copies can be cleared by the system: what was read stays. Android: it was deleted.
      if (!isAndroid) keepOld(0);
      continue;
    }
    const modified = file.modificationTime ?? 0;
    if (
      pdfUnchanged(
        old.map((e) => e.ver),
        modified,
        ocrReady(),
      )
    ) {
      keepOld(modified);
      continue;
    }
    try {
      const r = await readAnyFile(file);
      if (!r) continue;
      const ver = pdfVer(modified, r.complete);
      incoming.push(
        ...fileItems(PICKED, uri, file.name, modified, r.text, ver, PDF_LIMITS.maxChunks),
      );
    } catch (e) {
      console.log(`[sources] can't read a picked file: ${errorLabel(e)}`);
    }
  }
  return syncItems('file', folderKeyPrefix(PICKED), incoming);
}

/** A readable name for a picked folder URI. */
export function folderLabel(uri: string): string {
  const last = decodeURIComponent(uri).split(/[/:]/).filter(Boolean).pop();
  return last ?? uri;
}

type FoundFile = { file: File; path: string; kind: 'text' | 'pdf' | 'doc' };

function walk(dir: Directory, path: string, depth: number, out: FoundFile[], images: File[]) {
  if (depth > FILE_LIMITS.maxDepth || out.length >= FILE_LIMITS.maxFiles) return;
  let items: (Directory | File)[] = [];
  try {
    items = dir.list();
  } catch (e) {
    console.log(`[sources] can't list a folder: ${errorLabel(e)}`);
    return;
  }
  for (const item of items) {
    if (out.length >= FILE_LIMITS.maxFiles) return;
    const p = path ? `${path}/${item.name}` : item.name;
    if (item instanceof Directory) {
      if (!item.name.startsWith('.')) walk(item, p, depth + 1, out, images);
      continue;
    }
    // Photos and screenshots in a picked folder: found by phone search (gallery.ts).
    if (isImageFile(item.name)) {
      if (images.length < FILE_LIMITS.maxFiles) images.push(item);
      continue;
    }
    // PDFs need the native PDF reader (Android).
    const kind = indexableKind(item.name, item.size, isAndroid);
    if (kind) out.push({ file: item, path: p, kind });
  }
}

/** A document's words through the file readers (src/files); a spreadsheet's summary first. */
async function documentText(file: File): Promise<string> {
  const r = await readDeviceFile(file.uri, file.name, file.type || undefined);
  if (r.kind === 'text') return r.text;
  if (r.kind === 'sheet') return `${r.summary}\n\n${r.text}`;
  return '';
}

/** A PDF's text, page by page, on the native side (Android): embedded text, else OCR. */
export async function readPdf(uri: string, opts: PdfReadOptions = {}) {
  const ocr = ocrReady();
  const t0 = Date.now();
  const r = await readPdfPages(
    {
      pageText: (i) => SidekickNative.pdfPageText(uri, i),
      pageOcr: ocr
        ? async (i) =>
            (
              await SidekickNative.pdfPageOcr(
                uri,
                i,
                modelPath(OCR_FILES.det),
                modelPath(OCR_FILES.rec),
                modelPath(OCR_FILES.dict),
              )
            ).lines
        : null,
    },
    opts,
  );
  console.log(
    `[sources] pdf: ${r.text.length} chars, ${r.pagesRead} of ${r.pages} pages, ${r.ocrPages} OCR pages, ${Date.now() - t0} ms`,
  );
  return r;
}

/** PDFs that had no readable text, by URI → version, so scans don't OCR them every time. */
async function emptyPdfs(folderUri: string): Promise<Record<string, string>> {
  const d = await db();
  const r = await d.execute('SELECT value FROM meta WHERE key = ?', [`pdf.empty.${folderUri}`]);
  try {
    return JSON.parse((r.rows[0]?.value as string | undefined) ?? '{}');
  } catch {
    return {};
  }
}

async function saveEmptyPdfs(folderUri: string, map: Record<string, string>) {
  const d = await db();
  await d.execute('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [
    `pdf.empty.${folderUri}`,
    JSON.stringify(map),
  ]);
}

async function syncFolder(folderUri: string): Promise<number> {
  const root = new Directory(folderUri);
  const files: FoundFile[] = [];
  const images: File[] = [];
  walk(root, folderLabel(folderUri), 0, files, images);
  await syncFolderImages(
    folderUri,
    images.map((f) => ({ uri: f.uri, name: f.name, modified: f.modificationTime ?? 0 })),
  );
  const existing = await existingUnder(folderKeyPrefix(folderUri));
  const hasPdfs = files.some((f) => f.kind === 'pdf');
  const ocr = hasPdfs && ocrReady();
  const wasEmpty = await emptyPdfs(folderUri);
  const nowEmpty: Record<string, string> = {};
  let ocrPages = 0;
  const incoming: SourceItem[] = [];
  for (const { file, path, kind } of files) {
    const modified = file.modificationTime ?? 0;
    const prefix = fileKeyPrefix(folderUri, file.uri);
    const old = existing.filter((e) => e.key.startsWith(prefix));
    const keepOld = () =>
      old.forEach((e) => incoming.push({ key: e.key, ver: e.ver!, at: modified, text: '' }));
    if (kind !== 'pdf' && old.length && old.every((e) => e.ver === String(modified))) {
      // Unchanged since the last scan: keep as is without reading it.
      keepOld();
      continue;
    }
    if (kind === 'pdf') {
      const vers = old.map((e) => e.ver);
      const emptyVer = wasEmpty[file.uri];
      if (emptyVer != null && pdfUnchanged([emptyVer], modified, ocr)) {
        nowEmpty[file.uri] = emptyVer;
        continue;
      }
      if (pdfUnchanged(vers, modified, ocr)) {
        keepOld();
        continue;
      }
      // Enough OCR for one scan: the rest (and their old passages) wait for the next.
      if (ocrPages >= PDF_LIMITS.ocrPagesPerScan) {
        keepOld();
        if (emptyVer != null) nowEmpty[file.uri] = emptyVer;
        continue;
      }
      try {
        const r = await readPdf(file.uri);
        ocrPages += r.ocrPages;
        const ver = pdfVer(modified, r.complete);
        const items = fileItems(
          folderUri,
          file.uri,
          path,
          modified,
          r.text,
          ver,
          PDF_LIMITS.maxChunks,
        );
        if (!items.length) nowEmpty[file.uri] = ver;
        incoming.push(...items);
      } catch (e) {
        // Password-protected, damaged, or not seekable (some cloud folders).
        console.log(`[sources] can't read a ${fileKind(path)}: ${errorLabel(e)}`);
      }
      continue;
    }
    try {
      const text = (await readAnyFile(file))?.text ?? '';
      if (text) incoming.push(...fileItems(folderUri, file.uri, path, modified, text));
    } catch (e) {
      console.log(`[sources] can't read a ${fileKind(path)}: ${errorLabel(e)}`);
    }
  }
  if (hasPdfs || Object.keys(wasEmpty).length) await saveEmptyPdfs(folderUri, nowEmpty);
  return syncItems('file', folderKeyPrefix(folderUri), incoming);
}

export async function syncFolders(): Promise<number> {
  let n = 0;
  if (getSettings().fileUris.length || (await existingUnder(folderKeyPrefix(PICKED))).length)
    try {
      n += await syncPickedFiles();
    } catch (e) {
      console.log(`[sources] picked files sync failed: ${errorLabel(e)}`);
    }
  for (const uri of getSettings().folderUris) {
    try {
      n += await syncFolder(uri);
    } catch (e) {
      console.log(`[sources] folder sync failed: ${errorLabel(e)}`);
    }
  }
  return n;
}

// --- Calendar ---

export async function requestCalendar(): Promise<boolean> {
  const Calendar = await calendarApi();
  if ((await Calendar.getCalendarPermissions()).status === 'granted') return true;
  return whileAsking(
    async () => (await Calendar.requestCalendarPermissions()).status === 'granted',
  );
}

export async function syncCalendar(now = Date.now()): Promise<number> {
  const Calendar = await calendarApi();
  if ((await Calendar.getCalendarPermissions()).status !== 'granted') return 0;
  // The same reading as the chat's (integrations/calendar.ts): the calendars the phone shows, and
  // on Android the legacy query when the next API lists none of them.
  const { readEvents } = await import('@/integrations/calendar');
  const events = await readEvents(now - CALENDAR_PAST_MS, now + CALENDAR_AHEAD_MS);
  const items = events.map((e) =>
    eventItem({
      id: e.id,
      title: e.title,
      start: e.start,
      end: e.end,
      allDay: e.allDay,
      location: e.location || null,
      notes: e.notes || null,
    }),
  );
  return syncItems('event', 'cal:', items, now);
}

// --- Contacts ---

export async function requestContacts(): Promise<boolean> {
  const Contacts = await contactsApi();
  if ((await Contacts.getPermissionsAsync()).status === 'granted') return true;
  return whileAsking(async () => (await Contacts.requestPermissionsAsync()).status === 'granted');
}

export async function syncContacts(): Promise<number> {
  const Contacts = await contactsApi();
  if ((await Contacts.getPermissionsAsync()).status !== 'granted') return 0;
  const all = await Contacts.Contact.getAllDetails([
    Contacts.ContactField.FULL_NAME,
    Contacts.ContactField.PHONES,
  ] as const);
  const rows = all
    .map((c) => ({
      id: String(c.id),
      name: (c.fullName ?? '').trim(),
      phones: (c.phones ?? [])
        .filter((p) => p.number)
        .map((p) => ({ label: p.label ?? null, number: String(p.number) })),
    }))
    .filter((c) => c.name);
  const d = await db();
  await d.transaction(async (tx) => {
    await tx.execute('DELETE FROM contacts');
    for (const c of rows) {
      await tx.execute('INSERT OR REPLACE INTO contacts (id, name, phones) VALUES (?, ?, ?)', [
        c.id,
        c.name,
        JSON.stringify(c.phones),
      ]);
    }
  });
  console.log(`[sources] contacts: ${rows.length}`);
  return rows.length;
}

async function contactRows(): Promise<ContactRow[]> {
  const d = await db();
  const r = await d.execute('SELECT name, phones FROM contacts ORDER BY name');
  return r.rows.map((x) => ({
    name: x.name as string,
    phones: JSON.parse((x.phones as string) || '[]'),
  }));
}

/** Contact names (empty unless contacts are on), e.g. to suggest a name for a voice. */
export async function contactNames(): Promise<string[]> {
  if (!getSettings().sourceContacts) return [];
  return (await contactRows()).map((c) => c.name);
}

export async function clearContacts() {
  const d = await db();
  await d.execute('DELETE FROM contacts');
  await markRun('contacts', null);
}

/** Questions answered straight from the phone's data, with no model: "what's Sam's number". */
/** A contact's number or email by name (the model read the request; contacts must be on). */
/** A button for each contact the name finds (up to 3), opening it in the Contacts app. */
export async function contactLinks(name: string): Promise<ItemLink[]> {
  if (!getSettings().sourceContacts) return [];
  const d = await db();
  const r = await d.execute('SELECT id, name, phones FROM contacts ORDER BY name');
  const rows = r.rows.map((x) => ({
    id: String(x.id),
    name: x.name as string,
    phones: JSON.parse((x.phones as string) || '[]') as ContactRow['phones'],
  }));
  const found = findContacts(name, rows).filter((c) => c.phones.length);
  if (found.length > 3) return [];
  return found.map((c) => contactLink((c as (typeof rows)[number]).id, c.name));
}

export async function contactDetails(name: string): Promise<string> {
  if (!getSettings().sourceContacts)
    return 'Contacts are off. Turn them on in Settings, Your data, to ask for numbers.';
  return numberAnswer(name, await contactRows());
}

/**
 * Whether any contact with a phone number matches [name] (else the number may be in memory).
 * True with Contacts off: that reply says to turn them on.
 */
export async function hasContactNumber(name: string): Promise<boolean> {
  if (!getSettings().sourceContacts) return true;
  return findContacts(name, await contactRows()).some((c) => c.phones.length > 0);
}

// --- Notifications (Android) ---

export function notificationAccessGranted(): boolean {
  return isAndroid && SidekickNative.notificationAccessGranted();
}

export function openNotificationAccess() {
  if (isAndroid) SidekickNative.openNotificationAccessSettings();
}

export function setNotificationCapture(enabled: boolean) {
  if (isAndroid) SidekickNative.notificationsSetCapture(enabled);
}

/** Moves notifications the listener kept into memory (each distinct text once). */
export async function ingestNotifications(): Promise<number> {
  if (!isAndroid) return 0;
  const lines = SidekickNative.notificationsDrain();
  if (!lines.length || !getSettings().sourceNotifications) return 0;
  const d = await db();
  const cutoff = retentionCutoff(getSettings().retentionDays, Date.now());
  let added = 0;
  for (const line of lines) {
    let e: NotificationEntry;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    // The listener already skips Sidekick's own notifications.
    const text = notificationText(e);
    if (!text || e.at < cutoff) continue;
    const key = notificationKey(e, text);
    const r = await d.execute('SELECT 1 FROM moments WHERE source_key = ? LIMIT 1', [key]);
    if (r.rows.length) continue;
    await d.execute(
      'INSERT INTO moments (kind, at, text, source_key, source_ver) VALUES (?, ?, ?, ?, ?)',
      ['notification', e.at, text, key, '1'],
    );
    added++;
  }
  return added;
}

const CODES_CLEANED_KEY = 'notifications.codes-cleaned';

/**
 * Once after an update: the notifications kept in memory lose the codes an older version left in
 * them (code-shape.ts). On the phone only; the vector is made again from the new text.
 */
export async function cleanKeptCodes(): Promise<number> {
  if (SidekickNative.kvGet(CODES_CLEANED_KEY)) return 0;
  const d = await db();
  const r = await d.execute("SELECT id, text FROM moments WHERE kind = 'notification'");
  let n = 0;
  for (const row of r.rows) {
    const text = keptWithoutCodes(String(row.text ?? ''));
    if (!text) continue;
    await d.execute('UPDATE moments SET text = ?, embedded = 0 WHERE id = ?', [text, row.id]);
    n++;
  }
  SidekickNative.kvSet(CODES_CLEANED_KEY, '1');
  return n;
}

// --- Scheduling ---

/** Re-reads whichever enabled sources are due. Cheap when nothing is due; call when idle. */
export async function syncSourcesIfDue(now = Date.now()): Promise<number> {
  // Phone storage full: imports wait (they are re-scanned once there is space).
  if (!mayGrowMemory()) return 0;
  const s = getSettings();
  let n = 0;
  const run = async (on: boolean, source: SyncedSource, fn: () => Promise<number>) => {
    if (!on || !isDue(source, await lastRun(source), now)) return;
    try {
      n += await fn();
    } catch (e) {
      console.log(`[sources] ${source} sync failed: ${errorLabel(e)}`);
    }
    await markRun(source, now);
  };
  try {
    await cleanKeptCodes();
  } catch (e) {
    console.log(`[sources] codes not cleaned: ${errorLabel(e)}`);
  }
  try {
    n += await ingestNotifications();
  } catch (e) {
    console.log(`[sources] notifications failed: ${errorLabel(e)}`);
  }
  // Screen memory (its own switch, screen-memory.ts): saved in batches, old ones deleted.
  try {
    const { ingestScreen, pruneScreen } = await import('./screen-memory');
    n += await ingestScreen(now);
    await pruneScreen(now);
  } catch (e) {
    console.log(`[sources] screen memory failed: ${errorLabel(e)}`);
  }
  await run(
    s.sourceFolders && !s.searchPaused && (s.folderUris.length > 0 || s.fileUris.length > 0),
    'folders',
    syncFolders,
  );
  await run(s.sourceCalendar, 'calendar', () => syncCalendar(now));
  await run(s.sourceContacts, 'contacts', syncContacts);
  return n;
}

/** Re-scans one source now (e.g. right after it is turned on). */
export async function syncNow(source: SyncedSource): Promise<number> {
  await markRun(source, null);
  const fn = { folders: syncFolders, calendar: () => syncCalendar(), contacts: syncContacts }[
    source
  ];
  const n = await fn();
  await markRun(source, Date.now());
  return n;
}

/** Deletes everything one source added and turns it off, so a re-scan doesn't bring it back. */
export async function deleteSource(
  source: 'notes' | 'folders' | 'calendar' | 'contacts' | 'notifications',
) {
  updateSettings(
    {
      notes: { sourceNotes: false },
      folders: { sourceFolders: false },
      calendar: { sourceCalendar: false },
      contacts: { sourceContacts: false },
      notifications: { sourceNotifications: false },
    }[source],
  );
  if (source === 'notifications') setNotificationCapture(false);
  switch (source) {
    case 'notes':
      return deleteKind('note');
    case 'folders':
      await deleteKind('file');
      for (const uri of getSettings().folderUris) await deleteOrigin(folderOrigin(uri));
      return markRun('folders', null);
    case 'calendar':
      await deleteKind('event');
      return markRun('calendar', null);
    case 'contacts':
      return clearContacts();
    case 'notifications':
      if (isAndroid) SidekickNative.notificationsDrain();
      return deleteKind('notification');
  }
}
