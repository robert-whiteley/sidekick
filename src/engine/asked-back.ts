/**
 * A question the app asked back before a tool could run ("What time should the alarm ring?",
 * "Who do you mean?"), kept a few minutes so that the reply finishes that request. Before this the
 * question was only words in the chat: a tool's reply is no chat turn, so "8:30" after "What time
 * should the alarm ring?" was sorted as a request of its own and answered "8:30 is a time" (Pixel
 * 5, 22 Dec).
 *
 * Which tool, the arguments it had and which one was asked for are state, never read from the
 * reply. Whether the reply answers the question is the model's to say, in any language (the reply
 * pass every follow-up has); then the tool's own argument step reads the reply beside the question.
 * A reply that is about something else, or that gives nothing for what was asked, drops the
 * question and is sorted as usual. One question at a time, answered once, in memory only.
 * Tested in __tests__/asked-back-test.ts. Wired in assistant.ts.
 */
import { parseWhen, readUntil } from '@/memory/followup-logic';
import { marksIn, plainText } from '@/memory/moment-words';
import {
  ALARM_CANT_REPEAT_SO,
  ASK_EVENT_CLOCK,
  ASK_MOVE_TO,
  ASK_ALARM_DAYS,
  ASK_REMIND_TIME,
  ASK_REMIND_WHEN,
  ASK_REPEAT,
  ASK_REPEAT_DAY,
  ASK_ROUTINE_TIME,
  ASK_REMINDER_STOP,
  ASK_ROUTINE_STOP,
  ASK_WHAT,
  ASK_WHERE,
  ASK_WHERE_TO,
  ASK_WHICH,
  ASK_SEND_WHEN,
  ASK_WHO,
  askEventTime,
  CANT_REPEAT_SO,
  PLACE_ARGS,
  STAND_IN,
  TARGET_ARGS,
  WHO_ARGS,
} from './clarify-logic';
import { ASK_WHO_GETS } from './carried';
import { QUESTION_WINDOW_MS } from './pending-question';
import { repeatAnswered } from './repeat-parts-logic';
import { WHICH_DAY, INSTEAD } from './said-day';
import { dayAnswered, timeAnswered } from './spoken-when';
import { ASK_ALARM_TIME } from './tool-fit-logic';

type Args = Record<string, unknown>;

export type AskedBack = {
  tool: string;
  /** The arguments the call had. */
  args: Args;
  /** The request that was asked about, and the question. */
  question: string;
  ask: string;
  /** The argument the reply is to give. */
  field: string;
};

/** How the question for an event's start begins, whatever its title. */
const EVENT_WHEN = askEventTime('').split('"')[0];

/** The argument a question of [tool]'s asks for, or null when it is none of these questions. */
export function askedField(tool: string, ask: string): string | null {
  if (tool === 'alarm' && ask.includes(INSTEAD)) return 'instead';
  // A move's new day is its `to`; a draft still waits, so its reply is a change to it as any other.
  if (ask.endsWith(WHICH_DAY) && tool === 'move_event') return 'to';
  if (ask.endsWith(WHICH_DAY) && tool === 'draft') return null;
  if ((tool === 'event' && ask.startsWith(EVENT_WHEN)) || ask.endsWith(WHICH_DAY)) return 'day';
  // Also with why it is asked before it ("There is no event called …", clarify-logic.ts).
  if (ask.endsWith(ASK_WHICH)) return TARGET_ARGS[tool] ?? null;
  switch (ask) {
    case ASK_ALARM_TIME:
      return tool === 'alarm' ? 'time' : null;
    case ASK_WHO:
    case ASK_WHO_GETS:
      return WHO_ARGS[tool] ?? null;
    case ASK_SEND_WHEN:
      return tool === 'message' || tool === 'email' ? 'at' : null;
    case ASK_WHERE:
    case ASK_WHERE_TO:
      return PLACE_ARGS[tool] ?? null;
    case ASK_WHAT:
      return 'what';
    case ASK_REMIND_WHEN:
      return 'day';
    case ASK_REMIND_TIME:
    case ASK_ROUTINE_TIME:
    case ASK_EVENT_CLOCK:
      return 'clock';
    case ASK_REPEAT:
    case CANT_REPEAT_SO:
    case ASK_REPEAT_DAY:
      return 'repeat';
    case ASK_ALARM_DAYS:
    case ALARM_CANT_REPEAT_SO:
      return tool === 'alarm' ? 'days' : null;
    case ASK_REMINDER_STOP:
    case ASK_ROUTINE_STOP:
      return 'until';
    case ASK_MOVE_TO:
      return 'to';
    default:
      return null;
  }
}

