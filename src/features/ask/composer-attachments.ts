/**
 * What waits in the composer before Send, like ChatGPT / Claude / Gemini: a photo taken with the
 * shutter or picked with the paperclip (or shared in), or a file. Nothing is looked at or asked
 * until Send; then the photo or file goes with the typed words (or none) as one message, and the
 * message bubble shows it. Several can wait: a new one joins what was waiting (up to
 * MAX_INPUTS), and they go together as one message, read as one (engine/many-inputs.ts).
 * Pure logic; tested in __tests__/composer-attachments-test.ts.
 */
import { t, tx } from '@/i18n';
import { type ChatInput, MAX_INPUTS, setName } from '@/engine/many-inputs-logic';
import type { Attachment } from '@/engine/shared-doc-logic';
import { durationLabel } from '@/engine/video-attach-logic';

/** A photo waiting in the composer. `from`: the camera on the Ask screen, or a picked picture. */
export type ComposerPhoto = { path: string; at: number; from: 'camera' | 'picked' };

/**
 * The photo a sent question went with (its bubble's photo), for Try again and the re-run after
 * Allow: asked again without it, "What's the total on this receipt?" was sorted with no photo to
 * the live camera, which was off, and the reply said so (phone, vc18). Null when it had none or
 * the file is gone.
 */
export function sentPhoto(
  media: { kind: string; path?: string; momentAt: number }[] | undefined,
  exists: (path: string) => boolean,
): ComposerPhoto | null {
  const m = media?.find((x) => x.kind === 'photo' && x.path);
  return m?.path && exists(m.path) ? { path: m.path, at: m.momentAt, from: 'picked' } : null;
}

/** One chip above the composer's field: a thumbnail (photo) or a file's name, with a remove ×. */
export type ComposerChip = {
  key: string;
  kind: 'photo' | 'file' | 'video';
  /** Accessible name and, for a file, the chip's words. */
  label: string;
  /** A photo's thumbnail (a video's still). */
  path?: string;
  /** A video's length, "2:05", under its still. */
  duration?: string;
  /** A recording or video still being turned into text: its progress. */
  detail?: string;
};

/** What a sent user message shows above its words for an attached file. */
export type SentFile = {
  kind: Attachment['kind'];
  name: string;
  label: string;
  /** A video: its still, its length in ms and the file that plays on tap. */
  thumbPath?: string;
  durationMs?: number;
  playPath?: string;
};

/** A file's short title: its kind and name. */
export function attachmentTitle(a: Attachment): string {
  switch (a.kind) {
    case 'pdf':
      return t('PDF · {name}', { name: a.name });
    case 'audio':
      return t('Recording · {name}', { name: a.name });
    case 'page':
      return t('Web page · {name}', { name: a.name });
    case 'selection':
      return t('Selected text · {text}', { text: (a.text ?? '').replace(/\s+/g, ' ').trim() });
    case 'video':
      return t('Video · {name}', { name: a.name });
    case 'set':
      return a.name.charAt(0).toUpperCase() + a.name.slice(1);
    default:
      return t('{type} · {name}', { type: t(a.typeLabel ?? tx('Document')), name: a.name });
  }
}

/** A recording or video still being read on the phone (its words aren't there yet). */
export const stillReading = (a: Attachment) =>
  !!a.recordingId && !a.text && !a.error && (a.progress ?? 0) < 1;

/**
 * One more thing waiting in the composer beside the newest photo or file: attached before it,
 * sent with it. `camera`: a shutter photo (deleted when removed unsent).
 */
export type Waiting = { key: string; input: ChatInput; camera?: boolean };

/** What waits now (a photo, or a file not sent yet) as one of several, when another is added. */
export function waitingNow(photo: ComposerPhoto | null, file: Attachment | null): Waiting | null {
  if (photo)
    return {
      key: `x${photo.at}`,
      input: { kind: 'photo', path: photo.path },
      camera: photo.from === 'camera',
    };
  return file ? { key: `x${file.at}`, input: { kind: 'file', attachment: file } } : null;
}

