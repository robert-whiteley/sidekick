/** The ground-truth files of the generated test videos (scripts/video-fixtures/truth). */
import * as fs from 'fs';
import * as path from 'path';

export const FIXTURES = path.join(__dirname, '../../scripts/video-fixtures');

export type TruthEvent = {
  id: string;
  kind: string;
  t0?: number;
  t1?: number;
  hold0?: number;
  hold1?: number;
  text?: string[];
  org?: string | null;
  species?: string;
  style?: string;
  n?: number;
  what?: string;
  colour?: string;
  apples?: number;
};
export type Truth = {
  id: string;
  duration: number;
  speech: { t: number; t1: number; text: string; speaker: string }[];
  events: TruthEvent[];
  counts: Record<string, number>;
  checkpoints: number[];
};

const cache = new Map<string, Truth>();
export function truth(id: string): Truth {
  let t = cache.get(id);
  if (!t) {
    t = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'truth', `${id}.json`), 'utf8')) as Truth;
    cache.set(id, t);
  }
  return t;
}

export function event(video: string, id: string): TruthEvent {
  const e = truth(video).events.find((x) => x.id === id);
  if (!e) throw new Error(`${video} has no event ${id}`);
  return e;
}

/** The middle of the time an event is fully readable (or on screen). */
export function mid(e: TruthEvent): number {
  const a = e.hold0 ?? e.t0 ?? 0;
  const b = e.hold1 ?? e.t1 ?? a;
  return Math.round(((a + b) / 2) * 10) / 10;
}
