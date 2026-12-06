/**
 * A video link (YouTube): what the plain page read gave (title, description, captions when the
 * page handed them over) plus what the hidden player finds, which is the captions with the time
 * each part starts, text seen in pictures taken through the video and, for a video with no
 * captions, its sound to be listened to. Logic and limits: src/video/. Called by readLink in
 * shared-doc.ts.
 */
import { canPlay, phoneDeps, readInPlayer, videoProblem } from '@/video/player';
import { videoLinkText, NO_WORDS_NOTE } from '@/video/link-video';
import { chunkCues, chunksText, type Cue } from '@/video/captions';
import { screenTextLines } from '@/video/timeline';
import SidekickNative from '../../modules/sidekick-native';
import { addSharedFile } from '@/memory/sources';
import { errorLabel } from './log';

export type VideoLinkRead = {
  /** The text to answer from. */
  text: string;
  /** Said under the answer (no words could be had, the video could not be opened). */
  note?: string;
  /** The video's sound as a WAV, when it had no captions: to be listened to in the background. */
  audio?: { path: string; seconds: number };
  /** The page's own details, then text seen on screen: the parts a recording's answer is given first. */
  about: string;
  screenText: string;
  /** What was kept in memory (the words and the text on screen), for [rememberVideo]. */
  kept: string;
};

/** Whether this phone can open a video in the hidden player. */
export const canReadVideo = () => canPlay();

/**
 * Reads [url] in the hidden player on top of the page text already read. Never throws: a player
 * that cannot open gives the page text back with a plain note when its words are missing.
 */
export async function readVideoLink(
  url: string,
  page: { text: string; hadCaptions: boolean },
  io: {
    onStatus: (line: string) => void;
    wantAudio: boolean;
    cancelled?: () => boolean;
    onProgress?: (fraction: number) => void;
  },
): Promise<VideoLinkRead> {
  const base = (note?: string): VideoLinkRead => ({
    text: page.text,
    note,
    about: page.text,
    screenText: '',
    kept: page.text,
  });
  try {
    const deps = await phoneDeps();
    const v = await readInPlayer(url, io.onStatus, deps, {
      captions: !page.hadCaptions,
      frames: true,
      audio: io.wantAudio,
      cancelled: io.cancelled,
      onProgress: io.onProgress,
    });
    if (!v.ok) return base(page.hadCaptions ? undefined : videoProblem(v.why));
    // Eager: each picture is read once, then deleted.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { photoTextOrNull } = require('./photo-ocr') as typeof import('./photo-ocr');
    const reads: { atMs: number; text: string | null }[] = [];
    for (let i = 0; i < v.frames.length; i++) {
      io.onStatus(`Reading the text on screen (${i + 1} of ${v.frames.length})…`);
      try {
        reads.push({ atMs: v.frames[i].t * 1000, text: await photoTextOrNull(v.frames[i].path) });
      } catch (e) {
        console.log(`[video] ocr failed: ${errorLabel(e)}`);
      }
      SidekickNative.deleteFile(v.frames[i].path);
    }
    const cues: Cue[] = v.captions.cues;
    const text = videoLinkText({ base: page.text, cues, screen: reads });
    const hasWords = page.hadCaptions || cues.length > 0 || !!v.audio;
    return {
      text,
      note: hasWords ? undefined : NO_WORDS_NOTE,
      audio: v.audio,
      about: page.text,
      screenText: screenTextLines(reads),
      kept: [page.text, cues.length ? chunksText(chunkCues(cues)) : '', screenTextLines(reads)]
        .filter(Boolean)
        .join('\n'),
    };
  } catch (e) {
    console.log(`[video] link failed: ${errorLabel(e)}`);
    return base(page.hadCaptions ? undefined : NO_WORDS_NOTE);
  }
}

/** The kv key that says a video is already in memory (it is saved once). */
const savedKey = (id: string) => `video-saved.${id}`;

/** Saves the video's words to memory once, with its address in the label so an answer can link it. */
export async function rememberVideo(id: string, url: string, title: string, kept: string) {
  try {
    if (!kept.trim() || SidekickNative.kvGet(savedKey(id))) return;
    const day = new Date().toDateString().slice(4, 10);
    await addSharedFile(`video:${id}`, `video "${title}" ${url} (read ${day})`, kept, Date.now());
    SidekickNative.kvSet(savedKey(id), '1');
  } catch (e) {
    console.log(`[video] not kept: ${errorLabel(e)}`);
  }
}
