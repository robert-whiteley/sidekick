/**
 * The camera preview open on the Ask screen, as a picture for "what does it see now" (the look
 * tool) when the live camera is off: with only the preview open, the question was answered with
 * no picture at all (phone check, 30 Nov). The screen registers how to take one while its
 * preview is ready; nothing is kept here.
 */

type Grab = () => Promise<string | null>;

let grab: Grab | null = null;

/** The screen's preview is ready ([fn] takes a picture, a file path) or closed (null). */
export function setPreviewGrab(fn: Grab | null) {
  grab = fn;
}

/** Whether the preview is open and ready (the sorter is told the live camera is on: CAMERA_STATE). */
export const previewOpen = () => grab !== null;

/** A picture from the open preview now, or null when none is open or it couldn't take one. */
export async function previewFrame(): Promise<string | null> {
  if (!grab) return null;
  try {
    return await grab();
  } catch {
    return null;
  }
}
