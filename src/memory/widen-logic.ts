/**
 * Searches that try again when they come up empty. Pure; tested in __tests__/widen-logic-test.ts,
 * measured on the model in bench/llm/widen.ts.
 *
 * Two kinds of second try, decided differently:
 *   - Wider time windows (a day, a week, a month, everything) are code, always: a vector search
 *     over 100k frames takes ~78 ms, so looking further back costs nothing a person could feel,
 *     and a match from last week beats "nothing today".
 *   - A rephrased query (the same thing said another way) or another source (the camera's memory,
 *     the gallery, files, notes) costs a model call, so the model decides them, within a budget
 *     the code keeps (BUDGET: at most 2 model calls and about 5 s, started only while time is
 *     left). Asked what to try next, it may also say there is nowhere left to look.
 * Nothing in here reads the question's words: the windows come from the window the question
 * already had, and the choices from the model.
 */

export type Win = { from: number; to: number };
export type Rung = Win & { label: string };

const DAY = 86_400_000;

/** Wider windows are tried in this order; each one ends now (a match later than the ask is no worse). */
const STEPS: { ms: number; label: string }[] = [
  { ms: DAY, label: 'the last day' },
  { ms: 7 * DAY, label: 'the last week' },
  { ms: 30 * DAY, label: 'the last month' },
];

/**
 * The windows to try after [win] found nothing, narrowest first, each wider than the one before
 * and ending with everything. Empty when the first try already looked at everything (no window).
 */
export function widerWindows(win: Win | null, now: number): Rung[] {
  if (!win) return [];
  const out: Rung[] = [];
  let span = win.to - win.from;
  let from = win.from;
  let to = win.to;
  for (const s of STEPS) {
    if (s.ms <= span) continue;
    const end = Math.max(to, Math.min(now + 1, win.to + s.ms));
    const rung = { from: Math.min(from, end - s.ms), to: end, label: s.label };
    // A window that does not reach further than the last one is no new try.
    if (rung.from >= from && rung.to <= to) continue;
    out.push(rung);
    from = rung.from;
    to = rung.to;
    span = to - from;
  }
  out.push({ from: 0, to: Math.max(to, now + 1), label: 'everything I have' });
  return out;
}

