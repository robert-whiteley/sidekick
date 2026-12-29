/**
 * Record and replay for the model benches (bench/llm): the app's own code runs under jest, and
 * its model calls are answered from the replies ask.py wrote. A call with no reply yet is written
 * to the pending list (with the prompt, system prompt and token limit the app passed) and gets an
 * empty reply; that case is left out of the score until the next round. run.sh repeats
 * jest → ask.py until nothing is pending, so a retry prompt built from the first reply is asked
 * too, exactly as the app would build it.
 *
 *   BENCH_DIR  folder for replies.json (read), pending.json, result.json and score.txt (written)
 *   PART       "k/n": ask only this share of the cases (a stable hash of the case's id), so n
 *              jobs side by side ask one bench. A part writes no score: its replies.json is put
 *              together with the other parts' (merge.py) and scored by a run without PART, which
 *              is then the same as a run that asked everything itself.
 *   CHECKS_OFF checks left out, by name (check-off.ts): each gets the reply that says nothing and
 *              is never asked, so a run shows what the check is worth (ablate.sh)
 *   ASKED      an asked.json of another run (every prompt it asked, with its reply): a prompt that
 *              is the same is not asked again, so two runs differ only by what was changed
 */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';

import { type Off, offReply, parseOff } from './check-off';

export type Pending = {
  id: string;
  prompt: string;
  system: string;
  max_tokens: number;
  /**
   * The model's chat before this prompt (user, model): the turns a kept chat holds, or the ones
   * a chat that starts again is given (the app's `turns`, LiteRT-LM's initial messages). ask.py
   * reads them in as the chat's own messages after the system prompt.
   */
  history?: Turn[];
  /**
   * The photo (or photos) that go with this prompt, as files under BENCH_DIR. "#x,y,w,h" after
   * a name is a part of it (fractions from the top left), cut from the file's own pixels as the
   * app's imageRegion does. ask.py shrinks each to [edge] px and asks with [visual_tokens]
   * image tokens a photo (the app: ModelImage.kt, LlmEngine.kt).
   */
  image?: string | string[];
  edge?: number;
  visual_tokens?: number;
  /**
   * The [history] is what the phone's kept chat already holds (a chat that goes on, not one that
   * starts again): ask.py reads it before its clock starts, so the time is this message's alone.
   */
  kept?: boolean;
};

/** One earlier exchange: what was asked, the reply, and the photo that went with it (if any). */
export type Turn = [user: string, model: string, image?: string | string[]];

/** What ask.py measured for one prompt (times.json): seconds and the tokens read and written. */
export type Timing = { secs: number; prefill: number; decode: number; ttft?: number };

export const benchDir = () => {
  const d = process.env.BENCH_DIR ?? 'bench-out';
  mkdirSync(d, { recursive: true });
  return d;
};

const readJson = <T>(file: string, empty: T): T =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : empty;

/** ask.py's reply for a prompt that did not fit the window (its CONTEXT_FULL). */
export const CONTEXT_FULL = '\u0001context-window-full';

export class Replay {
  readonly replies: Record<string, string | string[]>;
  /** Per prompt id, when ask.py wrote them (the vision bench). */
  readonly times: Record<string, Timing>;
  readonly pending: Pending[] = [];
  private waiting = new Set<string>();
  private counts = new Map<string, number>();
  /** Which run's reply to use when ask.py asked each prompt several times (--runs). */
  run = 0;
  /** Every prompt answered so far, by [promptKey], with its reply (or replies): asked.json. */
  private readonly asked: Record<string, string | string[]>;
  /** The app's fixed side prompts by name (check-names.ts), and the ones left out (CHECKS_OFF). */
  private readonly names: Record<string, string>;
  private readonly off: Off;
  /** Per case, how often each check was asked (passes.json). */
  private readonly passes = new Map<string, Record<string, number>>();
  /** "k/n" when this run asks only its share of the cases. */
  readonly part: string | undefined;

  constructor(dir = benchDir(), part = process.env.PART || undefined) {
    this.replies = readJson(`${dir}/replies.json`, {});
    this.times = readJson(`${dir}/times.json`, {});
    this.asked = process.env.ASKED ? readJson(process.env.ASKED, {}) : {};
    this.names = process.env.CHECK_NAMES ? readJson(process.env.CHECK_NAMES, {}) : {};
    this.off = parseOff(process.env.CHECKS_OFF ?? '');
    if (this.off.size && !Object.keys(this.names).length)
      throw new Error('CHECKS_OFF needs CHECK_NAMES (check-names.ts)');
    if (part && !/^[1-9]\d*\/[1-9]\d*$/.test(part)) throw new Error(`PART ${part}: use k/n`);
    this.part = part;
  }

  /** How many replies each prompt has (1 unless ask.py ran with --runs). */
  get runs(): number {
    return Math.max(
      1,
      ...Object.values(this.replies).map((r) => (Array.isArray(r) ? r.length : 1)),
    );
  }

  /** Starts a case over (its calls are counted from the first again). */
  reset(item: string) {
    this.counts.set(item, 0);
    if (this.run === 0) this.passes.delete(item);
  }

