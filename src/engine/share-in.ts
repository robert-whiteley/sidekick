/**
 * Share into Sidekick from any app (Android ACTION_SEND, plugins/with-share-target.js →
 * PhoneExtras.noteIntent): text, links, pictures, PDFs, text documents and recordings; and text
 * selected in another app (PROCESS_TEXT, ProcessTextActivity.kt). A picture is shown as "Asking
 * about the shared picture"; a link, file or selection becomes the chat's attachment
 * (shared-doc.ts); other text goes in the composer.
 */
import { AppState, Platform } from 'react-native';

import { integrationsNative } from '@/integrations/native';
import type { CaptureInput } from '@/memory/capture-logic';
import { isJustLink } from './shared-doc-logic';
import { askingPermission } from './permission-guard';

export type SharedItem = {
  text?: string;
  subject?: string;
  imagePath?: string;
  /** A shared file copied into the app cache, with its type and name. */
  filePath?: string;
  mime?: string;
  fileName?: string;
  /** A file that couldn't be copied in (too big or unreadable): its name. */
  fileError?: string;
  /** Text selected in another app, and whether that app can't take new text back. */
  selection?: string;
  readonly?: boolean;
  /** A page read in the in-app browser (browser-handoff.ts), with the question to ask about it. */
  page?: { url: string; title: string; text: string };
  question?: string;
  at: number;
};

export function parseShared(raw: string | null | undefined): SharedItem | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as SharedItem;
    if (
      !o ||
      (typeof o.text !== 'string' &&
        typeof o.imagePath !== 'string' &&
        typeof o.filePath !== 'string' &&
        typeof o.fileError !== 'string' &&
        typeof o.selection !== 'string')
    )
      return null;
    return o;
  } catch {
    return null;
  }
}

/** What a share is: decides where it goes in the chat. */
export function sharedKind(
  item: SharedItem,
): 'selection' | 'file' | 'file-error' | 'image' | 'link' | 'text' | null {
  if (typeof item.selection === 'string' && item.selection.trim()) return 'selection';
  if (item.page) return 'link';
  if (item.filePath) return 'file';
  if (item.fileError) return 'file-error';
  if (item.imagePath) return 'image';
  const text = (item.text ?? '').trim();
  if (text && isJustLink(text, item.subject ?? '')) return 'link';
  return text || item.subject ? 'text' : null;
}

/** The composer text for a share: the subject (a page title) and the text or link. */
export function sharedComposerText(item: SharedItem): string {
  const text = (item.text ?? '').trim();
  const subject = (item.subject ?? '').trim();
  if (subject && text && !text.includes(subject)) return `${subject}\n${text}`;
  return text || subject;
}

type IosShare = { shareTake?(): string | null };
type CoreModule = typeof import('expo-modules-core');
let ios: IosShare | null | undefined;
/** iPhone: the Share sheet's "Sidekick" leaves its share in a shared folder (ios/ShareInbox.swift). */
function iosShare(): IosShare | null {
  if (ios === undefined) {
    // Loaded on use: the logic tests and Android never need it.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = Platform.OS === 'ios' ? (require('expo-modules-core') as CoreModule) : null;
    ios = core?.requireOptionalNativeModule<IosShare>('SidekickNative') ?? null;
  }
  return ios ?? null;
}
/** Tests only. */
export function setIosShare(m: IosShare | null | undefined) {
  ios = m;
}

function take(): SharedItem | null {
  try {
    return parseShared(
      Platform.OS === 'ios' ? iosShare()?.shareTake?.() : integrationsNative()?.takeShared?.(),
    );
  } catch {
    return null;
  }
}

/**
 * Calls [onItem] for the share that opened the app and for each later one. Android is told when
 * a share arrives; iPhone can't be (the extension and the app only share a folder), so it looks
 * each time the app comes to the front.
 */
export function watchShares(onItem: (item: SharedItem) => void): () => void {
  const n = Platform.OS === 'ios' ? null : integrationsNative();
  if (Platform.OS === 'ios' ? !iosShare()?.shareTake : !n?.takeShared) return () => {};
  const check = () => {
    const item = take();
    if (item) onItem(item);
  };
  check();
  const sub = n?.addListener?.('onShared', check);
  const app = AppState.addEventListener('change', (s) => {
    if (s === 'active' && !askingPermission()) check();
  });
  return () => {
    sub?.remove();
    app.remove();
  };
}

/**
 * What "Remember this" would keep of a share (the chat offers it under the composer; the user
 * taps it): the picture, the selected text, or the shared words and link. Null for a file, a
 * recording, a failed copy or an empty share: those are asked about, not kept.
 */
export function keepableShare(item: SharedItem): CaptureInput | null {
  if (item.page) return null;
  switch (sharedKind(item)) {
    case 'image':
      return item.imagePath
        ? { source: 'share', imagePath: item.imagePath, text: sharedComposerText(item) }
        : null;
    case 'selection':
      return { source: 'share', text: item.selection };
    case 'link':
    case 'text':
      return { source: 'share', text: sharedComposerText(item) };
    default:
      return null;
  }
}
