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

/**
 * The text in a photo as one line (null if none, or OCR isn't available). Sub-second on a
 * laptop CPU; runs on every saved photo and before every photo question.
 */
export async function readPhotoText(photoPath: string): Promise<string | null> {
  if (!ocrReady()) return null;
  const r = await SidekickNative.ocrPhoto(
    modelPath(OCR_FILES.det),
    modelPath(OCR_FILES.rec),
    modelPath(OCR_FILES.dict),
    photoPath,
  );
  console.log(`[ocr] ${r.lines.length} lines, ${Math.round(r.ms)} ms`);
  return formatOcr(r.lines);
}

/**
 * Reads under way or done for the camera's view (camera-view.ts), by frame file: the sorter asks
 * for the frame's text first, and the answer to the same question, with the same frame, takes
 * that read instead of making it again (the first word of a look took 21.7 s on a Pixel 5).
 * Each is used once; a few at most.
 */
const viewReads = new Map<string, Promise<string | null>>();

/** [readPhotoText] of a live frame, kept for the answer that follows (photoTextOrNull). */
export function readViewText(photoPath: string): Promise<string | null> {
  const old = viewReads.get(photoPath);
  if (old) return old;
  const read = readPhotoText(photoPath).catch(() => null);
  viewReads.set(photoPath, read);
  while (viewReads.size > 3) viewReads.delete(viewReads.keys().next().value as string);
  return read;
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
      return await Promise.race([kept ?? readPhotoText(photoPath), late]);
    } finally {
      clearTimeout(timer);
    }
  } catch (e) {
    console.log(`[ocr] failed: ${errorLabel(e)}`);
    return null;
  }
}