  /** The model for one case: its n-th call gets the reply stored as "<item>#<n>". */
  ask(item: string) {
    return async (
      prompt: string,
      system: string,
      maxTokens: number,
      history?: Turn[],
      photo?: Pick<Pending, 'image' | 'edge' | 'visual_tokens' | 'kept'>,
    ): Promise<string> => {
      const check = this.names[system] ?? 'other';
      const none = offReply(this.off, check);
      if (none !== undefined) return none;
      if (this.run === 0) {
        const of = this.passes.get(item) ?? {};
        of[check] = (of[check] ?? 0) + 1;
        this.passes.set(item, of);
      }
      const n = this.counts.get(item) ?? 0;
      this.counts.set(item, n + 1);
      const key = `${item}#${n}`;
      const same = promptKey({ prompt, system, max_tokens: maxTokens, history, ...photo });
      const r = this.replies[key] ?? this.asked[same];
      if (r !== undefined) {
        this.asked[same] = r;
        const text = Array.isArray(r) ? (r[this.run] ?? r[0]) : r;
        // What the runtime says on a phone: the app's code reads it (isContextFull) and asks again.
        if (text === CONTEXT_FULL)
          throw new Error('Not enough space left in the context window for the input');
        return text;
      }
      // Another part's case: not asked here (and nothing is scored in a part).
      if (!inPart(item, this.part)) return '';
      if (!this.waiting.has(item)) {
        this.waiting.add(item);
        this.pending.push({
          id: key,
          prompt,
          system,
          max_tokens: maxTokens,
          ...(history ? { history } : {}),
          ...photo,
        });
      }
      return '';
    };
  }

  /** What the item's calls so far took, added up (zero where ask.py kept no times). */
  spent(item: string): Timing {
    const sum = { secs: 0, prefill: 0, decode: 0 };
    for (let n = 0; n < (this.counts.get(item) ?? 0); n++) {
      const t = this.times[`${item}#${n}`];
      if (!t) continue;
      sum.secs += t.secs;
      sum.prefill += t.prefill;
      sum.decode += t.decode;
    }
    return sum;
  }

  /** How many calls the item has made so far (the next call is "<item>#<this>"). */
  calls(item: string): number {
    return this.counts.get(item) ?? 0;
  }

  /**
   * Seconds from call [from] up to the first visible output: every call before [at] whole, then
   * call [at] to its first token when it streams to the person (an answer), else whole. With [at]
   * past the last call (nothing streamed: a card, a question back), every call from [from] on.
   */
  firstOutput(item: string, from: number, at: number, streams: boolean): number {
    let secs = 0;
    const end = Math.min(at, this.calls(item));
    for (let n = from; n < end; n++) secs += this.times[`${item}#${n}`]?.secs ?? 0;
    const last = this.times[`${item}#${at}`];
    if (at < this.calls(item) && last) secs += streams && last.ttft ? last.ttft : last.secs;
    return Math.round(secs * 100) / 100;
  }

  /** The case had a reply for every call it made. */
  done(item: string): boolean {
    return !this.waiting.has(item);
  }

  /**
   * Writes pending.json; when nothing is pending, also the result and the one-line score (a
   * part writes neither: it holds only its share of the replies).
   * Returns whether the bench is complete.
   */
  finish(score: () => { line: string; result: unknown }, dir = benchDir()): boolean {
    writeFileSync(`${dir}/pending.json`, JSON.stringify({ items: this.pending }));
    if (this.pending.length) return false;
    if (this.part) return true;
    const { line, result } = score();
    writeFileSync(`${dir}/result.json`, JSON.stringify(result, null, 1));
    writeFileSync(`${dir}/score.txt`, `${line}\n`);
    writeFileSync(`${dir}/asked.json`, JSON.stringify(this.asked));
    writeFileSync(`${dir}/passes.json`, JSON.stringify(Object.fromEntries(this.passes)));
    return true;
  }
}

/** What makes two prompts the same one: everything the model is given. */
const promptKey = (p: Omit<Pending, 'id'>) =>
  createHash('sha1')
    .update(
      JSON.stringify([
        p.system,
        p.prompt,
        p.max_tokens,
        p.history ?? null,
        p.image ?? null,
        p.edge ?? null,
        p.visual_tokens ?? null,
      ]),
    )
    .digest('hex');

/** A stable number for a case's id (FNV-1a), the same on every machine. */
function hash(id: string): number {
  let h = 0x811c9dc5;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h;
}

/** A stable split: about one case in five is held out (never used to tune prompts). */
export function heldOut(id: string): boolean {
  return hash(id) % 5 === 0;
}

/**
 * Whether a case belongs to part "k/n" (every case is in exactly one of the n parts; no part:
 * every case). The id is salted so the parts are not the held-out split over again.
 */
export function inPart(id: string, part?: string): boolean {
  const m = part?.match(/^(\d+)\/(\d+)$/);
  if (!m) return true;
  return hash(`part:${id}`) % Number(m[2]) === Number(m[1]) - 1;
}

export const frac = (ok: number, n: number) => `${ok}/${n}`;
