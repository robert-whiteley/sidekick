/**
 * Routines by request (the routine tool): set one up, list them, or delete some. Setting one up
 * and deleting both wait for a card in the chat: the card says the schedule and the action (or
 * exactly which routines and how many), and nothing is saved or deleted until it is tapped. The
 * schedule is read by code (routines-logic.ts parseRoutine) from the words the model gave; which
 * routine a request means is the model's pick from the real list (data-answer.ts), never a guess
 * in code. Tested in __tests__/routines-tool-test.ts.
 */
import { Platform } from 'react-native';

import { screenLink } from '@/integrations/open-item';
import type { ItemLink, PlannedAction } from '@/integrations/types';

import { record } from './activity';
import { continueAfter } from './continue-request';
import { answerFromData, pickFromList, type Ask } from './data-answer';
import { notices } from './notices';
import { IPHONE } from './platform-text';
import {
  type ParseResult,
  type Routine,
  describeWhen,
  inReplyVoice,
  isSchedule,
  nextTime,
  parseRoutine,
  scheduleOf,
  type When,
} from './routines-logic';
import { reminderRequest } from '@/integrations/reminders-logic';
import { ASK_ROUTINE_STOP } from './clarify-logic';
import { parseReminderRequest, readUntil, untilText } from '@/memory/followup-logic';
import { parseRepeat } from '@/memory/repeat-logic';
import {
  addRoutine,
  deleteRoutine,
  exactRoutinesAllowed,
  listRoutines,
  postRoutineCard,
} from './routines-store';

type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const reply = (text: string, links?: ItemLink[]): Reply => ({ kind: 'reply', text, links });
const LINK = screenLink('Open routines', '/settings/routines');

const PLACE_NOTE =
  ' Location is not allowed for Sidekick yet, so this will not start until you allow it (Settings → Privacy).';

/** Location permission as the phone has it now (never asked for here). */
function locationAllowed(): boolean {
  try {
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { hasLocationPermission } =
      require('./location-track') as typeof import('./location-track');
    /* eslint-enable @typescript-eslint/no-require-imports */
    return hasLocationPermission();
  } catch {
    return true;
  }
}

export type RoutineCall = { do: string; when: string; instruction: string; until?: string };

/** [text] with [words] taken out where it says them (any case); unchanged when it does not. */
function withoutWords(text: string, words: string): string {
  if (!words) return text;
  const i = text.toLowerCase().indexOf(words.toLowerCase());
  return i < 0
    ? text
    : `${text.slice(0, i)} ${text.slice(i + words.length)}`.replace(/\s+/g, ' ').trim();
}

/**
 * The schedule and action of a routine to set up, from the argument step's when and instruction,
 * else the request. A repeat rule the routine reader does not read ("on the 1st of every month")
 * is read as a reminder's is (repeat-logic.ts) and its first time by the reminder reader.
 */
function readRoutine(when: string, instruction: string, question: string, now: Date): ParseResult {
  const action = instruction.trim();
  const byRepeat = (): ParseResult => {
    const rep = parseRepeat(when);
    if (!rep || !action) return null;
    const r = parseReminderRequest(reminderRequest(action, when), now);
    const sched = r?.repeat && r.dueAt != null ? scheduleOf(r.repeat, r.dueAt) : null;
    return sched ? { ok: true, when: sched, action } : null;
  };
  // A monthly rule first: the routine reader has no monthly schedule, so it would read the rest
  // of the words as something else.
  const rule = parseRepeat(when)?.repeat;
  if (rule && (rule === 'monthly' || rule.startsWith('monthly:'))) {
    const p = byRepeat();
    if (p) return p;
  }
  const words = `${when} ${instruction}`.trim();
  return (words ? parseRoutine(words, now) : null) ?? parseRoutine(question, now) ?? byRepeat();
}

/**
 * An end the argument step left in when ("every morning at 7 until the end of March", until
 * empty): the when words the schedule reader did not use, which came back in the action ahead of
 * the instruction. Taken as the end only when they read as a time after the first run; else null
 * and the routine is read as before, its card showing the action with those words.
 */
function endLeftInWhen(
  p: { when: When; action: string },
  a: RoutineCall,
  first: number | null,
  now: Date,
): number | null {
  const instruction = a.instruction.trim();
  if (first == null || p.when.type === 'once' || !instruction) return null;
  const left = withoutWords(p.action, instruction);
  if (!left || left === p.action.trim() || !a.when.toLowerCase().includes(left.toLowerCase()))
    return null;
  const end = readUntil(left, now);
  return end != null && end > first ? end : null;
}

/** One routine as the user knows it: "Weekdays at 08:00: tell me the weather (paused)". */
export function routineLine(r: Pick<Routine, 'when' | 'action' | 'paused'>, now = new Date()) {
  return `${describeWhen(r.when, now)}: ${r.action}${r.paused ? ' (paused)' : ''}`;
}

const count = (n: number) => (n === 1 ? '1 routine' : `${n} routines`);

/** The card before one is set up: the schedule and the action, as they will be saved. */
export function setUpCard(when: When, action: string, now = new Date()): string {
  return `Set up this routine? ${describeWhen(when, now)}: ${action}.`;
}

/**
 * The routine tool. [offRecord]: nothing is saved Off the record, so a new routine is not set
 * up (listing and deleting still work: they keep nothing new).
 */
