/**
 * Scoring of answers to the video test questions (plan section 10.4): pure functions, no model.
 * An answer is checked for expected text (compared by letters and digits only and ignoring case, so
 * spacing and punctuation do not matter but every word must be there), for a number (digits or
 * words), for a time in the video (mm:ss or seconds), and for things it must not say (invention).
 */

export type Pattern = string | RegExp;

export type Expect = {
  /** Every one must appear. A string is compared by letters and digits only, ignoring case. */
  all?: Pattern[];
  /** At least one must appear. */
  any?: Pattern[];
  /** None may appear. */
  none?: Pattern[];
  /** The first number the answer gives (digits or words) is within tol of value. */
  number?: { value: number; tol: number };
  /** A time the answer gives (mm:ss, h:mm:ss or "N seconds") is within tol seconds of value. */
  time?: { value: number; tol: number };
};

export type Verdict = { pass: boolean; why: string[] };

const alnum = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function hit(answer: string, p: Pattern): boolean {
  if (typeof p === 'string') return alnum(answer).includes(alnum(p));
  return new RegExp(p.source, p.flags.includes('i') ? p.flags : p.flags + 'i').test(answer);
}

const WORDS: Record<string, number> = {
  zero: 0,
  no: 0,
  none: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

/** The numbers an answer gives, in order: "5", "five", "about 14". */
export function numbersIn(answer: string): number[] {
  const out: number[] = [];
  const re =
    /\b(\d+(?:\.\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/gi;
  for (const m of answer.matchAll(re)) {
    const v = m[1].toLowerCase();
    out.push(/^\d/.test(v) ? Number(v) : WORDS[v]);
  }
  return out;
}

/** The times an answer gives, as seconds: "00:38", "1:06", "38 seconds", "at 38s". */
export function timesIn(answer: string): number[] {
  const out: number[] = [];
  for (const m of answer.matchAll(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/g)) {
    out.push(m[3] !== undefined ? +m[1] * 3600 + +m[2] * 60 + +m[3] : +m[1] * 60 + +m[2]);
  }
  for (const m of answer.matchAll(/\b(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds)\b/gi))
    out.push(Number(m[1]));
  return out;
}

export function scoreAnswer(answer: string, e: Expect): Verdict {
  const why: string[] = [];
  for (const p of e.all ?? []) if (!hit(answer, p)) why.push(`missing ${String(p)}`);
  if (e.any && !e.any.some((p) => hit(answer, p)))
    why.push(`none of ${e.any.map(String).join(' | ')}`);
  for (const p of e.none ?? []) if (hit(answer, p)) why.push(`says ${String(p)}`);
  if (e.number) {
    const n = numbersIn(answer)[0];
    if (n === undefined) why.push('no number');
    else if (Math.abs(n - e.number.value) > e.number.tol)
      why.push(`number ${n}, wanted ${e.number.value}±${e.number.tol}`);
  }
  if (e.time) {
    const t = timesIn(answer);
    if (!t.length) why.push('no time');
    else if (!t.some((x) => Math.abs(x - e.time!.value) <= e.time!.tol))
      why.push(`time ${t.join('/')}, wanted ${e.time.value}±${e.time.tol}`);
  }
  return { pass: why.length === 0, why };
}

/** Runs needed: pass when at least k of the n answers pass. */
export type Need = { k: number; of: number };

export function scoreRuns(
  answers: string[],
  e: Expect,
  need: Need,
): { pass: boolean; passed: number; of: number; why: string[][] } {
  const verdicts = answers.map((a) => scoreAnswer(a, e));
  const passed = verdicts.filter((v) => v.pass).length;
  // With fewer runs than the table's n, the same share must pass.
  const needed = Math.ceil((need.k * answers.length) / need.of);
  return { pass: passed >= needed, passed, of: answers.length, why: verdicts.map((v) => v.why) };
}
