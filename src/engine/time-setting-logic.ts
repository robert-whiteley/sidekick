/**
 * A request to set one of Sidekick's own times ("Set my working hours to start at 8:30") that the
 * time in it pulled to a reminder, an alarm, a routine or an event (emulator, 23 Dec: a reminder,
 * then "I didn't do that"). Looked at only when the request holds the name of a setting that is a
 * time, as Settings shows it in any of the app's languages; then one letter says whether it is
 * that setting, its start or its end, or something else, such as a reminder about work.
 * Pure but for the model call it is given; tested in __tests__/time-setting-test.ts.
 */

import { hourIn, marksIn, ownHalf } from '@/memory/moment-words';
import { REGISTRY, type SettingDef, settingById, settingsNamedIn } from './settings-registry';

/** The picks a time in the words pulls to. */
export const TIME_PULLED: ReadonlySet<string> = new Set([
  'reminder',
  'alarm',
  'routine',
  'event',
  'calendar',
]);

/** The settings that are a time and are named in [question], or whose switch is (at most four). */
export function timeSettingsIn(question: string, iphone = false): SettingDef[] {
  const named = new Set(settingsNamedIn(question));
  return REGISTRY.filter(
    (d) =>
      d.type === 'time' &&
      !(d.android && iphone) &&
      (named.has(d.id) || named.has(d.id.replace(/_(start|end)$/, ''))),
  ).slice(0, 4);
}

export const TIME_SETTING_SYSTEM =
  'You do not answer requests. You only say what a request to a phone assistant asks for, with ' +
  'one letter. The request may be in any language.';

export const TIME_SETTING_TOKENS = 2;

export function timeSettingPrompt(question: string, defs: readonly SettingDef[]): string {
  const letter = (i: number) => String.fromCharCode(65 + i);
  return (
    `Request: ${JSON.stringify(question.slice(0, 300))}\n` +
    'What does it ask for?\n' +
    defs
      .map((d, i) => `${letter(i)}: to change the assistant’s setting “${d.name}”: ${d.desc}\n`)
      .join('') +
    `${letter(defs.length)}: anything else: a reminder, an alarm, a calendar event, something to do\n` +
    'The letter:'
  );
}

/** The setting the letter names; null for anything else, or no clear letter. */
export function parseTimeSetting(reply: string, defs: readonly SettingDef[]): SettingDef | null {
  const m = /^[\s"'`*([]*([A-E])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? (defs[m[1].toUpperCase().charCodeAt(0) - 65] ?? null) : null;
}

/**
 * The settings call for [d]: with the one clock time the request writes in digits when it can be
 * read one way, else null and the argument step reads it. The end of a working day under 12 with
 * no half of the day said is the afternoon's.
 */
export function timeSettingArgs(d: SettingDef, question: string): Record<string, unknown> | null {
  const clocks = marksIn(question).flatMap((m) => (m.kind === 'clock' ? [m.clock] : []));
  if (clocks.length !== 1) return null;
  const c = clocks[0];
  const half = ownHalf(c) ?? (d.id === 'work_hours_end' && c.h < 12 ? 'pm' : null);
  if (!half && d.id !== 'work_hours_start') return null;
  const h = half ? hourIn(c, half) : c.h;
  const two = (n: number) => String(n).padStart(2, '0');
  return { do: 'set', setting: d.id, value: `${two(h)}:${two(c.m)}` };
}

/** The switch a start or an end belongs to ("Working hours" for its start), when there is one. */
export const switchOfTime = (d: SettingDef): SettingDef | undefined => {
  const s = d.type === 'time' ? settingById(d.id.replace(/_(start|end)$/, '')) : undefined;
  return s?.type === 'boolean' ? s : undefined;
};
