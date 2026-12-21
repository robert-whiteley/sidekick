/**
 * Photos and files for a message or email: where they may come from (`resolveAttach`) and how
 * an approved draft hands them over (`handOver`). The pure rules and the card's words are in
 * share-logic.ts. Nothing here sends by itself except the Gmail path (gmail.ts, the address on
 * the card); every other route opens the phone's own screen and the person taps Send there.
 *
 * Android: another app's share screen or the share sheet (Share.kt, files through a provider
 * limited to the share folder), the mail app with the address filled in. iPhone: Messages and
 * Mail compose screens with the recipient filled in, or the share sheet (Share.swift).
 */
import { requireOptionalNativeModule } from 'expo';
import type * as FileSystem from 'expo-file-system';
import { Linking, Platform } from 'react-native';

import { foundItem } from '@/engine/found-item';

import { nameAttachment } from '@/engine/approvals';
import { gmailAvailable } from './gmail';
import { integrationsNative } from './native';
import { isOn } from './prefs';
import {
  attachRefusal,
  countLabel,
  routeNote,
  emailRoute,
  isImageMime,
  messageRoute,
  mimeFor,
  noAttachText,
  GATHERED,
  safeName,
  SHARE_MAX_ITEMS,
  type AttachChoice,
  type ShareEnv,
  type ShareItem,
  type ShareRoute,
  type ShareSource,
} from './share-logic';
import type { Draft, EmailFields, MessageFields } from './types';

type IosShare = {
  shareCapabilities?(): { text: boolean; mail: boolean };
  shareText?(to: string | null, body: string, paths: string[]): Promise<string>;
  shareMail?(to: string, subject: string, body: string, paths: string[]): Promise<string>;
  shareSheet?(paths: string[], text: string): Promise<string>;
};

/** The iPhone: no Android integrations module (that one only exists on Android). */
const onIphone = () => Platform.OS === 'ios' && !integrationsNative();

const ios = (): IosShare | null =>
  onIphone() ? requireOptionalNativeModule<IosShare>('SidekickNative') : null;

/** The phone's real abilities now, for the route (share-logic.ts). */
export function shareEnv(): ShareEnv {
  if (onIphone()) {
    let caps: { text: boolean; mail: boolean } | undefined;
    try {
      caps = ios()?.shareCapabilities?.();
    } catch {
      caps = undefined;
    }
    return {
      platform: 'ios',
      // Gmail once the person has signed in to Google for it (Settings → Connections → Email).
      gmail: isOn('email', 'send') && gmailAvailable(),
      canText: caps?.text,
      canMail: caps?.mail,
    };
  }
  return { platform: 'android', gmail: isOn('email', 'send') && gmailAvailable() };
}

/** Whether this phone can hand files to another app at all. */
export function canShareFiles(): boolean {
  return onIphone() ? !!ios()?.shareSheet : !!integrationsNative()?.shareFiles;
}

/** Where the copies for another app wait (Share.kt and Share.swift only read from here). */
const SHARE_DIR = 'share-out';
const KEEP_MS = 2 * 86_400_000;

