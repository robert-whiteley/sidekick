/**
 * The phone's notes apps (Android): which are installed, and handing a note to one of them as
 * shared text. On iPhone, and in builds without the native side, the share sheet opens instead
 * and the user picks the app. Sidekick never reads those apps.
 */
import { Platform, Share } from 'react-native';

import { integrationsNative } from './native';
import { type NoteApp, noteAppsFrom, parseApps } from './note-apps-logic';

/** The notes apps on this phone, by name ([] on iPhone or when the phone can't say). */
export function installedNoteApps(): NoteApp[] {
  if (Platform.OS !== 'android') return [];
  const n = integrationsNative();
  if (!n) return [];
  try {
    return noteAppsFrom(parseApps(n.shareTargets?.()), parseApps(n.launchableApps?.()));
  } catch {
    return [];
  }
}

/**
 * Hands [text] (with [title]) to the notes app [pkg]: 'app' when it opened with the note,
 * 'sheet' when the share sheet opened instead (no app named, or a build that can't name one),
 * 'none' when neither could be shown.
 */
export async function handToNotesApp(
  pkg: string | null,
  title: string,
  text: string,
): Promise<'app' | 'sheet' | 'none'> {
  const n = Platform.OS === 'android' ? integrationsNative() : null;
  if (pkg && n?.sendNote) return n.sendNote(pkg, title, text) ? 'app' : 'none';
  try {
    await Share.share(title ? { message: text, title } : { message: text });
    return 'sheet';
  } catch {
    return 'none';
  }
}
