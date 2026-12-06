/**
 * Google Lens hand-off (a reverse image search): the photo goes out of the phone only here, after
 * the user tapped Search with Google Lens on the card (actions.ts planLens). Nothing is scraped:
 * the photo is given to the Google app through the phone's share sheet, or Google's Lens page is
 * opened in the browser. Sidekick makes no request itself and never sees the result.
 */
import * as Sharing from 'expo-sharing';
import { Linking } from 'react-native';

import { LENS_UPLOAD_URL } from '@/web/search-engine';

const MIME: Record<string, string> = { png: 'image/png', webp: 'image/webp', heic: 'image/heic' };

/** The mime type of a photo file by its name: a photo from the camera is a JPEG. */
export const photoMime = (uri: string) =>
  MIME[uri.split('?')[0].split('.').pop()?.toLowerCase() ?? ''] ?? 'image/jpeg';

export async function sendToLens(
  photo: string,
  share: (uri: string, mime: string) => Promise<boolean> = shareSheet,
  open: (url: string) => Promise<unknown> = (u) => Linking.openURL(u),
): Promise<{ ok: boolean; note: string }> {
  if (await share(photo, photoMime(photo)).catch(() => false))
    return { ok: true, note: 'Pick Google or Lens in the share sheet to search the photo.' };
  const opened = await open(LENS_UPLOAD_URL).then(
    () => true,
    () => false,
  );
  return opened
    ? { ok: true, note: 'Opened Google Lens in your browser: pick the photo there.' }
    : { ok: false, note: 'No app or browser could take the photo.' };
}

async function shareSheet(uri: string, mime: string): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(uri, { mimeType: mime, dialogTitle: 'Search with Google Lens' });
  return true;
}
