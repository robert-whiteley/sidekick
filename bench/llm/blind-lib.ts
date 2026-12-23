/**
 * Pure helpers of the blind round's runner (blind.ts); tested in __tests__/blind-lib-test.ts.
 */
import { parkedUnknownRows } from '@/engine/parked-rows';
import { platformText } from '@/engine/platform-text';
import { ONLINE_ONCE_OFFER } from '@/engine/online-queue-logic';
import { emptyRecapText, spanLabel } from '@/memory/recap-logic';
import { WEATHER_NEEDS_ONLINE } from '@/web/weather-logic';

/**
 * The clock of a round: 10:00 on the day the round is named for (`YYYY-MM-DD`, or
 * `YYYY-MM-DD-2` for a second one), so a question about the date is answered with the day the
 * cases were written, not a day fixed in the bench; [fallback] for any other name.
 * The runner's replies are kept by prompt, so the clock never moves within a run.
 */
export function roundClock(round: string, fallback: Date): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:-\d+)?$/.exec(round);
  if (!m) return fallback;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 10, 0);
  return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? fallback : d;
}

/**
 * What the transcript holds for a turn that went to a tool: the bench has no phone, so the tool is
 * not run and its result line is not made up. Said as such, so a judge never reads it as the
 * app's own reply (a bare "Done." was read as an acknowledgement with no result).
 */
export const simulatedReply = (tool: string) =>
  `(simulated: ${tool} would run on the phone; this bench does not run it, so no result line is written)`;

/** What the runner records of a turn (the parts of a request in several are turns of their own). */
export type PartLike = { route: string; reply: string; simulated?: boolean };

/**
 * One turn that held several things, from the records of its parts: the route lists each part's,
 * the reply is each part's in order, and the chat's text (what later turns see as the answer)
 * holds each part's own words, a tool's as the app's plain "Done." since the tool did not run.
 */
export function joinParts<T extends PartLike>(
  parts: T[],
): { route: string; reply: string; text: string; simulated: boolean } {
  return {
    route: `several: ${parts.map((p) => p.route).join(', ')}`,
    reply: parts.map((p) => p.reply).join('\n'),
    text: parts.map((p) => (p.simulated ? 'Done.' : p.reply)).join('\n'),
    simulated: parts.some((p) => p.simulated),
  };
}

/**
 * What a stand-in phone holds for the read tools whose answer is the person's own data (the
 * runner has no phone, and a "simulated" line gave the judge no value to see: f-001). The reply
 * is then written by the app's own answer prompt from these rows, as it is from a real reading.
 * The rows are made up for the bench and say so; a tool not listed stays simulated.
 */
export const STAND_IN_READS: Record<string, string> = {
  phone_info:
    '(stand-in phone) Battery: 63%, not charging. Storage: 21.4 GB free of 64 GB. Wi-Fi: on.\n',
  calendar:
    '(stand-in phone) Today: 09:30 Dentist; 14:00 Call with the landlord. Tomorrow: nothing.\n',
  health:
    '(stand-in phone) Steps today: 4,210. Sleep last night: 6 h 40 min. Resting heart rate: 62 bpm.\n',
  calls: '(stand-in phone) Missed calls: Mum at 18:02 yesterday; unknown number at 08:15 today.\n',
};

export const standInRead = (tool: string): string | null => STAND_IN_READS[tool] ?? null;

/**
 * Where the car is, on the runner's phone: nothing was told and no spot was marked (a fresh
 * install), so after the card the app answers from its rows for that (tools.ts, parked-rows.ts
 * parkedUnknownRows), with the Android line for why there is none. A bare card left waiting was
 * the runner, not what the phone shows after Allow (f-005). Null for any other location question.
 */
export function standInParked(tool: string, args: Record<string, unknown> | undefined) {
  return tool === 'location' && args?.question === 'parked'
    ? parkedUnknownRows(platformText('parkingUnknown', {}, 'android'))
    : null;
}

