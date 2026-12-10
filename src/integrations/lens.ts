/**
 * Google Lens hand-off (a reverse image search): the photo goes out of the phone only here, after
 * the user tapped Search with Google Lens on the card (actions.ts planLens). Nothing is scraped
 * and Sidekick makes no request itself: the photo is given to another app, which the user sees
 * open, and Sidekick never sees the result.
 *
 * Android: the photo is copied into the share folder (the only place the share provider serves)
 * and sent as ACTION_SEND straight to the Google app (com.google.android.googlequicksearchbox,
 * which offers Lens for an image); without the Google app, the phone's share sheet. iPhone: the
 * share sheet, which lists the Google app when it is installed. With no share sheet at all,
 * Google's Lens page opens in the browser, where the photo is picked.
 */
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';

import { LENS_UPLOAD_URL } from '@/web/search-engine';

import { integrationsNative } from './native';
import { copyForShare } from './share';

const MIME: Record<string, string> = { png: 'image/png', webp: 'image/webp', heic: 'image/heic' };

/** The mime type of a photo file by its name: a photo from the camera is a JPEG. */
export const photoMime = (uri: string) =>
  MIME[uri.split('?')[0].split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg';

/** How the photo reached Google on Android: the Google app itself, or the phone's share sheet. */
export type AndroidLens = 'google' | 'sheet' | false;

/** What the person is told after each way of handing the photo over. */
export const LENS_NOTES = {
  google: 'Opened the Google app: Lens searches the photo there.',
  sheet: 'Pick Google or Lens in the share sheet to search the photo.',
  browser: 'Opened Google Lens in your browser: pick the photo there.',
  none: 'No app or browser could take the photo.',
} as const;

/**
 * Android: the photo to the Google app (Lens), else the share sheet; false when this is not
 * Android with the integrations module, or neither opened. A copy of the photo in the share
 * folder is what leaves (Share.kt serves nothing else).
 */
export async function androidLens(photo: string, mime: string): Promise<AndroidLens> {
  const n = integrationsNative();
  if (!n?.shareFiles) return false;
  const copy = await copyForShare(photo, 'photo.jpg', 'sent', mime);
  if (!copy) return false;
  const send = (app: string) => {
    try {
      return n.shareFiles!([copy.path], [copy.mime], app, '', null);
    } catch {
      return false;
    }
  };
  if (send('google')) return 'google';
  return send('') ? 'sheet' : false;
}

export async function sendToLens(
  photo: string,
  share: (uri: string, mime: string) => Promise<boolean> = shareSheet,
  open: (url: string) => Promise<unknown> = (u) => Linking.openURL(u),
  android: (uri: string, mime: string) => Promise<AndroidLens> = androidLens,
): Promise<{ ok: boolean; note: string }> {
  const mime = photoMime(photo);
  const a = await android(photo, mime).catch(() => false as const);
  if (a) return { ok: true, note: LENS_NOTES[a] };
  if (await share(photo, mime).catch(() => false)) return { ok: true, note: LENS_NOTES.sheet };
  const opened = await open(LENS_UPLOAD_URL).then(
    () => true,
    () => false,
  );
  return opened ? { ok: true, note: LENS_NOTES.browser } : { ok: false, note: LENS_NOTES.none };
}

async function shareSheet(uri: string, mime: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: 'Search with Google Lens' });
  return true;
}
