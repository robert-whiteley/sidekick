/**
 * `look` with a `measure` (how long, how many times, when, still there, did it change): the scan of
 * the camera's kept frames (memory/ambient-scan.ts) on the phone's models. A scan can take a minute
 * or more (a look is about 3 s), so it runs as a background task when the task system is there
 * (a one-step task whose step runs the scan in place and reports "Looked at 12 of 40"), and in the
 * chat otherwise. The answer is written by code from the numbers, with the first and last sighting
 * as pictures. Tested: __tests__/ambient-test.ts (scan), on a phone: docs/retest/ambient-timeline.md.
 */
import SidekickNative from '../../modules/sidekick-native';
import type { ChatMedia } from '@/features/media/answer-media';
import { EMBED_DIMS, getDb } from '@/memory/db';
import { liveFramesBetween } from '@/memory/timeline';
import { nearestSeen, nearestSeenFast } from '@/memory/frames';
import { scan, LOOK_BUDGET, type ScanDeps } from '@/memory/ambient-scan';
import type { Measure } from '@/memory/ambient-logic';
import { embedQuery, timeWindow } from '@/memory/search-logic';
import { embedTextFast } from './fast-embed';
import { isDownloaded, modelPath } from './downloads';
import { askLlm } from './llm';
import { EMBEDDER_FILE } from './models';
import { SYSTEM_PROMPT } from './prompts';
import { errorLabel } from './log';

export type AmbientReq = { measure: Measure; thing: string; when: string };
export type AmbientAnswer = {
  text: string;
  ms: number;
  media?: ChatMedia[];
  task?: { id: string; name: string };
};

/** The task system's seam (set in assistant.ts, as deep-handoff.ts is for research). */
export type AmbientHandoff = {
  inTask: () => boolean;
  start: (question: string) => Promise<{ id: string; name: string; estimateMs: number } | null>;
  step: (label: string, at?: number, of?: number) => void;
};
let handoff: AmbientHandoff | null = null;
export const setAmbientHandoff = (h: AmbientHandoff | null) => {
  handoff = h;
};

/** The range asked, today when the model gave none (a stretch from midnight to now). */
function rangeOf(when: string, question: string, now: Date) {
  const w = timeWindow(when || question, now);
  return {
    win: w ?? { from: new Date(now).setHours(0, 0, 0, 0), to: now.getTime() + 1 },
    label: w ? when.trim() : 'today',
  };
}

async function frameVectors(ids: number[]): Promise<Map<number, number[]>> {
  const out = new Map<number, number[]>();
  const db = await getDb();
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const r = await db.execute(
      `SELECT id, vec_to_json(embedding) AS v FROM photos_vec WHERE id IN (${part.map(() => '?').join(',')})`,
      part,
    );
    for (const x of r.rows) {
      try {
        out.set(x.id as number, JSON.parse(x.v as string) as number[]);
      } catch {
        /* a vector that does not read is left out */
      }
    }
  }
  return out;
}

const phoneScan: ScanDeps = {
  frames: async (from, to) =>
    (await liveFramesBetween(from, to, 2000)).map((f) => ({
      id: f.momentId,
      at: f.at,
      path: f.path,
      thumb: f.thumb,
    })),
  nearest: async (thing, win) => {
    const spaces: { id: number; at: number; sim: number; path: string | null; text: string }[][] =
      [];
    if (isDownloaded(EMBEDDER_FILE)) {
      const [v] = await SidekickNative.embed(
        modelPath(EMBEDDER_FILE),
        [embedQuery(thing)],
        EMBED_DIMS,
      );
      spaces.push(await nearestSeen(v, 400, win));
    }
    const fast = await embedTextFast(thing).catch(() => null);
    if (fast) spaces.push(await nearestSeenFast(fast, 400, win));
    return spaces;
  },
  look: async (path, thing) =>
    (
      await askLlm(`Does this image show ${thing}? Answer only yes or no.`, path, () => {}, {
        system: SYSTEM_PROMPT,
        maxTokens: 3,
        scratch: true,
      })
    ).text,
  vectors: frameVectors,
  now: () => Date.now(),
};

export async function answerAmbient(
  req: AmbientReq,
  question: string,
  onText: (full: string) => void,
  status: (line: string) => void,
  now = new Date(),
): Promise<AmbientAnswer> {
  if (handoff && !handoff.inTask() && req.measure !== 'changes') {
    const started = await handoff.start(question).catch(() => null);
    if (started) {
      const text = `I'm checking the camera's frames in the background (${started.name}). You can keep chatting; I'll tell you when it is done.`;
      onText(text);
      return { text, ms: 0, task: { id: started.id, name: started.name } };
    }
  }
  const t0 = Date.now();
  const { win, label } = rangeOf(req.when, question, now);
  try {
    const r = await scan(
      { measure: req.measure, thing: req.thing, range: label, win },
      phoneScan,
      (n, of) => {
        status(`Looked at ${n} of up to ${of} frames…`);
        handoff?.step('Looking through the camera', n, of);
      },
      LOOK_BUDGET,
    );
    console.log(
      `[ambient] ${req.measure} kept=${r.kept} looked=${r.looked} stretches=${r.stretches.length} changes=${r.changes.length} cut=${r.cutShort ? 'yes' : 'no'} in ${Date.now() - t0} ms`,
    );
    const media: ChatMedia[] = [r.first, r.last]
      .filter((f, i, a) => f && a.indexOf(f) === i)
      .map((f) => ({
        momentAt: f!.at,
        kind: 'photo',
        path: f!.path ?? undefined,
        momentId: f!.id,
      }));
    onText(r.text);
    return { text: r.text, ms: Date.now() - t0, ...(media.length ? { media } : {}) };
  } catch (e) {
    console.log(`[ambient] failed ${errorLabel(e)}`);
    const text = "I couldn't go through the camera's frames just now.";
    onText(text);
    return { text, ms: Date.now() - t0 };
  }
}
