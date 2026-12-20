/**
 * Health data, read-only (health.ts reads it: Health Connect on Android, HealthKit on iPhone).
 * The pure part: which days a request covers, and the raw numbers written out as plain lines
 * for the model, which words the answer. Sums and averages are worked out here (the model is
 * not asked to add); nothing is judged ("a good night") in code.
 *
 * Tested in __tests__/health-test.ts.
 */
import { parseTimeRangeRules } from '@/memory/time-range';

import { parseSpan } from './calendar-logic';

export const HEALTH_KINDS = ['steps', 'distance', 'sleep', 'heart_rate', 'workouts'] as const;
export type HealthKind = (typeof HEALTH_KINDS)[number];

export const KIND_WORDS: Record<HealthKind, string> = {
  steps: 'steps',
  distance: 'walking and running distance',
  sleep: 'sleep',
  heart_rate: 'heart rate',
  workouts: 'workouts',
};

/** What the native side returns (Health.kt, Health.swift). */
export type HealthRaw = {
  days?: {
    at: number;
    steps?: number;
    metres?: number;
    avg?: number;
    min?: number;
    max?: number;
  }[];
  /** Sleep nights (Health Connect) and workouts. */
  sessions?: {
    start: number;
    end: number;
    type?: string;
    title?: string;
    stages?: Record<string, number>;
  }[];
  /** Sleep as HealthKit keeps it: one piece per stage. */
  segments?: { start: number; end: number; stage: string }[];
};

export type HealthSpan = { from: number; to: number; label: string };