/**
 * The forecast on the runner's phone. The app has one (MET Norway) once Online lookup allows it,
 * and with Online off (the runner's state, as for lookups) it offers "just this once" on the spot;
 * a reply that only said there is no forecast source was the runner, not the app (f-019). So the
 * turn shows the app's own line and card, the tap on "just this once", then the forecast answered
 * from these rows by the app's answer prompt, as a read is. Made up and labelled as a stand-in;
 * the days follow the round's clock.
 */
export function standInForecast(
  now: Date,
  /** The town the call names: the app finds it (location.ts findTown) and the forecast is for it. */
  place = '',
  /** The request: a place it does not hold was not named by the person (the call's "here"). */
  question = '',
): { card: string; rows: string } {
  // A town named: the rows said "for where the phone is" all the same, and the answer was "I do
  // not have a forecast for <town>" (f-019).
  const named = place.trim();
  const where =
    named && question.toLowerCase().includes(named.toLowerCase()) ? named : 'where the phone is';
  const day = (n: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + n).toLocaleDateString('en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  return {
    card: `${WEATHER_NEEDS_ONLINE} ${ONLINE_ONCE_OFFER}\n(Just this once.)`,
    rows:
      `(stand-in forecast, MET Norway, for ${where}) Today, ${day(0)}: cloudy, light rain from 15:00, 8 to 11°C, wind 20 km/h. ` +
      `${day(1)}: dry, sunny spells, 6 to 12°C, wind 10 km/h. ` +
      `${day(2)}: showers all day, 7 to 10°C, wind 25 km/h, gusts 45 km/h. ` +
      `${day(3)}: cloudy, dry, 5 to 9°C. Further ahead: no forecast yet.\n`,
  };
}

/**
 * The recap on the runner's phone: nothing is kept there (a fresh install), so the answer is the
 * app's own for a span with nothing in it (recap-logic.ts emptyRecapText), for the span the
 * arguments name (a time range, a topic) or the last hours when none is named.
 */
export function emptyStoreRecap(args: Record<string, unknown> | undefined, now: Date): string {
  const from = typeof args?.from === 'number' ? args.from : undefined;
  const to = typeof args?.to === 'number' ? args.to : now.getTime();
  const topic = typeof args?.topic === 'string' && args.topic.trim() ? args.topic.trim() : '';
  const label =
    from !== undefined && from < to
      ? spanLabel(from, to, now.getTime())
      : topic
        ? 'the last twelve hours'
        : 'today';
  return emptyRecapText(
    label,
    topic ? ` about ${topic}` : '',
    null,
    now.getTime(),
    from !== undefined && from < to ? { from, to } : undefined,
  );
}

/** What a made-up case of our own (situations.json) must come to; the regexes are the bench's. */
export type Want = {
  /** The route some part of the turn takes. */
  route?: string;
  /** Each is in the reply (the whole turn's, or the matching part's when [route] names one). */
  say?: string[];
  /** None is in it. */
  never?: string[];
  /** A route no part of the turn takes. */
  none?: string;
  /** A week of plans: its card, scored by the reminders on it. */
  week?: {
    /** What must be done and by when: the words, the day of the month, the hour it is needed. */
    errands: [string, number, number][];
    /** What there is only to turn up for: the words, the day, the hour and minute it starts. */
    events: [string, number, number, number][];
    /** What needs no reminder at all. */
    useless: string[];
  };
};

type Reminder = { title: string; dueAt: number; allDay: boolean };
export type WeekScore = { errands: number; of: number; useless: string[]; wrong: string[] };

/**
 * A week's card against what its message says: an errand counts when a reminder names it before
 * it is needed (from the morning of the day before, or its own day when it has no hour); a
 * reminder for nothing useful, and one that comes after its thing or at a time the message does
 * not give it, are faults.
 */
