/**
 * How a video's words are found, each step tried only when the one before gave nothing:
 * the player's own caption request, the transcript panel, the caption file the page names, the
 * title and description alone. A step that throws counts as nothing. Which step won is logged
 * (`[video] captions via=… lines=N in N ms`), never the words.
 */
import { logWord } from '@/engine/log';
import { type Cue, parseCues } from './captions';

export type CaptionStep = {
  /** A short fixed label for the log: "player", "transcript", "file". */
  name: string;
  /** The caption file's text (any form [parseCues] reads), or null/'' when this step has none. */
  run: () => Promise<string | null | undefined>;
};

export type CaptionResult = { via: string; cues: Cue[] } | { via: 'none'; cues: [] };

export async function captionLadder(steps: CaptionStep[]): Promise<CaptionResult> {
  const t0 = Date.now();
  for (const s of steps) {
    try {
      const cues = parseCues((await s.run()) ?? '');
      if (cues.length) {
        console.log(
          `[video] captions via=${logWord(s.name)} lines=${cues.length} in ${Date.now() - t0} ms`,
        );
        return { via: s.name, cues };
      }
    } catch {
      // Next step.
    }
  }
  console.log(`[video] captions via=none lines=0 in ${Date.now() - t0} ms`);
  return { via: 'none', cues: [] };
}