const noScheme = (uri: string) => uri.replace(/^file:\/\//, '');
const withScheme = (path: string) => (path.startsWith('file:') ? path : `file://${path}`);

/** The file system module, loaded when files are first copied (not at every start of a chat). */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = () => require('expo-file-system') as typeof FileSystem;

function shareFolder(): FileSystem.Directory {
  const { Directory, Paths } = fs();
  const dir = new Directory(Paths.cache, SHARE_DIR);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** Copies from earlier days go; the copy being sent now is in a folder of its own. */
function tidy(dir: FileSystem.Directory, now: number) {
  const { Directory } = fs();
  try {
    for (const old of dir.list())
      if (old instanceof Directory && now - Number(old.name.split('-')[0]) > KEEP_MS) old.delete();
  } catch {
    // Cleaning up is best effort.
  }
}

let seq = 0;

/** A copy of [from] (a file address or path) in the share folder, as one attachment. */
export async function copyForShare(
  from: string,
  name: string,
  source: ShareSource,
  mime?: string | null,
  now = Date.now(),
): Promise<ShareItem | null> {
  try {
    const { Directory, File } = fs();
    const root = shareFolder();
    tidy(root, now);
    const slot = new Directory(root, `${now}-${++seq}`);
    slot.create({ intermediates: true });
    const clean = safeName(name, 'file');
    const out = new File(slot, clean);
    await new File(withScheme(from)).copy(out);
    const bytes = out.size ?? 0;
    const type = mimeFor(clean, mime);
    return {
      kind: isImageMime(type) ? 'photo' : 'file',
      name: clean,
      path: noScheme(out.uri),
      mime: type,
      bytes,
      source,
    };
  } catch {
    return null;
  }
}

/** What each word may mean, passed by the chat: nothing here looks for other files. */
export type AttachContext = {
  /** The photo sent with this request (its path), if any. */
  photo?: string | null;
  /** A file attached in the chat that was kept (its path and the name shown), if any. */
  file?: { path: string; name: string; mime?: string } | null;
  /** The photos and files earlier steps of a compound request found (agent-run.ts). */
  gathered?: { path: string; name: string; mime?: string }[];
  now?: number;
};

export type Attach = { items: ShareItem[] } | { refusal: string };

const baseName = (p: string) => decodeURIComponent(p.split('/').pop() || 'photo.jpg');

/**
 * The files the model's word stands for. Only: the photo or file sent with this request
 * ("this"), the one find_on_phone just found ("found"), the last photo taken in Sidekick
 * ("last"), or what the person picks in the phone's own picker ("pick").
 */
export async function resolveAttach(
  choice: AttachChoice | typeof GATHERED,
  ctx: AttachContext,
): Promise<Attach> {
  if (!canShareFiles())
    return { refusal: "This phone can't hand photos or files to another app from Sidekick." };
  const now = ctx.now ?? Date.now();
  const none = { refusal: noAttachText(choice === GATHERED ? 'found' : choice) };
  let items: (ShareItem | null)[] = [];
  switch (choice) {
    case 'this': {
      if (ctx.photo)
        items = [await copyForShare(ctx.photo, baseName(ctx.photo), 'sent', null, now)];
      else if (ctx.file)
        items = [await copyForShare(ctx.file.path, ctx.file.name, 'attached', ctx.file.mime, now)];
      else return none;
      break;
    }
    case 'found': {
      const item = foundItem(now);
      if (!item) return none;
      let from = item.ref;
      if (item.library) {
        const ML = await import('expo-media-library');
        from = await new ML.Asset(item.ref).getUri();
      }
      items = [await copyForShare(from, item.name || 'file', 'found', null, now)];
      break;
    }
    case GATHERED: {
      if (!ctx.gathered?.length) return none;
      if (ctx.gathered.length > SHARE_MAX_ITEMS)
        return { refusal: `I can send up to ${SHARE_MAX_ITEMS} files at once.` };
      items = await Promise.all(
        ctx.gathered.map((g) =>
          copyForShare(g.path, g.name || baseName(g.path), 'found', g.mime, now),
        ),
      );
      break;
    }
    case 'last': {
      // Loaded only here: the memory store needs the phone's native modules.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { latestPhoto } = require('@/memory/store') as typeof import('@/memory/store');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { keptFile } = require('@/memory/media-files') as typeof import('@/memory/media-files');
      const shot = await latestPhoto().catch(() => null);
      const path = shot ? keptFile(shot.photoPath) : null;
      if (!path) return none;
      items = [await copyForShare(path, baseName(path), 'last', 'image/jpeg', now)];
      break;
    }
    case 'pick': {
      const r = await fs().File.pickFileAsync({
        multipleFiles: true,
        mimeTypes: ['image/*', '*/*'],
      });
      if (r.canceled || !r.result?.length) return none;
      if (r.result.length > SHARE_MAX_ITEMS)
        return { refusal: `I can send up to ${SHARE_MAX_ITEMS} files at once.` };
      items = await Promise.all(
        r.result.map((f) => copyForShare(f.uri, f.name || baseName(f.uri), 'picked', f.type, now)),
      );
      break;
    }
  }
  const got = items.filter((i): i is ShareItem => !!i);
  if (!got.length || got.length !== items.length)
    return { refusal: "I couldn't read that to send it." };
  const why = attachRefusal(got);
  if (why) return { refusal: why };
  // Only what the person's words stood for gets here (approvals.ts: the files a request named).
  for (const i of got) nameAttachment(i.path);
  return { items: got };
}

export type HandOver = {
  /** The draft's result: opened for the person to finish, sent, or closed without sending. */
  status: 'sent' | 'cancelled' | 'failed';
  note: string;
};

const opened = (note: string): HandOver => ({ status: 'sent', note });
const failed = (note: string): HandOver => ({ status: 'failed', note });

function iosResult(r: string, done: string): HandOver {
  if (r === 'sent') return opened(done);
  if (r === 'cancelled')
    return { status: 'cancelled', note: 'You closed it before sending: nothing was sent.' };
  if (r === 'unavailable') return failed('That screen is not available on this phone.');
  return failed("It couldn't be opened.");
}

/** The route the message takes (share-logic.ts), for the card and for the hand-over. */
export function routeForMessage(f: MessageFields): ShareRoute | null {
  if (!f.attachments?.length) return null;
  return messageRoute(f, shareEnv());
}

export function routeForEmail(f: EmailFields): ShareRoute | null {
  if (!f.attachments?.length) return null;
  return emailRoute(f.attachments, shareEnv());
}

const APPS: Record<string, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  signal: 'Signal',
  sms: 'Messages',
  auto: 'the share sheet',
};

/** Runs an approved message with files: opens the screen where the person picks and sends. */
export async function shareMessage(f: MessageFields): Promise<HandOver> {
  const items = f.attachments ?? [];
  const why = attachRefusal(items);
  if (why) return failed(why);
  const paths = items.map((i) => i.path);
  const route = messageRoute(f, shareEnv());
  if (onIphone()) {
    const n = ios();
    if (route === 'prefilled' && n?.shareText)
      return iosResult(await n.shareText(f.to, f.text, paths), `Sent to ${f.name}`);
    if (!n?.shareSheet) return failed("This phone can't share files from Sidekick.");
    return iosResult(await n.shareSheet(paths, f.text), 'Shared');
  }
  const n = integrationsNative();
  if (!n?.shareFiles) return failed("This phone can't share files from Sidekick.");
  const app = route === 'sheet' ? '' : f.app;
  const ok = n.shareFiles(
    paths,
    items.map((i) => i.mime),
    app,
    f.text,
    f.to,
  );
  if (!ok) return failed(app ? `${APPS[app]} isn't installed` : 'No app can take that.');
  return opened(
    route === 'sheet'
      ? 'Opened the share sheet: choose the app and the person, then tap Send'
      : `Opened ${APPS[app] ?? 'the app'}: choose who gets it there, then tap Send`,
  );
}

/** An approved email with files that Sidekick does not send itself: the mail app, filled in. */
export async function shareEmail(f: EmailFields): Promise<HandOver> {
  const items = f.attachments ?? [];
  const why = attachRefusal(items);
  if (why) return failed(why);
  if (!f.to) return failed(`No email address for ${f.name}`);
  const paths = items.map((i) => i.path);
  if (onIphone()) {
    const n = ios();
    const mail = shareEnv().canMail !== false && n?.shareMail;
    if (mail) return iosResult(await n.shareMail!(f.to, f.subject, f.body, paths), 'Email sent');
    if (!n?.shareSheet) return failed("This phone can't share files from Sidekick.");
    return iosResult(await n.shareSheet(paths, `${f.subject}\n\n${f.body}`.trim()), 'Shared');
  }
  const n = integrationsNative();
  if (!n?.emailFiles) return failed("This phone can't share files from Sidekick.");
  return n.emailFiles(
    f.to,
    f.subject,
    f.body,
    paths,
    items.map((i) => i.mime),
  )
    ? opened('Opened your email app with the email and files ready: tap Send there')
    : failed('No email app is set up on this phone');
}

/**
 * A text with no files on the iPhone, which sends nothing by itself: Messages opens with the
 * number and text filled in (the person taps Send); WhatsApp and Telegram open with the text
 * (WhatsApp with the number); anything else goes through the share sheet.
 */
export async function textOnIphone(f: MessageFields): Promise<HandOver> {
  const n = ios();
  const digits = (f.to ?? '').replace(/\D/g, '');
  const open = (url: string) =>
    Linking.openURL(url).then(
      () => true,
      () => false,
    );
  if (f.app === 'whatsapp') {
    const url = `whatsapp://send?${digits ? `phone=${digits}&` : ''}text=${encodeURIComponent(f.text)}`;
    return (await open(url))
      ? opened('Opened WhatsApp: tap Send there')
      : failed("WhatsApp isn't installed");
  }
  if (f.app === 'telegram') {
    return (await open(`tg://msg?text=${encodeURIComponent(f.text)}`))
      ? opened('Opened Telegram: choose the chat and tap Send there')
      : failed("Telegram isn't installed");
  }
  if ((f.app === 'sms' || f.app === 'auto') && f.to && n?.shareText && shareEnv().canText !== false)
    return iosResult(await n.shareText(f.to, f.text, []), `Sent to ${f.name}`);
  if (!n?.shareSheet) return failed("This phone can't open that from Sidekick.");
  return iosResult(await n.shareSheet([], f.text), 'Shared');
}

/** A draft that carries photos or files (share-logic.ts). */
export function hasFiles(d: Draft): boolean {
  return (d.kind === 'message' || d.kind === 'email') && !!d.fields.attachments?.length;
}

/** What goes and how it reaches the person, in words: the same text the card shows. */
export function fileCardNote(d: Draft): { what: string; note: string } | null {
  if (d.kind === 'message' && d.fields.attachments?.length) {
    const route = routeForMessage(d.fields);
    return route
      ? {
          what: countLabel(d.fields.attachments),
          note: routeNote('message', route, d.fields, d.fields.attachments),
        }
      : null;
  }
  if (d.kind === 'email' && d.fields.attachments?.length) {
    const route = routeForEmail(d.fields);
    return route
      ? {
          what: countLabel(d.fields.attachments),
          note: routeNote('email', route, d.fields, d.fields.attachments),
        }
      : null;
  }
  return null;
}