export async function routineTool(
  a: RoutineCall,
  question: string,
  ask: Ask,
  now: Date,
  offRecord = false,
): Promise<PlannedAction> {
  // iPhone: an app can't wake itself to run the model, so there are no routines (ADR 0006).
  if (Platform.OS === 'ios') return reply(IPHONE.routines);
  const list = listRoutines();
  if (a.do === 'show') {
    if (!list.length)
      return reply(
        'You have no routines yet. Ask for one, e.g. “every day at 6pm, give me a recap of my day”.',
        [LINK],
      );
    const lines = list.map((r) => routineLine(r, now));
    const said = await answerFromData(
      ask,
      question,
      "The user's routines (instructions Sidekick carries out by itself, and when)",
      lines.join('\n'),
      now,
    );
    return reply(said ?? lines.join('\n'), [LINK]);
  }
  if (a.do === 'delete') {
    if (!list.length) return reply('You have no routines to delete.', [LINK]);
    const lines = list.map((r) => routineLine(r, now));
    const picked = await pickFromList(ask, question, "The user's routines", lines);
    const chosen = (picked ?? []).map((i) => list[i]);
    if (!chosen.length)
      return reply(`I couldn’t tell which one you mean. Your routines: ${lines.join('; ')}.`, [
        LINK,
      ]);
    const named = chosen.map((r) => `“${routineLine(r, now)}”`).join(', ');
    continueAfter({
      key: 'routines-delete',
      text: `Delete ${count(chosen.length)}: ${named}? This can’t be undone.`,
      label: chosen.length === 1 ? 'Delete' : `Delete ${chosen.length}`,
      approval: true,
      noRerun: true,
      byVoice: true,
      run: async () => {
        const ids = new Set(listRoutines().map((r) => r.id));
        const gone = chosen.filter((r) => ids.has(r.id));
        gone.forEach((r) => deleteRoutine(r.id));
        const text = gone.length
          ? `Deleted ${count(gone.length)}.`
          : 'Nothing was deleted: those routines were already gone.';
        record({
          tool: 'routine',
          kind: 'routine',
          app: 'Sidekick',
          item: chosen.map((r) => r.action).join(', '),
          open: null,
          status: gone.length ? 'done' : 'failed',
          note: text,
          by: 'sidekick',
        });
        notices.post({ key: `routines-deleted:${Date.now()}`, kind: 'info', text });
        return true;
      },
    });
    return reply(
      `That is ${count(chosen.length)}: ${named}. Tap Delete below to remove ${chosen.length === 1 ? 'it' : 'them'}.`,
      [LINK],
    );
  }
  // Setting one up (the default).
  if (offRecord)
    return reply(
      'Off the record nothing is saved, so I can’t set up a routine now. Leave Off the record and ask again.',
    );
  // An end ("until June"): read by the time reader; words it cannot read are asked about, never
  // left off a routine that was asked to stop. Its words are the end, never the start, so the
  // start is read without them.
  const untilWords = (a.until ?? '').trim();
  const until = untilWords ? readUntil(untilWords, now) : null;
  if (untilWords && until == null) return reply(ASK_ROUTINE_STOP);
  const p = readRoutine(
    withoutWords(a.when, untilWords),
    a.instruction,
    withoutWords(question, untilWords),
    now,
  );
  if (!p)
    return reply(
      'When should I do it, and what should I do? For example: “every weekday at 8am, tell me the weather”.',
    );
  if (!p.ok) return reply(p.reason);
  const first = isSchedule(p.when)
    ? nextTime({ when: p.when, lastRunAt: null, createdAt: now.getTime() }, now.getTime())
    : null;
  const leftEnd = untilWords ? null : endLeftInWhen(p, a, first, now);
  const action = leftEnd ? a.instruction.trim() : p.action;
  const end = until ?? leftEnd;
  // A one-off has nothing to end.
  const when: When = end != null && p.when.type !== 'once' ? { ...p.when, until: end } : p.when;
  if (end != null && first != null && first > end)
    return reply(
      `The end you gave (${untilText(end, now)}) comes before the first time (${describeWhen(p.when, now)}). When should it stop?`,
    );
  continueAfter({
    key: 'routine-add',
    text: setUpCard(when, action, now),
    label: 'Set up',
    noRerun: true,
    run: async () => {
      // A one-off time that passed while the card waited is not set up.
      const at = Date.now();
      const r =
        when.type === 'once' && when.at <= at
          ? ({ ok: false, reason: 'That time has already passed.' } as const)
          : addRoutine(question.trim(), when, action, at);
      record({
        tool: 'routine',
        kind: 'routine',
        app: 'Sidekick',
        item: question,
        open: 'href:/settings/routines',
        status: r.ok ? 'done' : 'failed',
        note: r.ok ? `${describeWhen(when)}: ${action}` : r.reason,
        by: 'sidekick',
      });
      if (r.ok) postRoutineCard(r.routine.id);
      else notices.post({ key: `routine-failed:${at}`, kind: 'info', text: r.reason });
      return true;
    },
  });
  // A place is only noticed with location allowed: say so rather than asking for it now.
  const where = when.type === 'place' && !locationAllowed() ? PLACE_NOTE : '';
  // Without "Alarms & reminders" Android delays the alarm; the card after setting up offers it.
  const late =
    isSchedule(when) && !exactRoutinesAllowed()
      ? ' With the app closed it may run a few minutes late until you allow on-time alarms.'
      : '';
  return reply(
    `${describeWhen(when, now)}, I’ll ${inReplyVoice(action)}. Tap Set up below to start it.${late}${where}`,
  );
}
