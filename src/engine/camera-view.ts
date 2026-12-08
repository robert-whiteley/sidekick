import { viewLine } from '@/memory/photo-text';
import { latestFramePaths } from '@/memory/frames';
import { askFramePath } from './live-context';
import { liveCameraOn } from './live-camera';
import { readViewText } from './photo-ocr';

/**
 * The longest the sorter waits for the text of the camera's view: it is a help to sort by, never
 * a reason to hold the request up. The read goes on after that and is the one the answer reuses
 * (photo-ocr.ts keeps the last few by file).
 */
export const VIEW_WAIT_MS = 2_500;

/**
 * What the live camera shows as a line for the sorter (viewLine): the text read from the frame
 * of the moment the question was sent (the one the answer will look at), or '' when the live
 * camera is off, nothing is readable or the read is slow.
 */
export async function cameraViewLine(): Promise<string> {
  try {
    if (!liveCameraOn()) return '';
    const path = (await askFramePath().catch(() => null)) ?? latestFramePaths(1).at(-1);
    if (!path) return '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), VIEW_WAIT_MS);
    });
    try {
      return viewLine(await Promise.race([readViewText(path), late]));
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return '';
  }
}
