/**
 * "Draw me a fox reading a book": the model routes the request here (make_picture, tools-logic.ts)
 * with its own description, and ImageGen.kt draws it on the phone (SDXS-512, ~40 s on a Pixel 5).
 * Optional download, agreed to in Settings → Assistant → Make pictures (picture-terms.md). One
 * picture at a time; the chat's Stop button stops it. Pictures are kept in the app's own files
 * and the chat history (store.rememberPicture); Save copies one to the phone's gallery.
 */
import { friendlyMessage } from './friendly-error';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { downloadFile, isDownloaded, modelPath, wifiOnlyDownloads } from './downloads';
import { answerStopped, askLlm, unloadLlm } from './llm';
import { PICTURE_FILES } from './models';
import {
  PICTURE_BLOCKED,
  PICTURE_FAILED,
  PICTURE_GET,
  PICTURE_NOT_HERE,
  PICTURE_STOPPED,
  pictureStillDownloading,
  PICTURE_CHECK_SYSTEM,
  pictureCheckAllows,
  pictureCheckPrompt,
  pictureOffer,
  picturePrompt,
  pictureReply,
  pictureStatus,
  pictureUnavailable,
} from './picture-logic';
import { errorLabel, logWord } from './log';
import { pendingRequests } from './pending-request';

/** The id a request waits under while the picture model is missing (pending-request.ts). */
export const PICTURE_PENDING = 'picture-model';

export type PictureResult = {
  text: string;
  /** The new picture's file, when one was made. */
  path: string | null;
  /** What was drawn (for the Report draft). */
  prompt: string;
  ms: number;
  /** Offer the settings screen where the download is (not downloaded yet). */
  needsDownload?: boolean;
};

function cpuOk(): boolean {
  try {
    return SidekickNative.pictureSupported?.() ?? false;
  } catch {
    return false;
  }
}

/** Shown in Settings: whether this phone gets "Make pictures", and any note. */
export function pictureAvailability() {
  let ramMb = 0;
  try {
    ramMb = SidekickNative.getDeviceInfo().totalRamMb;
  } catch {
    // Unknown: offered.
  }
  return pictureOffer({ platform: Platform.OS, ramMb, cpuOk: cpuOk() });
}

export const pictureFilesReady = () =>
  isDownloaded(PICTURE_FILES.model) && isDownloaded(PICTURE_FILES.decoder);

export type PictureDownload = { text: string; fraction: number; error?: string; busy: boolean };
let dl: PictureDownload = { text: '', fraction: 0, busy: false };
const dlListeners = new Set<(d: PictureDownload) => void>();
const setDl = (d: PictureDownload) => {
  dl = d;
  dlListeners.forEach((l) => l(d));
};

/** The download's state, for the settings screen (it carries on if the screen is left). */
export function pictureDownload(): PictureDownload {
  return dl;
}
export function onPictureDownload(l: (d: PictureDownload) => void): () => void {
  dlListeners.add(l);
  return () => dlListeners.delete(l);
}

/** Downloads the picture model (the user agreed to picture-terms.md first). */
export async function downloadPictureModel(): Promise<void> {
  if (dl.busy) return;
  setDl({ text: 'Starting…', fraction: 0, busy: true });
  try {
    await downloadFile(PICTURE_FILES.decoder, () => {}, wifiOnlyDownloads());
    await downloadFile(
      PICTURE_FILES.model,
      (text, fraction, waiting) =>
        setDl({ text: waiting ? `${text} · waiting for Wi-Fi` : text, fraction, busy: true }),
      wifiOnlyDownloads(),
    );
    setDl({ text: '', fraction: 1, busy: false });
    // A request that was waiting for the model is asked again, now that it can be drawn.
    pendingRequests.settingOn(PICTURE_PENDING);
  } catch (e) {
    setDl({
      text: '',
      fraction: 0,
      busy: false,
      error: friendlyMessage(e),
    });
  }
}

