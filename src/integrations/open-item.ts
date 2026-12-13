/**
 * Opens what a reply is about in its own app: a calendar event, a contact, the Clock's alarms or
 * timers, a conversation, or a screen of Sidekick. A target is a short string kept with the chat
 * message (`event:<id>`, `contact:<id>`, `clock:alarms`, `sms:<number>`, `whatsapp:<number>`,
 * `href:/memory`, `found:<address>` for a photo or file found on the phone, `doc:` / `savedoc:`
 * for a file made from an answer), made by the functions below so each tool says what it can open.
 *
 * What can't be opened, and why: one alarm or timer (the Clock app gives no id back: its list is
 * opened instead); a sent email (Sidekick may send through Gmail but not read it); a Telegram or
 * Signal chat (they take a shared text, not a chat to open); anything in another app on iPhone
 * except calendar events and contacts (Apple gives apps no way in).
 */
import { Linking, Platform } from 'react-native';

import { integrationsNative, type OpenMessageApp } from './native';
import type { ItemLink } from './types';

export const eventLink = (id: string, title = ''): ItemLink => ({
  label: title ? `Open ${clip(title)}` : 'Open in Calendar',
  open: `event:${id}`,
});

export const contactLink = (id: string, name: string): ItemLink => ({
  label: `Open ${clip(name)} in Contacts`,
  open: `contact:${id}`,
});

/** Android only: the Clock app's alarms or timers. */
export function clockLink(what: 'alarms' | 'timers'): ItemLink | undefined {
  if (Platform.OS !== 'android') return undefined;
  return { label: what === 'alarms' ? 'Open alarms' : 'Open timers', open: `clock:${what}` };
}

/** The conversation a message went to, where the app can be opened at it (Android). */
export function conversationLink(app: OpenMessageApp, number: string | null): ItemLink | undefined {
  if (Platform.OS !== 'android' || !number) return undefined;
  if (app === 'sms') return { label: 'Open in Messages', open: `sms:${number}` };
  if (app === 'whatsapp') return { label: 'Open in WhatsApp', open: `whatsapp:${number}` };
  return undefined;
}

/** A screen of Sidekick itself (to-dos and reminders). */
export const screenLink = (label: string, href: string): ItemLink => ({
  label,
  open: `href:${href}`,
});

const clip = (t: string) => (t.length > 28 ? `${t.slice(0, 27)}…` : t);

/** The in-app screen a target names, if it is one (the chat pushes it). */
export const hrefOf = (target: string) => (target.startsWith('href:') ? target.slice(5) : null);

/**
 * Events and contacts deleted since an answer linked them: their "Open …" button goes from the
 * chat (it would open nothing). Told by the delete itself, or found when opening one fails.
 */
const gone = new Set<string>();
const goneListeners = new Set<() => void>();
let goneVersion = 0;

export function markGone(targets: string[]) {
  const fresh = targets.filter((t) => !gone.has(t));
  if (!fresh.length) return;
  for (const t of fresh) gone.add(t);
  goneVersion++;
  for (const fn of goneListeners) fn();
}

export const isGone = (target: string) => gone.has(target);
/** For useSyncExternalStore: changes whenever something is marked gone. */
export const goneSnapshot = () => goneVersion;
export function onGone(fn: () => void): () => void {
  goneListeners.add(fn);
  return () => void goneListeners.delete(fn);
}

/** Opens the target in its app; false when this phone can't. */
export async function openItem(target: string): Promise<boolean> {
  const at = target.indexOf(':');
  const kind = target.slice(0, at);
  const id = target.slice(at + 1);
  const native = integrationsNative();
  try {
    switch (kind) {
      case 'event': {
        const { openEvent } = await import('./calendar');
        const ok = await openEvent(id);
        if (!ok) markGone([target]);
        return ok;
      }
      case 'contact': {
        if (Platform.OS === 'android' && native?.openLink)
          return native.openLink(`content://com.android.contacts/contacts/${id}`, '');
        const Contacts = await import('expo-contacts/legacy');
        await Contacts.presentFormAsync(id, null, { allowsEditing: false });
        return true;
      }
      case 'clock':
        return native?.showClock?.(id === 'timers' ? 'timers' : 'alarms') ?? false;
      case 'reminders':
        // The iPhone's Reminders app (Apple gives no link to one reminder).
        await Linking.openURL('x-apple-reminderkit://');
        return true;
      case 'sms':
        await Linking.openURL(`sms:${id}`);
        return true;
      case 'whatsapp':
        return native?.openMessage('whatsapp', id, '') ?? false;
      case 'url': {
        // A button made from text on the screen (screen-extract-logic.ts): a web page, a tracking
        // page, a map, the dialler or a new email, opened only on the user's tap, in its own app.
        const { SAFE_OPEN } = await import('@/engine/screen-extract-logic');
        if (!SAFE_OPEN.test(target)) return false;
        await Linking.openURL(id);
        return true;
      }
      case 'draft': {
        // The reply drafted from the screen (screen-actions.ts): the share sheet.
        return id === 'share'
          ? await (await import('@/engine/screen-actions')).shareReplyDraft()
          : false;
      }
      case 'found': {
        // A photo, file or folder found on the phone, in the phone's own app (Android).
        const { openOriginal } = await import('@/memory/gallery');
        return openOriginal(id);
      }
      case 'doc': {
        // A file made from an answer (save-as.ts), still in the app's cache.
        const { openMadeFile } = await import('@/engine/save-as');
        return await openMadeFile(id);
      }
      case 'savedoc': {
        const { saveMadeFile } = await import('@/engine/save-as');
        return await saveMadeFile(id);
      }
      default:
        return false;
    }
  } catch {
    return false;
  }
}
