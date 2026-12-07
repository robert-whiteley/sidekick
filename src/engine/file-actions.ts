/**
 * The file_action tool: share, rename, move, delete or open the photo or file find_on_phone
 * just found (found-item.ts). It works only on what the user already allowed for Phone search:
 * a file in a chosen folder is changed through that folder's own grant (the system's document
 * access, no all-files permission), a Photos-library photo through the phone's photo library,
 * which shows its own confirmation. Delete and move wait for a tap on a card that names the
 * file. The reply opens the file or, once it is gone or moved, says where it went.
 *
 * What the platforms don't allow, said in the reply: renaming a Photos-library photo (the
 * library has no rename for other apps), and moving a photo within the iPhone's library.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { record } from './activity';
import { continueAfter } from './continue-request';
import {
  type FileDo,
  fileCard,
  type Folder,
  type FoundItem,
  pickFolder,
  renamedTo,
} from './device-tools-logic';
import { foundItem, rememberFound } from './found-item';
import { launchOutcome } from './launch-logic';
import { errorLabel, logLabel } from './log';
import { notices } from './notices';
import { getSettings } from './settings';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import { getDb } from '@/memory/db';
import { LIBRARY } from '@/memory/gallery-logic';

/** A reply; `done` is added by a path that acted (activity-logic.ts). */
type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const say = (text: string, links?: ItemLink[]): Reply => ({ kind: 'reply', text, links });

/** A move or delete the user tapped on its card: its row in the record of what Sidekick did. */
const cardDone = (act: string, name: string, note: string, ok: boolean) =>
  record({
    tool: 'file_action',
    kind: 'file',
    app: 'Files',
    item: `${act}, ${name}`,
    open: null,
    status: ok ? 'done' : 'failed',
    note,
    by: 'sidekick',
  });

/** The button that opens the found original in the phone's own app (open-item.ts "found:"). */
export const foundLink = (item: Pick<FoundItem, 'kind' | 'ref'>): ItemLink => ({
  label: item.kind === 'photo' ? 'Open the photo' : 'Open the file',
  open: `found:${item.ref}`,
});

const folderLink = (uri: string): ItemLink => ({ label: 'Open the folder', open: `found:${uri}` });

/** Whether a found photo is in the Photos library (else: a file in a chosen folder). */
export async function fromLibrary(ref: string): Promise<boolean> {
  try {
    const d = await getDb();
    const r = await d.execute('SELECT origin FROM gallery WHERE key = ?', [ref]);
    return r.rows[0]?.origin === LIBRARY;
  } catch {
    return false;
  }
}

/** Folders the user chose for Phone search: the only places a file may be moved to. */
export async function allowedFolders(): Promise<Folder[]> {
  const { folderLabel } = await import('@/memory/sources');
  const s = getSettings();
  const uris = [...new Set([...s.folderUris, ...s.photoFolderUris])];
  return uris.map((uri) => ({ uri, label: folderLabel(uri) }));
}

const library = () => import('expo-media-library');

/** A copy in the app's cache, for the share sheet (it takes files, not other apps' addresses). */
async function cacheCopy(item: FoundItem): Promise<File> {
  const dir = new Directory(Paths.cache, 'share');
  if (!dir.exists) dir.create({ intermediates: true });
  const out = new File(dir, item.name || 'file');
  if (out.exists) out.delete();
  let from = item.ref;
  if (item.library) {
    const ML = await library();
    from = await new ML.Asset(item.ref).getUri();
  }
  await new File(from).copy(out);
  return out;
}

/** The index forgets what is gone or renamed, and picks up what is new, in the background. */
function refreshIndex(item: FoundItem) {
  void (async () => {
    try {
      if (item.kind === 'photo') {
        // A photo that can't be read any more leaves the index (gallery.ts shownCopy).
        const { shownCopy, listLibrary } = await import('@/memory/gallery');
        await shownCopy(item.ref);
        if (item.library) await listLibrary();
      }
      const { syncNow } = await import('@/memory/sources');
      await syncNow('folders');
    } catch (e) {
      console.log(`[file-action] index refresh: ${errorLabel(e)}`);
    }
  })();
}

async function deleteItem(item: FoundItem) {
  if (item.library) {
    // The phone's photo library asks the user itself before it deletes.
    const ML = await library();
    await new ML.Asset(item.ref).delete();
  } else new File(item.ref).delete();
}

/** Moves into [to] and returns the file's new address when known. */
async function moveItem(item: FoundItem, to: Folder): Promise<string | null> {
  const target = new Directory(to.uri);
  if (item.library) {
    // Out of the photo library into a folder: a copy there, then the library's own delete.
    const copy = await cacheCopy(item);
    try {
      await copy.copy(target);
    } finally {
      if (copy.exists) copy.delete();
    }
    await deleteItem(item);
    return null;
  }
  const f = new File(item.ref);
  await f.move(target);
  return f.uri;
}

const posted = (text: string) =>
  notices.post({ key: `file-action:${Date.now()}`, kind: 'info', text });