const DAY = 86_400_000;
const dayStart = (ms: number) => {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/**
 * The time the words mean, never past now: "today", "yesterday", "this week" (Monday until
 * now), "last week", "the last 7 days", a day. No words, or none that name a time: today.
 */
export function healthSpan(when: string, now: Date): HealthSpan {
  const t = now.getTime();
  const today: HealthSpan = { from: dayStart(t), to: t, label: 'today' };
  const words = when.trim();
  if (!words) return today;
  const s = ` ${words
    .toLowerCase()
    .replace(/[,.?!]/g, ' ')
    .replace(/\s+/g, ' ')} `;
  const sinceMonday = (now.getDay() + 6) % 7;
  const monday = dayStart(t) - sinceMonday * DAY;
  // A week or month asked on its first day holds only today: the stretch just lived through is
  // meant (as time-range.ts reads it), so it reads as the last 7 days or the last month.
  if (/ (this|the) week /.test(s))
    return sinceMonday === 0
      ? { from: dayStart(t) - 7 * DAY, to: t, label: 'the last 7 days' }
      : { from: dayStart(monday), to: t, label: 'this week' };
  if (/ this month /.test(s))
    return now.getDate() === 1
      ? {
          from: new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(),
          to: t,
          label: 'the last month',
        }
      : {
          from: new Date(now.getFullYear(), now.getMonth(), 1).getTime(),
          to: t,
          label: 'this month',
        };
  if (/ (last night|tonight) /.test(s)) return { ...today, label: 'last night' };
  const past = parseTimeRangeRules(words, now);
  if (past && past.from < t)
    return { from: past.from, to: Math.min(past.to, t), label: past.label };
  const day = parseSpan(words, now);
  if (day && day.from < t) return { from: day.from, to: Math.min(day.to, t), label: day.label };
  return today;
}

/**
 * The time actually read: a night's sleep belongs to the day it ends on, so sleep is read from
 * noon the day before.
 */
export function readWindow(kind: HealthKind, span: HealthSpan): { from: number; to: number } {
  return kind === 'sleep'
    ? { from: span.from - DAY / 2, to: span.to }
    : { from: span.from, to: span.to };
}

const two = (n: number) => String(n).padStart(2, '0');
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function dateText(ms: number): string {
  const d = new Date(ms);
  return `${WEEKDAYS[d.getDay()]} ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
const clock = (ms: number) => {
  const d = new Date(ms);
  return `${two(d.getHours())}:${two(d.getMinutes())}`;
};
export function hoursMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
const km = (metres: number) => `${(metres / 1000).toFixed(2)} km`;
const whole = (n: number) => Math.round(n).toLocaleString('en-US');

type Night = { start: number; end: number; stages: Record<string, number> };

/** HealthKit's stage pieces as nights: pieces less than an hour apart are one night. */
export function nightsFromSegments(segments: NonNullable<HealthRaw['segments']>): Night[] {
  const sorted = [...segments].filter((x) => x.end > x.start).sort((a, b) => a.start - b.start);
  const nights: Night[] = [];
  for (const seg of sorted) {
    let n = nights.at(-1);
    if (!n || seg.start - n.end > 3_600_000) {
      n = { start: seg.start, end: seg.end, stages: {} };
      nights.push(n);
    }
    n.end = Math.max(n.end, seg.end);
    n.stages[seg.stage] = (n.stages[seg.stage] ?? 0) + (seg.end - seg.start) / 60_000;
  }
  return nights;
}

const NOT_ASLEEP = new Set(['awake', 'in bed']);

/** Minutes asleep: the sleep stages when there are any, else the whole time in bed. */
export function asleepMinutes(n: Night): number {
  const stages = Object.entries(n.stages).filter(([k]) => !NOT_ASLEEP.has(k));
  if (stages.length) return stages.reduce((sum, [, m]) => sum + m, 0);
  return (n.end - n.start) / 60_000 - (n.stages.awake ?? 0);
}

function nightLine(n: Night): string {
  const stages = Object.entries(n.stages)
    .filter(([k, m]) => k !== 'in bed' && m >= 1)
    .map(([k, m]) => `${k} ${hoursMinutes(m)}`);
  return `Night ending ${dateText(n.end)}: asleep ${hoursMinutes(asleepMinutes(n))}, from ${clock(n.start)} to ${clock(n.end)}${stages.length ? ` (${stages.join(', ')})` : ''}`;
}

/** The raw numbers as plain lines; empty when there is no data for the time. */
export function healthLines(kind: HealthKind, raw: HealthRaw, span: HealthSpan): string[] {
  const days = (raw.days ?? []).filter((d) => d.at >= dayStart(span.from) && d.at < span.to);
  switch (kind) {
    case 'steps': {
      const rows = days.filter((d) => typeof d.steps === 'number');
      const lines = rows.map((d) => `${dateText(d.at)}: ${whole(d.steps!)} steps`);
      if (rows.length > 1) {
        const total = rows.reduce((s, d) => s + d.steps!, 0);
        lines.push(
          `Total: ${whole(total)} steps over ${rows.length} days (average ${whole(total / rows.length)} a day)`,
        );
      }
      return lines;
    }
    case 'distance': {
      const rows = days.filter((d) => typeof d.metres === 'number');
      const lines = rows.map((d) => `${dateText(d.at)}: ${km(d.metres!)}`);
      if (rows.length > 1) {
        const total = rows.reduce((s, d) => s + d.metres!, 0);
        lines.push(
          `Total: ${km(total)} over ${rows.length} days (average ${km(total / rows.length)} a day)`,
        );
      }
      return lines;
    }
    case 'heart_rate':
      return days
        .filter((d) => typeof d.avg === 'number')
        .map(
          (d) =>
            `${dateText(d.at)}: average ${whole(d.avg!)} bpm${typeof d.min === 'number' ? `, lowest ${whole(d.min)}` : ''}${typeof d.max === 'number' ? `, highest ${whole(d.max)}` : ''}`,
        );
    case 'sleep': {
      const nights: Night[] = raw.segments
        ? nightsFromSegments(raw.segments)
        : (raw.sessions ?? []).map((s) => ({ start: s.start, end: s.end, stages: s.stages ?? {} }));
      // A night counts for the day it ends on.
      const rows = nights.filter((n) => n.end > span.from && n.end <= span.to + DAY / 2);
      const lines = rows.map(nightLine);
      if (rows.length > 1) {
        const total = rows.reduce((s, n) => s + asleepMinutes(n), 0);
        lines.push(
          `Average asleep: ${hoursMinutes(total / rows.length)} a night over ${rows.length} nights`,
        );
      }
      return lines;
    }
    case 'workouts':
      return (raw.sessions ?? [])
        .filter((s) => s.start >= span.from && s.start < span.to)
        .map(
          (s) =>
            `${dateText(s.start)} ${clock(s.start)}: ${s.title ? `${s.title} (${s.type ?? 'workout'})` : (s.type ?? 'workout')}, ${hoursMinutes((s.end - s.start) / 60_000)}`,
        );
  }
}

/** The phone's own step counter can answer for today or yesterday when there is no health data. */
export function counterDay(span: HealthSpan, now: Date): 'today' | 'yesterday' | null {
  const today = dayStart(now.getTime());
  if (span.from >= today) return 'today';
  if (span.from === today - DAY && span.to <= today) return 'yesterday';
  // DST days are not exactly 24 hours long.
  if (dayStart(span.from) === dayStart(today - DAY / 2) && span.to <= today) return 'yesterday';
  return null;
}

/** Nothing recorded: said with where such data comes from (the phone itself only counts steps). */
export function noDataText(kind: HealthKind, span: HealthSpan, store: string): string {
  const from =
    kind === 'steps' || kind === 'distance'
      ? ''
      : ` ${KIND_WORDS[kind].replace(/^./, (c) => c.toUpperCase())} is recorded by a watch, band or another app that saves to ${store}; the phone alone does not record it.`;
  return `${store} has no ${KIND_WORDS[kind]} data for ${span.label}.${from}`;
}

/** The card that asks before the system's own permission screen: what is read and what happens to it. */
export function allowText(kind: HealthKind, store: string): string {
  return `To answer, Sidekick reads your ${KIND_WORDS[kind]} from ${store}. It is read on this phone when you ask, used for the answer, and not stored as health data or sent anywhere.`;
}