/** Deletes the picture model (pictures already made stay). */
export async function deletePictureModel(): Promise<void> {
  await SidekickNative.pictureUnload?.().catch(() => false);
  for (const f of Object.values(PICTURE_FILES)) SidekickNative.deleteFile(modelPath(f));
}

let running = false;
let stopped = false;

/** The Stop button. */
export function stopPicture() {
  if (!running) return;
  stopped = true;
  try {
    SidekickNative.pictureStop?.();
  } catch {
    // Not running any more.
  }
}

/**
 * The model's own judgement of the one thing Google Play requires blocking (picture-logic.ts):
 * a scratch-chat yes/no on the request and the description. Unreadable or failed: refused.
 */
export async function pictureAllowed(question: string, prompt: string): Promise<boolean> {
  const reply = await askLlm(pictureCheckPrompt(question, prompt), null, () => {}, {
    system: PICTURE_CHECK_SYSTEM,
    maxTokens: 3,
    scratch: true,
  })
    .then((r) => r.text)
    .catch(() => '');
  const ok = pictureCheckAllows(reply);
  console.log(`[picture] check ${ok ? 'ok' : 'refused'} (${logWord(reply)})`);
  return ok;
}

/** Draws what the model described ([described]) for [question]. */
export async function makePicture(
  question: string,
  described: string,
  onStatus: (line: string) => void,
): Promise<PictureResult> {
  const t0 = Date.now();
  const prompt = picturePrompt(described, question);
  const res = (text: string, extra: Partial<PictureResult> = {}): PictureResult => ({
    text,
    path: null,
    prompt,
    ms: Date.now() - t0,
    ...extra,
  });
  if (!SidekickNative.pictureMake) return res(PICTURE_NOT_HERE);
  const cant = pictureUnavailable(pictureAvailability());
  if (cant) return res(cant);
  if (!pictureFilesReady()) {
    // Never dropped: asked again by itself once the model is downloaded (downloadPictureModel).
    pendingRequests.remember(question, PICTURE_PENDING);
    const d = pictureDownload();
    return res(d.busy ? pictureStillDownloading(d.fraction) : PICTURE_GET, {
      needsDownload: true,
    });
  }
  if (running) return res('Already making a picture; one at a time.');
  running = true;
  stopped = false;
  onStatus('Checking the request…');
  const allowed = await pictureAllowed(question, prompt);
  // Stop during the check leaves the check with no reply, which reads as refused: it is a stop,
  // not a blocked picture (phone check, 28 Nov: "sexual images aren't allowed" for a lighthouse).
  if (stopped || answerStopped()) {
    running = false;
    return res(PICTURE_STOPPED);
  }
  if (!allowed) {
    running = false;
    return res(PICTURE_BLOCKED);
  }
  onStatus('Getting ready to draw…');
  const sub = SidekickNative.addListener('onPicture', (e) =>
    onStatus(pictureStatus(e.stage, e.done, e.total)),
  );
  try {
    // The picture model needs ~1.1 GB while drawing. The memory-search model always makes room;
    // the chat model too on phones under 8 GB (it loads again for the next question).
    await SidekickNative.embedUnload().catch(() => {});
    if (SidekickNative.getDeviceInfo().totalRamMb < 7000) await unloadLlm().catch(() => {});
    const r = await SidekickNative.pictureMake(
      modelPath(PICTURE_FILES.model),
      modelPath(PICTURE_FILES.decoder),
      prompt,
      Math.floor(Math.random() * 2 ** 31),
    );
    console.log(`[picture] ${r.width}x${r.height} in ${r.ms} ms`);
    return res(pictureReply(prompt, r.ms), { path: r.path });
  } catch (e) {
    console.log(`[picture] failed: ${errorLabel(e)}`);
    return res(stopped || /cancel/i.test(String(e)) ? PICTURE_STOPPED : PICTURE_FAILED);
  } finally {
    sub.remove();
    running = false;
  }
}