let waiting: (AskedBack & { at: number }) | null = null;

export const askedBack = {
  /** The app has just asked [ask] for a call of [tool]; not one of its questions: nothing kept. */
  set(tool: string, args: Args, question: string, ask: string, now = Date.now()) {
    const field = askedField(tool, ask);
    waiting = field ? { tool, args, question, ask, field, at: now } : null;
  },
  /** The question waiting, dropped as it is taken; null when none is, or it is too old. */
  take(now = Date.now()): AskedBack | null {
    const w = waiting;
    waiting = null;
    return w && now - w.at <= QUESTION_WINDOW_MS ? w : null;
  },
  clear() {
    waiting = null;
  },
};

/** Whether [reply] is nothing but a clock time in digits ("8:30", "20 Uhr", "7"). */
export function onlyClock(reply: string): boolean {
  const t = plainText(reply).trim();
  if (/^\d{1,2}[.!]?$/.test(t)) return +t.replace(/\D/g, '') <= 24;
  if (/^([01]?\d|2[0-4])\s?[:.h]\s?[0-5]\d[.!]?$/.test(t)) return true;
  let rest = t;
  let clock = false;
  for (const m of marksIn(reply).reverse()) {
    if (m.kind !== 'clock' && m.kind !== 'period') return false;
    clock ||= m.kind === 'clock';
    rest = rest.slice(0, m.a) + rest.slice(m.b);
  }
  return clock && !/[\p{L}\p{N}]{3,}/u.test(rest);
}

/**
 * [reply] put to the question [w]: the call it finishes, or null when it is no answer to it.
 * [isReply]: the reply pass, asked with the request and the question as the exchange before.
 * [fill]: the tool's argument step on the reply, with that exchange beside it. What the first
 * request already gave stands; the reply gives what was asked for and anything it left out.
 */
export async function finishAsked(
  w: AskedBack,
  reply: string,
  o: {
    isReply: (previous: { q: string; a: string }) => Promise<boolean>;
    fill: (previous: { q: string; a: string }) => Promise<Args | null>;
    /** Whether the reply is a yes to [asked]. */
    agrees?: (asked: string) => Promise<boolean>;
  },
): Promise<{ args: Args; question: string; tool?: string } | null> {
  const previous = { q: w.question, a: w.ask };
  // A reminder for the day an alarm cannot be set for: its card, on a yes.
  if (w.field === 'instead') {
    if (!w.args.instead || !(await o.agrees?.(w.ask))) return null;
    const args = { what: String(w.args.label || 'Alarm'), when: String(w.args.instead) };
    return { tool: 'reminder', args, question: w.question };
  }
  const clock = w.field === 'time' || w.field === 'clock';
  if (!(clock && onlyClock(reply)) && !(await o.isReply(previous))) return null;
  const got = await o.fill(previous);
  if (w.field === 'clock' || w.field === 'repeat') {
    const args =
      got &&
      (w.tool === 'event'
        ? timeAnswered(w.args, got)
        : repeatAnswered(w.tool, w.field, w.args, got));
    return args ? { args, question: `${w.question}\n${reply}` } : null;
  }
  if (w.field === 'day') {
    const args = got && dayAnswered(w.args, got);
    return args ? { args, question: `${w.question}\n${reply}` } : null;
  }
  if (w.field === 'day') {
    const args = got && dayAnswered(w.args, got);
    return args ? { args, question: `${w.question}\n${reply}` } : null;
  }
  // A last day alone ("31 March") may be filled as the start: the reply itself is the end then.
  // So is a time to send at ("at half past six").
  const alone =
    (w.field === 'until' && readUntil(reply, new Date()) !== null) ||
    (w.field === 'at' && parseWhen(reply, new Date()))
      ? reply
      : undefined;
  let value = got?.[w.field] || alone;
  // The clock time said with a move's first day stays with the day given now.
  if (
    w.field === 'to' &&
    w.args.to &&
    typeof value === 'string' &&
    parseWhen(value, new Date())?.allDay
  )
    value = `${value} ${w.args.to}`;
  if (value === undefined || value === null || STAND_IN.test(String(value).trim())) return null;
  const { [w.field]: _asked, unsure: _open, ...kept } = w.args;
  const said = Object.fromEntries(
    Object.entries(kept).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );
  // The end is all a reply to that question gives: never a new start.
  const { unsure: _again, ...more } = (w.field === 'until' ? null : got) ?? {};
  return { args: { ...more, ...said, [w.field]: value }, question: `${w.question}\n${reply}` };
}
