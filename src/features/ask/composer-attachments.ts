/**
 * What waits in the composer before Send, like ChatGPT / Claude / Gemini: a photo taken with the
 * shutter or picked with the paperclip (or shared in), or a file. Nothing is looked at or asked
 * until Send; then the photo or file goes with the typed words (or none) as one message, and the
 * message bubble shows it. The engine answers about one photo or one file per message, so a new
 * one replaces what was waiting. Pure logic; tested in __tests__/composer-attachments-test.ts.
 */
import type { Attachment } from '@/engine/shared-doc-logic';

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
  kind: 'photo' | 'file';
  /** Accessible name and, for a file, the chip's words. */
  label: string;
  /** A photo's thumbnail. */
  path?: string;
  /** A recording or video still being turned into text: its progress. */
  detail?: string;
};

/** What a sent user message shows above its words for an attached file. */
export type SentFile = { kind: Attachment['kind']; name: string; label: string };

/** A file's short title: its kind and name. */
export function attachmentTitle(a: Attachment): string {
  switch (a.kind) {
    case 'pdf':
      return `PDF · ${a.name}`;
    case 'audio':
      return `Recording · ${a.name}`;
    case 'page':
      return `Web page · ${a.name}`;
    case 'selection':
      return `Selected text · ${(a.text ?? '').replace(/\s+/g, ' ').trim()}`;
    case 'video':
      return `Video · ${a.name}`;
    default:
      return `${a.typeLabel ?? 'Document'} · ${a.name}`;
  }
}

/** A recording or video still being read on the phone (its words aren't there yet). */
export const stillReading = (a: Attachment) =>
  !!a.recordingId && !a.text && !a.error && (a.progress ?? 0) < 1;

/** The chips above the composer: the waiting photo, or the waiting file. */
export function composerChips(
  photo: ComposerPhoto | null,
  file: Attachment | null,
): ComposerChip[] {
  if (photo)
    return [
      {
        key: `p${photo.at}`,
        kind: 'photo',
        label: photo.from === 'camera' ? 'Photo' : 'Picture',
        path: photo.path,
      },
    ];
  if (!file) return [];
  return [
    {
      key: `f${file.at}`,
      kind: 'file',
      label: attachmentTitle(file),
      detail: file.error
        ? file.error
        : stillReading(file)
          ? `Reading… ${Math.round((file.progress ?? 0) * 100)}%`
          : undefined,
    },
  ];
}

/**
 * The question asked when Send is pressed with an empty field: a photo from the camera is "what am
 * I looking at?", a picked picture "what's in this picture?", a file is summarised.
 */
export function questionForEmpty(
  photo: ComposerPhoto | null,
  file: Attachment | null,
  q: { camera: string; picked: string; file: string },
): string {
  if (photo) return photo.from === 'camera' ? q.camera : q.picked;
  return file ? q.file : '';
}

/** The file chip a sent message keeps in its bubble. */
export const sentFile = (a: Attachment): SentFile => ({
  kind: a.kind,
  name: a.name,
  label: attachmentTitle(a),
});
