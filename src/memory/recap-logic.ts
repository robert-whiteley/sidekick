/**
 * Recaps over any time range or topic ("recap the last 2 hours", "what did we talk about last
 * Tuesday", "recap what we've been working on"), built when asked (no fixed daily recap).
 * Pure; tested in __tests__/recap-logic-test.ts.
 */
import { type TimeRange } from './time-range';

export type RecapRequest = {
  /** The time range said, or null (then a topic stretch, or today). */
  range: TimeRange | null;
  /** What it is about ("the budget"), or null for everything. */
  topic: string | null;
  /** "What have we been working on": find the stretch of related activity ending now. */
  stretch: boolean;
  /** The notes of a meeting or conversation heard are wanted (engine/meeting-notes.ts). */
  meeting?: boolean;
};

/** Removes time phrases so they don't count as a topic ("about the budget yesterday"). */
export function withoutTimeWords(q: string): string {
  return q
    .replace(
      /\b(between|from) \d{1,2}([:.]\d{2})? ?(am|pm)? (and|to|until|till) \d{1,2}([:.]\d{2})? ?(am|pm)?/gi,
      ' ',
    )
    .replace(/\bsince ([a-z0-9:.]+( up| home)?)/gi, ' ')
    .replace(
      /\b(an?|\d+|one|two|three|four|five|six|ten|(a )?couple( of)?|(a )?few|several) (minute|min|hour|hr|day|week|month)s? ago\b/gi,
      ' ',
    )
    .replace(
      /\b(in |over |during )?(the )?(last|past|previous) (\S+ )?(half )?(an )?(minute|min|hour|hr|day|week|month|year|night|weekend)s?\b/gi,
      ' ',
    )
    .replace(
      /\b(on |last |this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)( morning| afternoon| evening| night)?\b/gi,
      ' ',
    )
    .replace(
      /\b(this|yesterday|today|tonight|earlier|so far|this week|this month|this year|over the weekend|this weekend|lately|recently)( morning| afternoon| evening| today)?\b/gi,
      ' ',
    )
    .replace(
      /\b(in |during |on (the )?)?(\d{1,2}(st|nd|rd|th)? (of )?)?(january|february|march|april|may|june|july|august|september|october|november|december)( \d{1,2}(st|nd|rd|th)?)?\b/gi,
      ' ',
    )
    .replace(/\b(at|around|about) \d{1,2}([:.]\d{2})? ?(am|pm|o'?clock)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A moment considered for a stretch: when, and whether it is about the topic. */
export type StretchItem = { at: number; related: boolean };

/** Gaps allowed between related moments, and the longest stretch looked back. */
export const STRETCH_GAP_MS = 45 * 60_000;
export const TOPIC_GAP_MS = 3 * 3_600_000;
export const STRETCH_MAX_MS = 12 * 3_600_000;
export const TOPIC_MAX_MS = 3 * 86_400_000;

/**
 * The continuous stretch of related moments ending at the latest one: walks back while related
 * moments are no more than [gapMs] apart (unrelated moments in between don't break it, a long
 * gap does). Null if nothing is related.
 */
export function findStretch(
  items: StretchItem[],
  opts: { gapMs: number; maxMs: number },
): { from: number; to: number } | null {
  const rel = items.filter((i) => i.related).sort((a, b) => b.at - a.at);
  if (!rel.length) return null;
  const to = rel[0].at;
  let from = to;
  for (const it of rel.slice(1)) {
    if (from - it.at > opts.gapMs || to - it.at > opts.maxMs) break;
    from = it.at;
  }
  return { from, to };
}

/** Cosine distances from the vector search → which moments count as related. */
export const RELATED_MARGIN = 0.2;
export const RELATED_MAX = 0.7;

export function relatedIds(distances: Map<number, number>): Set<number> {
  if (!distances.size) return new Set();
  const best = Math.min(...distances.values());
  const limit = Math.min(best + RELATED_MARGIN, RELATED_MAX);
  return new Set([...distances].filter(([, d]) => d <= limit).map(([id]) => id));
}

// --- The prompt ---

export type RecapLine = { at: number; who: string; text: string };
export type RecapNote = { at: number; text: string };
export type RecapExtras = {
  places?: string[];
  /** Scenes of the live camera ("[14:10–14:40] Kitchen: making tea"), oldest first. */
  scenes?: string[];
  seen?: string[];
  done?: string[];
  due?: string[];
  /** What the app did, from its own record (didLines); [] when the record holds nothing. */
  did?: string[];
};

/** Characters of material given to the model (~1,800 tokens): prefill is the wait on a phone. */
export const RECAP_BUDGET = 7000;
const LINE_CHARS = 160;
const NOTE_CHARS = 400;

const cut = (t: string, n: number) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
};

/** One of the chat's exchanges as it is kept: its text, and what the reply showed (JSON). */
export type KeptReply = { text: string; shown?: string | null };

/**
 * Whether a kept exchange asked for something that was not done: its card was cancelled or never
 * answered ([notDone]: the app's own replies then), or its draft card did not go. A summary of a
 * day read such an exchange as a thing done ("set several reminders", emulator, 23 Dec, every
 * card cancelled): what was done comes from the app's record of it, never from the chat's words.
 */
export function askedNotDone(r: KeptReply, notDone: readonly string[]): boolean {
  const answer = r.text.slice(r.text.indexOf('\nA: ') + 4).trim();
  if (notDone.includes(answer)) return true;
  try {
    const draft = (JSON.parse(r.shown || '{}') as { draft?: { status?: string } }).draft;
    return !!draft && draft.status !== 'sent';
  } catch {
    return false;
  }
}

/**
 * The app's record of a span as the summary reads it: what was carried out, oldest first. A
 * permission or an approval is an answer to a card, not a thing done.
 */
export function didLines(
  rows: { at: number; tool: string; kind: string; app: string; item: string; status: string }[],
): string[] {
  return (
    [...rows]
      // Waiting: a message kept to go once the phone is online, told as that.
      .filter(
        (r) =>
          (r.status === 'done' || r.status === 'waiting') &&
          r.tool !== 'approval' &&
          r.kind !== 'permission',
      )
      .sort((a, b) => a.at - b.at)
      .map(
        (r) =>
          `${r.kind} (${r.app})${r.item ? `: ${r.item}` : ''}${r.status === 'waiting' ? ' (waiting to go)' : ''}`,
      )
  );
}

/** Lines spread evenly over the range (not just the start) until the budget is used. */
export function sampleLines(lines: RecapLine[], budget: number, stamp: (at: number) => string) {
  const out: string[] = [];
  if (!lines.length || budget <= 0) return out;
  const fmt = (l: RecapLine) => `[${stamp(l.at)}] ${l.who}: ${cut(l.text, LINE_CHARS)}`;
  const avg = Math.max(
    40,
    lines.slice(0, 50).reduce((n, l) => n + fmt(l).length + 1, 0) / Math.min(50, lines.length),
  );
  const n = Math.max(1, Math.min(lines.length, Math.floor(budget / avg)));
  // Evenly from the first line to the last.
  const step = n > 1 ? (lines.length - 1) / (n - 1) : 0;
  let used = 0;
  for (let i = 0; i < n; i++) {
    const line = fmt(lines[Math.round(i * step)]);
    if (used + line.length + 1 > budget) break;
    out.push(line);
    used += line.length + 1;
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/**
 * The model prompt: conversation notes first (already summaries), then the extras, then lines
 * spread over the range, all within [RECAP_BUDGET]. Null if there is nothing at all.
 */
export function recapPrompt(
  label: string,
  topic: string | null,
  span: { from: number; to: number },
  notes: RecapNote[],
  lines: RecapLine[],
  extras: RecapExtras = {},
): string | null {
  const multiDay = span.to - span.from > 26 * 3_600_000;
  const stamp = (at: number) =>
    multiDay
      ? `${new Date(at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric' })} ${hhmm(at)}`
      : hhmm(at);
  const parts: string[] = [];
  let budget = RECAP_BUDGET;
  const add = (s: string) => {
    if (budget <= 0) return;
    const t = s.slice(0, budget);
    parts.push(t);
    budget -= t.length + 1;
  };
  if (notes.length) {
    add('Notes of conversations:');
    const each = Math.max(
      150,
      Math.min(NOTE_CHARS, Math.floor((RECAP_BUDGET * 0.5) / notes.length)),
    );
    for (const n of notes) add(`[${stamp(n.at)}] ${cut(n.text, each)}`);
  }
  const ex: [string, string[] | undefined][] = [
    ['Places', extras.places],
    ['Scenes', extras.scenes],
    ['Seen', extras.seen],
    ['To-dos done', extras.done],
    ['Still to do', extras.due],
  ];
  for (const [k, v] of ex) if (v?.length) add(`${k}: ${v.map((x) => cut(x, 120)).join('; ')}`);
  // Said only beside something to tell: an empty record is no news of its own.
  if (extras.did && (parts.length || lines.length || extras.did.length))
    add(
      `Done by you, the assistant (the whole record): ${extras.did.map((x) => cut(x, 120)).join('; ') || 'nothing'}`,
    );
  const sampled = sampleLines(lines, budget - 40, stamp);
  if (sampled.length) {
    add('What was said (oldest first; "Me" is me, "Q/A" are my questions to you):');
    for (const l of sampled) add(l);
  }
  if (!notes.length && !sampled.length && !ex.some(([, v]) => v?.length) && !extras.did?.length)
    return null;
  const about = topic ? ` about ${topic}` : '';
  return `This is what my phone remembers ${label}${about}:
${parts.join('\n')}

Recap ${label}${about} in a few short points: what happened and was talked about, decisions, and anything still to do.${extras.did ? ' Of reminders, alarms, messages, events and the like, only what the record says was done.' : ''} Plain words, no preamble. Only what is above.`;
}

/** Where a recap with nothing to tell points (an honest limit says what to do next). */
export const RECAP_POINTER =
  'A recap tells what Sidekick saw, heard or was asked, so switch Listen or the live camera on to have more next time, or name a longer stretch such as this week.';

/**
 * The pointer after a span of a week or more: a longer stretch is not what the person is missing
 * (a recap of "this week" was told to name a longer stretch such as this week: blind round 14
 * Dec, f-016).
 */
export const RECAP_POINTER_LONG =
  'A recap tells what Sidekick saw, heard or was asked, so switch Listen or the live camera on to have more next time.';

/**
 * Whether a span named for a recap is already the week or longer: it starts on or before this
 * week's Monday, or holds two days or more. Then a longer stretch is not suggested.
 */
export function weekOrLonger(span: { from: number; to: number }, now: number): boolean {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return span.from <= monday.getTime() || span.to - span.from >= 2 * 86_400_000;
}

/**
 * What a recap says when the span asked for holds nothing (blind round 14 Dec, f-016): plainly that
 * nothing was kept from it, then the nearest stretch that has something ([nearest]: when the
 * closest kept moment was, null when nothing is kept at all) as the one to ask for, then how to
 * have more next time. A recap of an empty span is never silent and never made up.
 */
export function emptyRecapText(
  label: string,
  about: string,
  nearest: number | null,
  now: number,
  /** The span asked for, when one was named. */
  span?: { from: number; to: number },
): string {
  const pointer = span && weekOrLonger(span, now) ? RECAP_POINTER_LONG : RECAP_POINTER;
  // A label with its own word for when ("on Saturday", "since 09:00") keeps it.
  const lead = `Nothing was kept${about} ${/^(on|from|since) /.test(label) ? label : `from ${label}`}.`;
  if (nearest == null) return `${lead} ${pointer}`;
  const day = new Date(nearest);
  day.setHours(0, 0, 0, 0);
  const near = spanLabel(day.getTime(), Math.min(day.getTime() + 86_400_000, now), now);
  return `${lead} The nearest I have is ${near}: ask for a recap of that. ${pointer}`;
}

/** How a span is said in the answer's first line ("since 14:10", "on Tuesday 17 Nov"). */
export function spanLabel(from: number, to: number, now: number): string {
  const d0 = new Date(now);
  d0.setHours(0, 0, 0, 0);
  // Whole days (midnight to midnight; a day given as its date): named by their dates, not as
  // "from Saturday 00:00", which read as a span with no end (blind round 14 Dec, f-016).
  const midnight = (t: number) => {
    const d = new Date(t);
    return d.getHours() === 0 && d.getMinutes() === 0;
  };
  const date = (t: number) =>
    new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  // From the start of an earlier day up to now ("this week", "since Monday"): since that day.
  if (midnight(from) && from < d0.getTime() && to >= now - 60_000) return `since ${date(from)}`;
  if (midnight(from) && midnight(to) && to > from) {
    if (from === d0.getTime()) return 'today';
    const last = to - 3_600_000; // within the last day, whatever the clock change
    return new Date(from).toDateString() === new Date(last).toDateString()
      ? `on ${date(from)}`
      : `from ${date(from)} to ${date(last)}`;
  }
  if (from >= d0.getTime()) return `since ${hhmm(from)}`;
  const day = new Date(from).toLocaleDateString('en-GB', { weekday: 'long' });
  return new Date(from).toDateString() === new Date(to).toDateString()
    ? `on ${day}, ${hhmm(from)}–${hhmm(to)}`
    : `from ${day} ${hhmm(from)}`;
}

/**
 * The span a recap covers when the request named none (blind round 14 Dec, f-016): today from
 * midnight; when nothing was kept today ([quietToday]: just after midnight, or the app not used
 * yet), since the day of the last thing kept before it ([lastBefore]), so a recap never runs over
 * an empty stretch when there is something earlier to tell. With nothing kept at all, today.
 */
export function defaultRecapSpan(
  now: number,
  quietToday: boolean,
  lastBefore: number | null,
): { from: number; to: number; label: string } {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  if (!quietToday || lastBefore == null || lastBefore >= today.getTime())
    return { from: today.getTime(), to: now, label: 'today' };
  const day = new Date(lastBefore);
  day.setHours(0, 0, 0, 0);
  return { from: day.getTime(), to: now, label: spanLabel(day.getTime(), now, now) };
}

/** Distinct places in the order first visited. */
export function distinctPlaces(places: (string | null)[]): string[] {
  const out: string[] = [];
  for (const p of places) if (p && !out.includes(p)) out.push(p);
  return out.slice(0, 8);
}

// --- Pictures of the recap (live-video plan 2.3 #27) ---

/** A scene of the live camera in the span (scenes.ts), or a single stored frame. */
export type RecapScene = {
  startAt: number;
  endAt: number;
  place: string | null;
  caption: string | null;
  /** The key frame's stored picture (null when it was deleted). */
  keyPath: string | null;
  keyAt: number | null;
};

/** Pictures a recap shows at most, and at least when there are that many. */
export const RECAP_PICTURES = 6;
/** Scene lines given to the model at most. */
const SCENE_LINES = 12;

/** "[14:10–14:40] Kitchen: making tea", one per scene, spread over the span, oldest first. */
export function sceneLines(scenes: RecapScene[], max = SCENE_LINES): string[] {
  const told = scenes.filter((s) => s.caption || s.place).sort((a, b) => a.startAt - b.startAt);
  return spread(told, max).map((s) => {
    const when =
      hhmm(s.startAt) === hhmm(s.endAt) ? hhmm(s.startAt) : `${hhmm(s.startAt)}–${hhmm(s.endAt)}`;
    const what = [s.place, s.caption ? cut(s.caption, 120) : null].filter(Boolean).join(': ');
    return `[${when}] ${what}`;
  });
}

/**
 * The pictures under a recap: the key frame of each scene (captioned scenes first, as the model
 * talks about them), topped up with other stored frames, at most [max], spread evenly over the
 * span and shown oldest first. Code only picks by time, never by what the pictures show.
 */
export function recapPictures(
  scenes: RecapScene[],
  frames: { at: number; path: string }[],
  max = RECAP_PICTURES,
): { at: number; path: string }[] {
  const keys = scenes
    .filter((s) => s.keyPath && s.keyAt != null)
    .map((s) => ({ at: s.keyAt!, path: s.keyPath!, captioned: !!s.caption }));
  const captioned = spread(
    keys.filter((k) => k.captioned),
    max,
  );
  const rest = spread(
    keys.filter((k) => !k.captioned),
    max - captioned.length,
  );
  const picked = [...captioned, ...rest].map(({ at, path }) => ({ at, path }));
  if (picked.length < max) {
    const have = new Set(picked.map((p) => p.path));
    picked.push(
      ...spread(
        frames.filter((f) => !have.has(f.path)),
        max - picked.length,
      ),
    );
  }
  return picked.sort((a, b) => a.at - b.at);
}

/** [n] items spread evenly over [items] (in their order), keeping the first and the last. */
function spread<T>(items: T[], n: number): T[] {
  if (n <= 0) return [];
  if (items.length <= n) return [...items];
  if (n === 1) return [items[Math.floor(items.length / 2)]];
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(items[Math.round((i * (items.length - 1)) / (n - 1))]);
  return out;
}
