import { Platform } from 'react-native';
import SidekickNative from '../../modules/sidekick-native';
import { formatOcr } from '@/memory/photo-text';
import { isDownloaded, modelPath } from './downloads';
import { OCR_FILES } from './models';
import { errorLabel } from './log';

/**
 * Photo text: PP-OCRv6 small on Android (needs its three files), Apple's on-device Vision on
 * iPhone (built in, nothing to download; the native side ignores the model paths).
 */
export function ocrReady(): boolean {
  if (Platform.OS === 'ios') return true;
  return Platform.OS === 'android' && Object.values(OCR_FILES).every(isDownloaded);
}

/** Shortest long edge (px) of a frame worth reading: under it the file is not a real picture. */
export const MIN_FRAME_EDGE = 64;

export type FrameVerdict = { ok: boolean; width: number; height: number; why?: string };

/**
 * Whether a frame file is a real picture to read, from its size as the phone reports it
 * (`imageSize`: null when the file is missing, empty or not an image). Any frame source (the
 * phone camera, a USB camera, the replay feed, a kept frame) goes through the same check, so
 * OCR is never run on nothing without the log saying so.
 */
export function judgeFrame(
  size: { width: number; height: number } | null | undefined,
): FrameVerdict {
  if (!size) return { ok: false, width: 0, height: 0, why: 'file missing, empty or not an image' };
  const { width, height } = size;
  if (!(width > 0) || !(height > 0)) return { ok: false, width, height, why: 'no pixels' };
  if (Math.max(width, height) < MIN_FRAME_EDGE)
    return { ok: false, width, height, why: `too small (${width}x${height})` };
  return { ok: true, width, height };
}

/** What a read of one picture came to: `failed` means it did not run (or threw), not "no text". */
export type ReadOutcome = { text: string | null; failed: boolean };

function frameSize(photoPath: string): { width: number; height: number } | null | undefined {
  try {
    const f = (SidekickNative as unknown as { imageSize?: (p: string) => unknown }).imageSize;
    if (typeof f !== 'function') return undefined;
    return f.call(SidekickNative, photoPath) as { width: number; height: number } | null;
  } catch {
    return null;
  }
}

/**
 * [readPhotoText] with what happened: a frame that is not a picture, OCR that is not ready or a
 * read that threw is `failed` (said in the log with the reason), never mistaken for a picture
 * with no text. One log line says the frame size and how many characters were read.
 */
export async function readPhotoOutcome(photoPath: string): Promise<ReadOutcome> {
  if (!ocrReady()) {
    console.log('[ocr] not ready: the text model files are not on the phone');
    return { text: null, failed: true };
  }
  const size = frameSize(photoPath);
  // Unknown size (no such native function): read it anyway; the reader decides.
  const verdict = size === undefined ? null : judgeFrame(size);
  if (verdict && !verdict.ok) {
    console.log(`[ocr] frame not read: ${verdict.why}`);
    return { text: null, failed: true };
  }
  try {
    const r = await SidekickNative.ocrPhoto(
      modelPath(OCR_FILES.det),
      modelPath(OCR_FILES.rec),
      modelPath(OCR_FILES.dict),
      photoPath,
    );
    const text = formatOcr(r.lines);
    console.log(
      `[ocr] frame ${verdict ? `${verdict.width}x${verdict.height}` : 'size unknown'}, ${r.lines.length} lines, ${text?.length ?? 0} chars, ${Math.round(r.ms)} ms`,
    );
    return { text, failed: false };
  } catch (e) {
    console.log(`[ocr] failed: ${errorLabel(e)}`);
    return { text: null, failed: true };
  }
}

/**
 * The text in a photo as one line (null if none, or OCR isn't available). Sub-second on a
 * laptop CPU; runs on every saved photo and before every photo question.
 */
export async function readPhotoText(photoPath: string): Promise<string | null> {
  return (await readPhotoOutcome(photoPath)).text;
}

/**
 * Reads under way or done for the camera's view (camera-view.ts), by frame file: the sorter asks
 * for the frame's text first, and the answer to the same question, with the same frame, takes
 * that read instead of making it again (the first word of a look took 21.7 s on a Pixel 5).
 * Each is used once; a few at most. A read that did not run is not taken: the answer reads again
 * (the answer took a failed sorter read as "no text", 4 ms, and said there was no sign).
 */
const viewReads = new Map<string, Promise<ReadOutcome>>();

/** [readPhotoOutcome] of a live frame, kept for the answer that follows (photoTextOrNull). */
export function readViewText(photoPath: string): Promise<string | null> {
  let read = viewReads.get(photoPath);
  if (!read) {
    read = readPhotoOutcome(photoPath).catch(() => ({ text: null, failed: true }));
    viewReads.set(photoPath, read);
    while (viewReads.size > 3) viewReads.delete(viewReads.keys().next().value as string);
  }
  return read.then((o) => o.text);
}

/** The longest a question waits for the text: OCR is a help, never a reason to hang (vc23: 10+ min). */
export const OCR_WAIT_MS = 15_000;

/** Same, but never throws and never waits long: a photo question still works without OCR. */
export async function photoTextOrNull(photoPath: string | null): Promise<string | null> {
  if (!photoPath) return null;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        console.log(`[ocr] gave up after ${OCR_WAIT_MS / 1000} s`);
        resolve(null);
      }, OCR_WAIT_MS);
    });
    try {
      const kept = viewReads.get(photoPath);
      viewReads.delete(photoPath);
      const read = (async () => {
        const first = kept ? await kept : null;
        if (first && !first.failed) return first.text;
        if (first) console.log('[ocr] the sorter read did not run; reading the frame again');
        return (await readPhotoOutcome(photoPath)).text;
      })();
      return await Promise.race([read, late]);
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    console.log(`[ocr] failed: ${errorLabel(e)}`);
    return null;
  }
}
