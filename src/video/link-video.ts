/**
 * A video link's words and pictures as text to answer from and to keep: the page's own details
 * (title, description, captions the plain request got), then what the hidden player found
 * (captions with the time each part starts, text seen on screen). Pure parts: the text; the
 * player itself is player.ts.
 */
import { chunkCues, chunksText, type Cue } from './captions';
import { screenTextLines } from './timeline';

export type VideoFound = {
  /** The page's text from the plain read (title, description, maybe captions). */
  base: string;
  /** Captions from the player, with times. */
  cues: Cue[];
  /** Text read from pictures, with times. */
  screen: { atMs: number; text: string | null }[];
};

/** The text to answer from: the page, then what is said (timed), then the text on screen (timed). */
export function videoLinkText(v: VideoFound): string {
  const parts = [v.base.trim()];
  if (v.cues.length)
    parts.push(
      `What is said in the video (its captions; [m:ss] is where each part starts):\n${chunksText(chunkCues(v.cues))}`,
    );
  const screen = screenTextLines(v.screen);
  if (screen) parts.push(`Text on screen, with the time it is seen:\n${screen}`);
  return parts.filter(Boolean).join('\n\n');
}

/** Said under an answer when the words could not be had at all. */
export const NO_WORDS_NOTE =
  '(I could not get the words of this video, so this is from its title, description and pictures.)';