export function scoreWeek(week: NonNullable<Want['week']>, card: Reminder[]): WeekScore {
  const is = (re: string, r: Reminder) => new RegExp(re, 'iu').test(r.title);
  const useless = card.filter((r) => week.useless.some((re) => is(re, r)));
  const early = (r: Reminder, day: number, hour: number) => {
    const d = new Date(r.dueAt);
    const need = new Date(d.getFullYear(), d.getMonth(), day, hour).getTime();
    const from = new Date(d.getFullYear(), d.getMonth(), day - 1, 8).getTime();
    return r.dueAt >= from && r.dueAt < need;
  };
  const got = week.errands.filter(([re, day, hour]) =>
    card.some((r) => is(re, r) && early(r, day, hour)),
  );
  const wrong = card.filter((r) => {
    if (useless.includes(r)) return false;
    const e = week.errands.filter(([re]) => is(re, r));
    if (e.length) return !e.some(([, day, hour]) => early(r, day, hour));
    const v = week.events.filter(([re]) => is(re, r));
    const d = new Date(r.dueAt);
    return !v.some(
      ([, day, h, m]) =>
        (d.getDate() === day && d.getHours() === h && d.getMinutes() === m) || early(r, day, h),
    );
  });
  const said = (r: Reminder) => `${r.title} @ ${new Date(r.dueAt).toString().slice(0, 21)}`;
  return {
    errands: got.length,
    of: week.errands.length,
    useless: useless.map(said),
    wrong: wrong.map(said),
  };
}

type Scored = {
  id: string;
  turns: (PartLike & { reminders?: Reminder[]; parts?: PartLike[]; action?: unknown })[];
};

/** The score line of our own cases, a count for each kind, with every case's outcome in the log. */
export function situationScore(
  cases: { id: string; category: string; turns: string[]; want?: Want }[],
  records: Scored[],
): { line: string; result: unknown } {
  const kinds = new Map<string, [number, number]>();
  // The held-back weeks (written before the last fixes and never used to make one) apart.
  const totals = [0, 1].map(() => ({ errands: 0, of: 0, useless: 0, wrong: 0 }));
  const log: string[] = [];
  for (const [n, c] of cases.entries()) {
    const want = c.want;
    const turn = records[n]?.turns.at(-1);
    if (!want) continue;
    let ok = !!turn;
    let note = '';
    if (want.week) {
      const s = scoreWeek(want.week, turn?.reminders ?? []);
      const week = totals[+c.category.startsWith('held back')];
      week.errands += s.errands;
      week.of += s.of;
      week.useless += s.useless.length;
      week.wrong += s.wrong.length;
      ok = ok && s.errands === s.of && !s.useless.length && !s.wrong.length;
      const all = (turn?.reminders ?? []).map(
        (r) => `${r.title} @ ${new Date(r.dueAt).toString().slice(0, 21)}`,
      );
      note = `errands ${s.errands}/${s.of}; useless ${JSON.stringify(s.useless)}; wrong ${JSON.stringify(s.wrong)}; card ${JSON.stringify(all)}`;
    } else if (turn) {
      const parts = turn.parts ?? [turn];
      const at = want.route
        ? parts.filter((p) => new RegExp(want.route!, 'u').test(p.route))
        : parts;
      const text = at.map((p) => p.reply).join('\n');
      const has = (re: string) => new RegExp(re, 'iu').test(text);
      ok =
        at.length > 0 &&
        !(want.none && parts.some((p) => new RegExp(want.none!, 'u').test(p.route))) &&
        (want.say ?? []).every(has) &&
        !(want.never ?? []).some(has);
    }
    const k = kinds.get(c.category) ?? [0, 0];
    kinds.set(c.category, [k[0] + +ok, k[1] + 1]);
    log.push(
      `${ok ? 'ok  ' : 'MISS'} ${c.id} | ${turn?.route ?? 'none'} | ${note} | ${JSON.stringify(turn?.parts?.map((p) => (p as { action?: unknown }).action) ?? turn?.action ?? null)} | ${JSON.stringify((turn?.reply ?? '').slice(0, 1500))}`,
    );
  }
  const line =
    `situations: ${[...kinds].map(([k, [a, b]]) => `${k} ${a}/${b}`).join(', ')}` +
    totals
      .map((w, held) =>
        w.of
          ? `; on the ${held ? 'held-back ' : ''}weeks' cards: errands ${w.errands}/${w.of}, useless ${w.useless}, wrong time or thing ${w.wrong}`
          : '',
      )
      .join('');
  return { line, result: { cases: records, log } };
}
