/**
 * What waits in the composer before Send, like ChatGPT / Claude / Gemini: a photo taken with the
 * shutter or picked with the paperclip (or shared in), or a file. Nothing is looked at or asked
 * until Send; then the photo or file goes with the typed words (or none) as one message, and the
 * message bubble shows it. Photos add up (several photos, one question, MAX_PHOTOS at most); a
 * file replaces what was waiting. Pure logic; tested in __tests__/composer-attachments-test.ts.
 */
import type { Attachment } from '@/engine/shared-doc-logic';

/**
 * The photo waiting in the composer. `from`: the camera on the Ask screen, or a picked picture.
 * `more`: the photos added after it; they all go with the one message (several photos, one
 * question), in the order they were added.
 */
export type ComposerPhoto = {
  path: string;
  at: number;
  from: 'camera' | 'picked';
  more?: { path: string; from: 'camera' | 'picked' }[];
};

/** At most this many photos go with one message: each takes the model seconds to look at. */
export const MAX_PHOTOS = 6;

/** Every photo waiting, in order. */
export const photoPaths = (p: ComposerPhoto | null): string[] =>
  p ? [p.path, ...(p.more ?? []).map((x) => x.path)] : [];

/**
 * [p] added to what waits: the first photo, or one more after it. Full: it takes the last
 * one's place (whose file, when it came from the shutter, is `dropped`).
 */
export function addPhoto(
  waiting: ComposerPhoto | null,
  p: ComposerPhoto,
): { photo: ComposerPhoto; dropped: string | null } {
  if (!waiting) return { photo: p, dropped: null };
  if (photoPaths(waiting).includes(p.path)) return { photo: waiting, dropped: null };
  const more = [...(waiting.more ?? [])];
  let dropped: string | null = null;
  if (more.length + 1 >= MAX_PHOTOS) {
    const last = more.pop();
    if (last?.from === 'camera') dropped = last.path;
  }
  return { photo: { ...waiting, more: [...more, { path: p.path, from: p.from }] }, dropped };
}

/** The photo at [index] taken out; `dropped`: its file, when it came from the shutter. */
export function removePhoto(
  waiting: ComposerPhoto,
  index: number,
): { photo: ComposerPhoto | null; dropped: string | null } {
  const all = [{ path: waiting.path, from: waiting.from }, ...(waiting.more ?? [])];
  const gone = all[index];
  if (!gone) return { photo: waiting, dropped: null };
  const rest = all.filter((_, i) => i !== index);
  const dropped = gone.from === 'camera' ? gone.path : null;
  if (!rest.length) return { photo: null, dropped };
  const [first, ...more] = rest;
  return {
    photo: { path: first.path, from: first.from, at: waiting.at, ...(more.length ? { more } : {}) },
    dropped,
  };
}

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
  const [m, ...rest] = (media ?? []).filter((x) => x.kind === 'photo' && x.path && exists(x.path));
  if (!m?.path) return null;
  const more = rest.map((x) => ({ path: x.path!, from: 'picked' as const }));
  return { path: m.path, at: m.momentAt, from: 'picked', ...(more.length ? { more } : {}) };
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

/** A photo chip's key, and which photo a key is (null: not a photo's). */
const photoChipKey = (at: number, index: number) => (index ? `p${at}-${index}` : `p${at}`);
export function photoChipIndex(key: string): number | null {
  const m = /^p\d+(?:-(\d+))?$/.exec(key);
  return m ? Number(m[1] ?? 0) : null;
}

/** The chips above the composer: the waiting photos, or the waiting file. */
export function composerChips(
  photo: ComposerPhoto | null,
  file: Attachment | null,
): ComposerChip[] {
  if (photo) {
    const all = [{ path: photo.path, from: photo.from }, ...(photo.more ?? [])];
    return all.map((x, i) => ({
      key: photoChipKey(photo.at, i),
      kind: 'photo' as const,
      label: (x.from === 'camera' ? 'Photo' : 'Picture') + (all.length > 1 ? ` ${i + 1}` : ''),
      path: x.path,
    }));
  }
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
