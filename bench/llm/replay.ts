/**
 * Record and replay for the model benches (bench/llm): the app's own code runs under jest, and
 * its model calls are answered from the replies ask.py wrote. A call with no reply yet is written
 * to the pending list (with the prompt, system prompt and token limit the app passed) and gets an
 * empty reply; that case is left out of the score until the next round. run.sh repeats
 * jest → ask.py until nothing is pending, so a retry prompt built from the first reply is asked
 * too, exactly as the app would build it.
 *
 *   BENCH_DIR  folder for replies.json (read), pending.json, result.json and score.txt (written)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs';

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
  history?: [string, string][];
};

export const benchDir = () => {
  const d = process.env.BENCH_DIR ?? 'bench-out';
  mkdirSync(d, { recursive: true });
  return d;
};

const readJson = <T>(file: string, empty: T): T =>
  existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as T) : empty;

export class Replay {
  readonly replies: Record<string, string | string[]>;
  readonly pending: Pending[] = [];
  private waiting = new Set<string>();
  private counts = new Map<string, number>();
  /** Which run's reply to use when ask.py asked each prompt several times (--runs). */
  run = 0;

  constructor(dir = benchDir()) {
    this.replies = readJson(`${dir}/replies.json`, {});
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
  }

  /** The model for one case: its n-th call gets the reply stored as "<item>#<n>". */
  ask(item: string) {
    return async (
      prompt: string,
      system: string,
      maxTokens: number,
      history?: [string, string][],
    ): Promise<string> => {
      const n = this.counts.get(item) ?? 0;
      this.counts.set(item, n + 1);
      const key = `${item}#${n}`;
      const r = this.replies[key];
      if (r !== undefined) return Array.isArray(r) ? (r[this.run] ?? r[0]) : r;
      if (!this.waiting.has(item)) {
        this.waiting.add(item);
        this.pending.push({
          id: key,
          prompt,
          system,
          max_tokens: maxTokens,
          ...(history ? { history } : {}),
        });
      }
      return '';
    };
  }

  /** The case had a reply for every call it made. */
  done(item: string): boolean {
    return !this.waiting.has(item);
  }

  /**
   * Writes pending.json; when nothing is pending, also the result and the one-line score.
   * Returns whether the bench is complete.
   */
  finish(score: () => { line: string; result: unknown }, dir = benchDir()): boolean {
    writeFileSync(`${dir}/pending.json`, JSON.stringify({ items: this.pending }));
    if (this.pending.length) return false;
    const { line, result } = score();
    writeFileSync(`${dir}/result.json`, JSON.stringify(result, null, 1));
    writeFileSync(`${dir}/score.txt`, `${line}\n`);
    return true;
  }
}

/** A stable split: about one case in five is held out (never used to tune prompts). */
export function heldOut(id: string): boolean {
  let h = 0x811c9dc5;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h % 5 === 0;
}

export const frac = (ok: number, n: number) => `${ok}/${n}`;