/** Runs one validated file_action call. */
export async function runFileAction(
  act: FileDo,
  args: { name?: string; folder?: string },
  now = Date.now(),
): Promise<PlannedAction> {
  const item = foundItem(now);
  if (!item)
    return say(
      'Which photo or file? Ask me to find it first, then I can share, rename, move or delete it.',
    );
  const what = item.kind === 'photo' ? 'photo' : 'file';
  // Android opens the original in the phone's own app; the iPhone has no such hand-over.
  const open = Platform.OS === 'android' ? [foundLink(item)] : [];
  try {
    switch (act) {
      case 'open':
        return say(`Here is the ${what} “${item.name}”.`, open);
      case 'share': {
        if (!(await Sharing.isAvailableAsync())) return say("Sharing isn't available here.", open);
        const copy = await cacheCopy(item);
        // Settles only when the sheet closes: a failure to open shows within moments.
        const shown = await launchOutcome(
          Sharing.shareAsync(copy.uri, { dialogTitle: `Share ${item.name}` }),
        );
        if (shown.state === 'failed')
          return say(`I couldn't open the share sheet for “${item.name}”.`, open);
        return {
          ...say(`I opened the share sheet with “${item.name}” to choose where to send it.`, open),
          done: true,
        };
      }
      case 'rename': {
        if (item.library)
          return say(
            "The phone's photo library doesn't let other apps rename a photo. I can share it, " +
              'delete it, or move it to one of your folders, where it can be renamed.',
            open,
          );
        const next = renamedTo(item.name, args.name ?? '');
        if (!next) return say(`What should “${item.name}” be called?`, open);
        if (next === item.name) return say(`It is already called “${next}”.`, open);
        const f = new File(item.ref);
        f.rename(next);
        const renamed: FoundItem = { ...item, ref: f.uri, name: next, at: now };
        rememberFound(renamed);
        refreshIndex(item);
        return {
          ...say(
            `Renamed “${item.name}” to “${next}”.`,
            Platform.OS === 'android' ? [foundLink(renamed)] : [],
          ),
          done: true,
        };
      }
      case 'move': {
        if (Platform.OS === 'ios' && item.library)
          return say(
            "On iPhone a photo stays in the Photos library; apps can't move it to a folder. " +
              'I can share it (Save to Files is in the share sheet) or delete it.',
            open,
          );
        const folders = (await allowedFolders()).filter((f) => !item.ref.startsWith(`${f.uri}/`));
        if (!folders.length)
          return say(
            'I can move it only into a folder you have chosen for Phone search, and there is ' +
              'no other one yet. Add the folder in Settings → Phone search, then ask again.',
            [{ label: 'Open Phone search', open: 'href:/settings/phone-search' }],
          );
        const to = pickFolder(folders, args.folder ?? '');
        if (!to)
          return say(
            `Which folder? I can move it to: ${folders.map((f) => f.label).join(', ')}.`,
            open,
          );
        const card = fileCard(item, 'move', to.label);
        continueAfter({
          key: 'file-move',
          text: card.text,
          label: card.button,
          approval: true,
          noRerun: true,
          run: async () => {
            try {
              const uri = await moveItem(item, to);
              rememberFound(uri ? { ...item, ref: uri, library: false, at: Date.now() } : null);
              refreshIndex(item);
              posted(`Moved “${item.name}” to “${to.label}”.`);
              cardDone('move', item.name, `Moved to “${to.label}”.`, true);
            } catch (e) {
              console.log(`[file-action] move: ${errorLabel(e)}`);
              posted(`“${item.name}” was not moved: the phone refused it.`);
              cardDone('move', item.name, 'The phone refused it.', false);
            }
            return true;
          },
        });
        return say(`Tap Move on the card to move “${item.name}” to “${to.label}”.`, [
          ...open,
          ...(Platform.OS === 'android' ? [folderLink(to.uri)] : []),
        ]);
      }
      case 'favourite': {
        // Favourites are the Photos library's own mark; a file in a folder has none.
        if (!item.library)
          return say(
            `Only photos in the Photos library can be favourites, and “${item.name}” is not one.`,
            open,
          );
        const ML = await library();
        await new ML.Asset(item.ref).setFavorite(true);
        return { ...say(`Marked “${item.name}” as a favourite.`, open), done: true };
      }
      case 'album': {
        const album = (args.folder ?? '').trim();
        if (!item.library)
          return say(
            'Albums are the Photos library’s own. A photo in a folder moves with “move it to” that folder.',
            open,
          );
        if (!album)
          return say('Which album? Tell me its name, and I will make it if it is new.', open);
        const ML = await library();
        const asset = new ML.Asset(item.ref);
        const found = await ML.Album.get(album);
        // New albums are made with the photo in them; the photo stays where it is in the library.
        if (found) await found.add(asset);
        else await ML.Album.create(album, [asset], false);
        return {
          ...say(`Added “${item.name}” to the album “${album}”${found ? '' : ' (new)'}.`, open),
          done: true,
        };
      }
      case 'delete': {
        const card = fileCard(item, 'delete');
        continueAfter({
          key: 'file-delete',
          text: card.text,
          label: card.button,
          approval: true,
          noRerun: true,
          byVoice: true,
          run: async () => {
            try {
              await deleteItem(item);
              rememberFound(null);
              refreshIndex(item);
              posted(`Deleted 1 ${what}: “${item.name}”.`);
              cardDone('delete', item.name, 'Deleted from the phone.', true);
            } catch (e) {
              console.log(`[file-action] delete: ${errorLabel(e)}`);
              posted(`Nothing was deleted: “${item.name}” is still on your phone.`);
              cardDone('delete', item.name, 'The phone refused it.', false);
            }
            return true;
          },
        });
        return say(`Tap Delete on the card to delete the ${what} “${item.name}”.`, open);
      }
    }
  } catch (e) {
    console.log(`[file-action] ${logLabel(act)}: ${errorLabel(e)}`);
    return say(`I couldn't ${act} “${item.name}”: the phone refused it.`, open);
  }
}