/** Day and month of a time, in the owner's words ("3 Dec"), with the year when it is not this one. */
export function dayText(at: number, now: number): string {
  const d = new Date(at);
  const n = new Date(now);
  const month = d.toLocaleString('en-GB', { month: 'short' });
  return `${d.getDate()} ${month}${d.getFullYear() === n.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
}

/**
 * The line for the model's prompt when the match came from a wider look: what was asked, what
 * was widened to, and that the answer says so in a few words.
 */
export function widenedLine(opts: {
  asked: string | null;
  how: Attempt;
  at: number;
  now: number;
}): string {
  const { asked, how, at, now } = opts;
  const parts: string[] = [];
  if (how.window)
    parts.push(`nothing ${asked ?? 'in that time'}, so I looked through ${how.window}`);
  if (how.source !== how.firstSource)
    parts.push(
      `it was not in ${SOURCE_WORDS[how.firstSource]}, so I looked in ${SOURCE_WORDS[how.source]}`,
    );
  if (how.query !== how.firstQuery)
    parts.push(`the first words found nothing, so I tried "${how.query}"`);
  return (
    `Searched again: ${parts.join('; ')}. The match is from ${dayText(at, now)}. ` +
    `Say so in a few words, like: "${leadText({ asked, how, at, now })}"\n`
  );
}

/** A window in the owner's words: "today", "yesterday", "on 3 Dec", or null for a long span. */
export function windowWords(win: Win | null, now: number): string | null {
  if (!win || win.to - win.from > 36 * 3_600_000) return null;
  const day = (t: number) => new Date(t).setHours(0, 0, 0, 0);
  const d = day(win.from);
  if (d === day(now)) return 'today';
  if (d === day(now) - DAY) return 'yesterday';
  return `on ${dayText(win.from, now)}`;
}

/**
 * The short sentence that tells what was widened, written by code (no model), put before an
 * answer found by a second try: "Nothing today; this one is from 3 Dec."
 */
export function leadText(opts: {
  asked: string | null;
  how: Attempt;
  at: number;
  now: number;
}): string {
  const { asked, how, at, now } = opts;
  const day = dayText(at, now);
  const parts: string[] = [];
  if (how.source !== how.firstSource)
    parts.push(
      `Not in ${SOURCE_WORDS[how.firstSource]}; this is from ${SOURCE_WORDS[how.source]}, ${day}.`,
    );
  else if (how.window && how.query === how.firstQuery)
    parts.push(`Nothing ${asked ?? 'in that time'}; this one is from ${day}.`);
  else
    parts.push(
      `The first words found nothing; searching "${how.query}" found this one, from ${day}.`,
    );
  return parts.join(' ');
}

export type SourceName = 'camera' | 'gallery' | 'files' | 'notes';

const SOURCE_WORDS: Record<SourceName, string> = {
  camera: 'what the camera kept',
  gallery: "the phone's photos",
  files: 'your files',
  notes: 'your notes and memories',
};

/** A search of one source: the items, and whether any of them is a real match (not just the nearest). */
export type SearchFn<T> = (
  query: string,
  win: Win | null,
  /** planned: the model chose this try (it may spend what is left of the budget on checks). */
  ctx: { planned: boolean },
) => Promise<{ items: T[]; strong: boolean }>;

/** What one try was. */
export type Attempt = {
  source: SourceName;
  query: string;
  /** The wider window it looked through (a label), when it was a wider look. */
  window: string | null;
  firstSource: SourceName;
  firstQuery: string;
};

/** What the model gets to spend on trying again, and what has been spent. */
export type Budget = {
  calls: number;
  ms: number;
  used: number;
  started: number;
  clock: () => number;
};

/** At most 2 extra model calls, and no new one after about 5 s (a Pixel 5 call is 2 to 3 s). */
export const BUDGET = { calls: 2, ms: 5_000 };

export function newBudget(
  clock: () => number = Date.now,
  limit: { calls: number; ms: number } = BUDGET,
): Budget {
  return { ...limit, used: 0, started: clock(), clock };
}

/** Whether another model call may start. */
export const mayAsk = (b: Budget) => b.used < b.calls && b.clock() - b.started < b.ms;

/** The model's help: other ways to say the thing asked (empty: it thinks nothing is kept). */
export type Plan = { words: string[] };

/**
 * The prompt that asks the model for other words after the searches found nothing. A small model
 * did not follow a menu of places (0 of 17 in the bench), but gives synonyms well; the code then
 * tries those words in every place it can search. Small: only asked when a search came up empty.
 */
export function planPrompt(question: string, tried: string[]): string {
  return (
    `Nothing was found for this request.\nRequest: ${question.trim().slice(0, 200)}\n` +
    `Already searched: ${tried.join('; ')}.\n` +
    'Give 3 other words or short phrases for the thing asked, as it might be named or described in a note, ' +
    'a picture caption or a file name, separated by commas. Reply with the words only.\n' +
    'Example: young sheep -> lamb, lambs, baby sheep'
  );
}

export const PLAN_SYSTEM =
  'You help a phone assistant search again. Answer with a few words separated by commas.';

/** The model's reply as other words: up to 3 short phrases; none for an empty or long reply. */
export function parsePlan(reply: string): Plan | null {
  const line =
    reply
      .trim()
      .split('\n')[0]
      ?.replace(/^.*->\s*/, '') ?? '';
  const words = line
    .split(/,|;/)
    .map((w) =>
      w
        .trim()
        .replace(/^["'“*\-\d.)\s]+|["'”.]+$/g, '')
        .slice(0, 40),
    )
    .filter((w) => w && w.split(/\s+/).length <= 4);
  return words.length ? { words: words.slice(0, 3) } : null;
}

export type Outcome<T> = {
  items: T[];
  /** A real match was found (otherwise the items, if any, are only the nearest). */
  strong: boolean;
  /** How it was found, when not the first try. Null: the first try. */
  how: Attempt | null;
  tried: string[];
  /** Model calls made to decide the second tries. */
  calls: number;
  /** Checks of a match reached through the model's words (see [verify]). */
  checks: number;
};

/**
 * The question that checks a match from other words: does the found item show or mention the
 * thing asked for ([thing], as the person said it)? Plain and about one thing: a small model
 * said no to a bicycle for "my bike" when the whole request was put to it.
 */
export function checkPrompt(thing: string, found: string, word = ''): string {
  const also =
    word && word.toLowerCase() !== thing.trim().toLowerCase() ? ` (also called ${word})` : '';
  return (
    'Is the found item the thing asked for, or the same kind of thing under another name?\n' +
    'Found: a hound running on a beach\nAsked: puppy (also called dog)\nAnswer: yes\n' +
    'Found: a pie on a table\nAsked: bread (also called loaf)\nAnswer: no\n' +
    `Found: ${found.trim().slice(0, 300)}\nAsked: ${thing.trim().slice(0, 80)}${also}\nAnswer:`
  );
}

export const CHECK_SYSTEM = 'You check a search result. Answer only yes or no.';

/** A yes or no reply: yes only when it starts with yes. */
export const isYes = (reply: string) => /^\W*yes\b/i.test(reply.trim());

/** The most matches from the model's words that are checked: a third is not trusted. */
export const CHECK_MAX = 2;

/**
 * Searches [first] for [query]; when that comes up empty (or only with the nearest), the wider
 * windows are tried in code, then the model is asked, within [budget], what else to try
 * (another source, another way to say it), and that is searched through everything. [sources]
 * holds the searches this path can make; [plan] asks the model (null: no second tries by the
 * model). With [ladder] false only the first try is made (the app as it was).
 */
export async function searchWithRetry<T>(a: {
  question: string;
  query: string;
  win: Win | null;
  now: number;
  first: SourceName;
  sources: Partial<Record<SourceName, SearchFn<T>>>;
  plan?: ((prompt: string) => Promise<string>) | null;
  /**
   * Whether a match found with the model's other words really is what was asked for (the app
   * asks the model about the top hit, as the picture checks do). Without it such a match is not
   * trusted at all: a look-alike found through a loose word is worse than "not found".
   */
  verify?: ((item: T, source: SourceName, word: string) => Promise<boolean>) | null;
  budget?: Budget;
  ladder?: boolean;
}): Promise<Outcome<T>> {
  const { first, sources } = a;
  const budget = a.budget ?? newBudget();
  const tried: string[] = [];
  const seen = new Set<string>();
  const run = async (
    source: SourceName,
    query: string,
    win: Win | null,
    window: string | null,
    planned = false,
  ) => {
    const key = `${source}|${query.toLowerCase()}|${win?.from ?? ''}|${win?.to ?? ''}`;
    const search = sources[source];
    if (!search || seen.has(key)) return null;
    seen.add(key);
    tried.push(
      `${source} for "${query}"${window ? ` over ${window}` : win ? ' in the time asked' : ''}`,
    );
    const r = await search(query, win, { planned }).catch(() => ({
      items: [] as T[],
      strong: false,
    }));
    const how: Attempt = { source, query, window, firstSource: first, firstQuery: a.query };
    return { ...r, how };
  };
  const done = (r: { items: T[]; strong: boolean; how: Attempt }, calls: number): Outcome<T> => ({
    items: r.items,
    strong: r.strong,
    how: r.how.window || r.how.source !== first || r.how.query !== a.query ? r.how : null,
    tried,
    calls,
    checks,
  });

  let checks = 0;
  const firstTry = await run(first, a.query, a.win, null);
  let weak = firstTry && firstTry.items.length ? firstTry : null;
  if (firstTry?.strong) return done(firstTry, 0);
  if (a.ladder === false)
    return done(firstTry ?? { items: [], strong: false, how: emptyHow(first, a.query) }, 0);

  // Wider windows: code, every time.
  for (const rung of widerWindows(a.win, a.now)) {
    const r = await run(first, a.query, rung, rung.label);
    if (r?.strong) return done(r, 0);
    if (!weak && r?.items.length) weak = r;
  }

  // Other words: the model's call, within the budget; the code tries them in every place.
  let calls = 0;
  const ask = a.plan;
  if (ask && mayAsk(budget)) {
    budget.used++;
    calls++;
    const reply = await ask(planPrompt(a.question, tried)).catch(() => '');
    const plan = parsePlan(reply);
    const open = [first, ...(Object.keys(sources) as SourceName[]).filter((s) => s !== first)];
    for (const word of plan?.words ?? []) {
      for (const source of open) {
        const r = await run(
          source,
          word,
          null,
          source === first ? 'everything I have' : null,
          true,
        );
        if (r?.strong) {
          // A match from other words has to pass a check, and only a few are checked.
          if (!a.verify || checks >= CHECK_MAX) continue;
          checks++;
          if (await a.verify(r.items[0], source, word).catch(() => false)) return done(r, calls);
          continue;
        }
        if (!weak && r?.items.length) weak = r;
      }
    }
  }
  // Nothing real: the nearest of what was seen, marked as only that, or nothing.
  return weak
    ? { items: weak.items, strong: false, how: null, tried, calls, checks }
    : { items: [], strong: false, how: null, tried, calls, checks };
}

const emptyHow = (source: SourceName, query: string): Attempt => ({
  source,
  query,
  window: null,
  firstSource: source,
  firstQuery: query,
});

/** The line for the model's prompt when memory notes came from a wider time window. */
export function widenedNotesLine(
  w: { asked: string | null; window: string; at: number },
  now: number,
): string {
  return (
    `Searched again: nothing ${w.asked ?? 'in that time'}, so I looked through ${w.window}; the closest notes are from ${dayText(w.at, now)}. ` +
    `Say so in a few words ("Nothing ${w.asked ?? 'then'}; found this from ${dayText(w.at, now)}").\n`
  );
}
