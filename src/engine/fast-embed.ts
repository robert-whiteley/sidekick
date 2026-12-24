import { Platform } from 'react-native';
import { File } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import {
  arrivedWrong,
  downloadFile,
  isDownloaded,
  modelPath,
  wifiOnlyDownloads,
} from './downloads';
import { errorLabel } from './log';
import { FAST_EMBED_FILES } from './models';
import { ClipTokenizer } from '@/memory/clip-bpe';
import { quantiseInt8 } from '@/memory/frame-spikes-logic';

/**
 * The fast image-text embedder for live frames (TinyCLIP, int8 ONNX, Android). The camera makes a
 * vector for every kept frame as it is filmed (FastEmbedder.kt); questions are turned into the
 * same kind of vector here. Everything is optional: no files, no fast vectors, and the older
 * EmbeddingGemma path carries on alone.
 */

/** Size of a fast vector, and the stored form (int8 numbers, x127). Must match FastEmbedder.kt. */
export const FAST_DIMS = 512;
export const FAST_VEC_TYPE = 'int8' as const;

const android = Platform.OS === 'android';

/** The camera can make fast vectors: Android with the vision model downloaded. */
export function fastVisionReady(): boolean {
  return android && isDownloaded(FAST_EMBED_FILES.vision);
}

/** A question can be turned into a fast vector: the text model and the merge list are in too. */
export function fastTextReady(): boolean {
  return (
    fastVisionReady() &&
    isDownloaded(FAST_EMBED_FILES.text) &&
    isDownloaded(FAST_EMBED_FILES.merges)
  );
}

let fetching: Promise<void> | null = null;
const whenFetched = new Set<() => void>();

/**
 * Fetches the three small files in the background (Wi-Fi only unless allowed), one at a time.
 * [onFetched] runs once they are all in (not when nothing was missing or the fetch failed): a
 * camera already filming was started without them and must be told (7 Dec 2026 on the Pixel:
 * TinyCLIP arrived a minute after Live was switched on and was never used until a restart).
 */
export function fetchFastEmbedderInBackground(onFetched?: () => void): void {
  if (!android) return;
  const missing = Object.values(FAST_EMBED_FILES).filter((f) => !isDownloaded(f));
  if (!missing.length || missing.some(arrivedWrong)) return;
  if (onFetched) whenFetched.add(onFetched);
  if (fetching) return;
  fetching = (async () => {
    for (const f of missing) await downloadFile(f, () => {}, wifiOnlyDownloads());
    const done = [...whenFetched];
    whenFetched.clear();
    for (const cb of done) cb();
  })()
    .catch((e) => console.log(`[frame] fast model download failed: ${errorLabel(e)}`))
    .finally(() => {
      fetching = null;
    });
}

let tokenizer: ClipTokenizer | null = null;

/** expo-file-system takes a URI: the app's folders come as plain paths, which it does not read. */
export const fileUri = (path: string): string => (path.includes('://') ? path : `file://${path}`);

async function clipTokenizer(): Promise<ClipTokenizer> {
  tokenizer ??= new ClipTokenizer(
    await new File(fileUri(modelPath(FAST_EMBED_FILES.merges))).text(),
  );
  return tokenizer;
}

/**
 * A question's vector in the space of the frames' fast vectors, as the int8 numbers frames_vec2
 * stores; null when the models are not there or it fails.
 */
export async function embedTextFast(text: string): Promise<number[] | null> {
  if (!fastTextReady()) {
    console.log(
      `[frame] fast query vector: not ready (vision ${isDownloaded(FAST_EMBED_FILES.vision)}, text ${isDownloaded(FAST_EMBED_FILES.text)}, merges ${isDownloaded(FAST_EMBED_FILES.merges)})`,
    );
    return null;
  }
  try {
    const ids = (await clipTokenizer()).inputIds(text);
    const v = await SidekickNative.embedTextFast(modelPath(FAST_EMBED_FILES.text), ids);
    return Array.from(quantiseInt8(v));
  } catch (e) {
    console.log(`[frame] fast query vector failed: ${errorLabel(e)}`);
    return null;
  }
}

/** A picture file's fast vector (int8 numbers); null when the model is not there or it fails. */
export async function embedImageFast(path: string): Promise<number[] | null> {
  if (!fastVisionReady()) return null;
  try {
    return (
      (await SidekickNative.embedImageFast?.(modelPath(FAST_EMBED_FILES.vision), path)) ?? null
    );
  } catch (e) {
    console.log(`[frame] fast picture vector failed: ${errorLabel(e)}`);
    return null;
  }
}