/** Whether one more can wait (a message carries MAX_INPUTS things at most). */
export const roomForMore = (more: Waiting[]) => more.length + 1 < MAX_INPUTS;

/** Everything a message goes with, oldest first: the earlier ones, then the newest. */
export function inputsToSend(
  more: Waiting[],
  photo: ComposerPhoto | null,
  file: Attachment | null,
): ChatInput[] | null {
  if (!more.length) return null;
  const last = waitingNow(photo, file);
  return [...more.map((w) => w.input), ...(last ? [last.input] : [])];
}

/** The chip a message sent with several things keeps in its bubble ("3 photos and 1 file"). */
export function sentSet(inputs: ChatInput[]): SentFile {
  const photos = inputs.filter((i) => i.kind === 'photo').length;
  const files = inputs.length - photos;
  const parts = [
    photos && (photos === 1 ? t('1 photo') : t('{n} photos', { n: photos })),
    files && (files === 1 ? t('1 file') : t('{n} files', { n: files })),
  ].filter(Boolean) as string[];
  const label =
    parts.length === 2 ? t('{a} and {b}', { a: parts[0], b: parts[1] }) : parts[0] || '';
  return {
    kind: 'set',
    name: setName(inputs),
    label: label.charAt(0).toUpperCase() + label.slice(1),
  };
}

/** The chips above the composer: everything waiting, the newest photo or file last. */
export function composerChips(
  photo: ComposerPhoto | null,
  file: Attachment | null,
  more: Waiting[] = [],
): ComposerChip[] {
  const earlier = more.map((w): ComposerChip =>
    w.input.kind === 'photo'
      ? { key: w.key, kind: 'photo', label: tx('Photo'), path: w.input.path }
      : fileChip(w.key, w.input.attachment),
  );
  return [...earlier, ...newestChips(photo, file)];
}

function newestChips(photo: ComposerPhoto | null, file: Attachment | null): ComposerChip[] {
  if (photo)
    return [
      {
        key: `p${photo.at}`,
        kind: 'photo',
        label: photo.from === 'camera' ? tx('Photo') : tx('Picture'),
        path: photo.path,
      },
    ];
  if (!file) return [];
  return [fileChip(`f${file.at}`, file)];
}

/** A file's chip; a video with a still is shown as that still with its length. */
function fileChip(key: string, file: Attachment): ComposerChip {
  const detail = file.error
    ? file.error
    : stillReading(file)
      ? t('Reading… {pct}%', { pct: Math.round((file.progress ?? 0) * 100) })
      : undefined;
  if (file.kind === 'video' && file.thumbPath && !file.error)
    return {
      key,
      kind: 'video',
      label: attachmentTitle(file),
      path: file.thumbPath,
      duration: file.durationMs ? durationLabel(file.durationMs) : undefined,
      detail,
    };
  return { key, kind: 'file', label: attachmentTitle(file), detail };
}

/** Asked when several things are sent with no words. */
export const SEVERAL_QUESTION = 'What is in these?';

/**
 * The question asked when Send is pressed with an empty field: a photo from the camera is "what am
 * I looking at?", a picked picture "what's in this picture?", a file is summarised.
 */
export function questionForEmpty(
  photo: ComposerPhoto | null,
  file: Attachment | null,
  q: { camera: string; picked: string; file: string },
  several = false,
): string {
  if (several) return SEVERAL_QUESTION;
  if (photo) return photo.from === 'camera' ? q.camera : q.picked;
  return file ? q.file : '';
}

/** The file chip a sent message keeps in its bubble. */
export const sentFile = (a: Attachment): SentFile => ({
  kind: a.kind,
  name: a.name,
  label: attachmentTitle(a),
  ...(a.kind === 'video' && a.thumbPath
    ? { thumbPath: a.thumbPath, durationMs: a.durationMs, playPath: a.playPath }
    : {}),
});
