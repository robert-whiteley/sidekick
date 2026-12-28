/**
 * The argument step for the one tool the sorter chose (decide.ts): the model fills the tool's
 * arguments, they are checked against its schema, asked once more with the reason when refused,
 * and repaired where code can settle them (tools-logic.ts repairArgs). Pure but for the model call
 * it is given, so the app (tools.ts fillTool) and the blind round's runner (bench/llm/blind.ts)
 * run the same step: the runner once kept a copy without the repairs, and a fix to them never
 * reached the round (blind round 14 Dec, f-002 and f-016 open after their fixes).
 */
import {
  DAY_CHOICE_SYSTEM,
  DAY_NOT_CHOSEN,
  dayChoicePrompt,
  dayNotChosen,
  parseDayChoice,
  NOW_COPIED_ERROR,
  nowCopied,
  mayListThings,
  parseThings,
  STAND_IN_ERROR,
  THINGS_SYSTEM,
  thingsPrompt,
  TITLE_ERROR,
  titleNotThings,
  unknownWhoReason,
  timeUnread,
  UNTIL_ERROR,
  WHEN_ERROR,
  WHO_ARGS,
  repeatOutOfWhen,
  withAskedRepeat,
  withoutUnsaidRepeat,
} from './clarify-logic';
import { namesTime } from './look-now-logic';
import { HALF_SYSTEM, halfPrompt, isLongInput, parseHalf } from './long-input';
import {
  englishMisses,
  hourSaidAsLength,
  neutralWhen,
  saidDayFor,
  saidWhen,
  type HalfPass,
} from './when-neutral-logic';
import { namedDays, parseReminderRequest, parseWhen } from '@/memory/followup-logic';
import { momentsIn } from '@/memory/moment-words';
import { parseDays } from '@/integrations/alarm-logic';
import {
  alarmAtOdds,
  CLOCK_AT_ODDS,
  settledClock,
  withAlarmHalf,
  withoutClock,
} from './clock-half-logic';
import { settledSend, wholeName } from './send-when';
import { fromNow } from './from-now';
import { settledRepeat } from './repeat-parts-logic';
import { settledEnd } from './repeat-end-logic';
import { settledAlarmDay, settledDay } from './said-day';
import { movedCard, needsMove, onlySaid, settledMoveDay } from './move-day';
import { handedTo, settledCarried, textKey } from './carried';
import {
  ASK_WHICH,
  HOLD_SYSTEM,
  HOLD_TOKENS,
  holdPrompt,
  parseHold,
  mayBeSnooze,
  namesAnApp,
  type Notifying,
  type ScopeNote,
  settledNotifications,
} from './notification-scope-logic';
import {
  asksEvents,
  FREE_SYSTEM,
  FREE_TOKENS,
  freePrompt,
  noHours,
  parseFree,
  parsePart,
  PART_SYSTEM,
  partPrompt,
} from './free-ask-logic';
import { moveTime } from './move-time-logic';
import {
  mayBeNaming,
  NAMING_FILLED,
  NAMING_SYSTEM,
  NAMING_TOKENS,
  namingPrompt,
  parseNaming,
} from './naming-pick-logic';
import { CALLER_FILLED, callerArgs, mayBeCallerCall, readCaller } from './caller-pick-logic';
import { isSwitch, readState, readStateTwice, settledChange } from './phone-state-logic';
import { parseRepeat } from '@/memory/repeat-logic';
import { parseSteps, PHONE_HELP, STEPS_SYSTEM, STEPS_TOKENS, stepsPrompt } from './steps-logic';
import { settledSetting, settledWhose, strayDelete } from './setting-fill-logic';
import { whoInChat, whoNamed } from './who-named';
import { settledWhen } from './spoken-when';
import { settledStoragePart } from './storage-part-logic';
import { settingNamedIn } from './settings-registry';
import { withoutSpecWords } from './spec-words';
import { isWholeInstruction, WHOLE_TEXT_ERROR } from '@/integrations/translate';
import {
  fillAsk,
  fillRetryPrompt,
  fillTokens,
  parseFillReply,
  partialArgs,
  repairArgs,
  ROUTER_SYSTEM,
  splitSharedContact,
  toolByName,
  TO_USER,
  unreadWhen,
  validateCall,
  withFirstArgs,
  freeAsk,
} from './tools-logic';

/** The tools whose `when` is one time: a reminder, a to-do, a calendar event. */
const TIMED_TOOLS: ReadonlySet<string> = new Set(['reminder', 'todo_list', 'event']);

/** The half-of-day pass a list's reminders use, for an hour a when leaves open. */
const HALF_PASS: HalfPass = { system: HALF_SYSTEM, prompt: halfPrompt, parse: parseHalf };

export type FillAsk = (
  prompt: string,
  system: string,
  maxTokens: number,
  onText?: (full: string) => void,
) => Promise<string>;

export type ToolPick = {
  offered: string[];
  tool: string | null;
  args: Record<string, unknown>;
  error?: string;
  /** The model's last reply, when it declined or the call was refused (for benches). */
  reply?: string;
  /** Why the arguments were asked for a second time ([retryLabel]); absent when they were not. */
  retry?: string;
  /**
   * Another tool's call, settled by a reading of the request itself (caller-pick-logic.ts): it
   * takes the pick's place, and the pick's own check is not asked for it (assistant.ts).
   */
  settled?: true;
  ms: number;
};

/**
 * Why an argument pass was run a second time, for the log: the kind of refusal and the tool's
 * own argument name, never a word of the request or of the reply. A second pass is 3.5 s or more
 * on a Pixel 5, and the log did not say what it was for (21 Dec: "Wake me at 7" took 12.1 s with
 * two `pass=arguments` lines and no reason).
 */
export function retryLabel(error: string, argNames: string[]): string {
  if (error === 'unparsed') return 'unparsed';
  if (error === NOW_COPIED_ERROR) return 'clock copied';
  if (error === STAND_IN_ERROR) return 'stand-in';
  if (error === WHEN_ERROR) return 'when unread';
  if (error === UNTIL_ERROR) return 'until unread';
  if (error === WHOLE_TEXT_ERROR) return 'whole text';
  if (error === TITLE_ERROR) return 'title not things';
  if (error.startsWith(DAY_NOT_CHOSEN)) return 'day not chosen';
  const name = argNames.find((n) => error.startsWith(`${n} `));
  if (!name) return 'refused';
  // The reason's first words only: what follows a colon is help for the model.
  const kind = error
    .slice(name.length + 1)
    .split(':')[0]
    .slice(0, 30);
  return `${name} ${kind.startsWith('not one of') ? 'not a choice' : kind}`;
}

/**
 * [args] of the camera's look without time words that are only the prompt's own clock, when the
 * request names no time in any language: nothing to ask again, as [withoutCopiedDay]. The second
 * pass was half of a 34 s argument step (Pixel 5, 27 Dec: "asked again: clock copied").
 */
export function withoutCopiedWhen(
  args: Record<string, unknown>,
  copied: string[],
  question: string,
  now: Date,
): Record<string, unknown> | null {
  if (copied.length !== 1 || copied[0] !== 'when' || namesTime(question, now)) return null;
  return Object.fromEntries(Object.entries(args).filter(([k]) => k !== 'when'));
}

/**
 * [args] without a repeat day that is only the prompt's own clock, when the request names no day
 * at all: nothing to ask again, the day is left out. Asking again could only get the same call
 * without the day, for one more whole argument pass (3.5 s and more on a Pixel 5). A copied
 * time, or a day when the request does name days, is still asked again: there the request has
 * the right value to write. Null: nothing to drop this way.
 */
export function withoutCopiedDay(
  args: Record<string, unknown>,
  copied: string[],
  question: string,
): Record<string, unknown> | null {
  if (copied.length !== 1 || copied[0] !== 'days' || parseDays(question).length) return null;
  return Object.fromEntries(Object.entries(args).filter(([k]) => k !== 'days'));
}

export type FillContext = {
  /** The whole request this is one part of, as the person wrote it (tools-logic.ts fillAsk). */
  whole?: string;
  now?: Date;
  /** The model call (tools.ts: the phone's model; the blind round's runner: its replies). */
  ask: FillAsk;
  /** How many of the phone's contacts have this name (a message's shared contact); none by default. */
  contacts?: (name: string) => Promise<number>;
  /**
   * Called with the arguments written so far as the reply streams in (whole values only), so a
   * card can fill in as they come (approvals.ts postDraftCard).
   */
  onArgs?: (known: Record<string, unknown>) => void;
  previous?: { q: string; a: string };
  /** The draft a change is for is a calendar event: its new day and time are read as a move's. */
  eventCard?: boolean;
  /** What the chat dealt with lately (referents-logic.ts), for "that" and "it". */
  recent?: string;
  /**
   * The contact the chat was just about (their number asked, a message to them), newest first:
   * a recipient that is no contact is asked for once more with this name (unknownWhoReason).
   */
  people?: string[];
  /** A photo or a file goes with the request: what "this" is to a message (carried.ts). */
  sentFile?: boolean;
  /** Whether a contact has this as a name, in whole words; [contacts] also takes the start of one. */
  contactNamed?: (name: string) => Promise<boolean>;
  /** The exchange just before, for who a request that only points at someone means (who-named.ts). */
  chat?: { q: string; a: string };
  /** The request is the reply to "Who do you mean?". */
  answersWho?: boolean;
  /** Told when the recipient was asked for once more ([people]), for the log. */
  onWhoAsked?: () => void;
  /**
   * The pick was settled by readings of the message beyond the sorter's (decide.ts: the need
   * check's forecast): for a tool that needs no argument, the argument step's decline is no veto,
   * and the call goes on with what code reads of the request (needArgs).
   */
  sure?: boolean;
  /** The request was read as a delete (decide.ts): a settings call then only deletes. */
  erase?: boolean;
  /** A check moved the request to this tool from another pick (Decision.moved). */
  moved?: boolean;
  /** Read as a request to put notifications off (notification-scope-logic.ts HOLD_SYSTEM). */
  held?: boolean;
  /**
   * No picture or file came with the request and the chat is about none: a translate call that
   * still has no words to translate after they were asked for has nothing to translate.
   */
  noPicture?: boolean;
  /**
   * The apps and people with notifications waiting and the installed apps, read when a clear or
   * snooze came back with no app (notification-scope-logic.ts); nothing known by default.
   */
  notifying?: () => Promise<Notifying> | Notifying;
  /** Told how whose notifications were settled, with the arguments as the pass wrote them. */
  onScope?: (how: ScopeNote, before: Record<string, unknown>) => void;
};

/** Said to the argument step asked again after it declined a settled pick (FillContext.sure). */
export const SETTLED_NOTE =
  'this tool is the right one: the answer to the request depends on what it reads';

/**
 * The arguments of a call the argument step declined although the pick is settled
 * (FillContext.sure): none but the day, when the tool takes one and the request names one (the
 * first, in the request's own words). A question whose answer depends on the forecast ("is
 * Saturday good for painting the fence?") names no weather, so the weather tool's argument step
 * declined it for 2 of 4 made-up ones and the answer was written with no forecast (probe,
 * 22 Dec; blind round 14 Dec, f-019). Null for a tool with a required argument.
 */
export function needArgs(
  spec: NonNullable<ReturnType<typeof toolByName>>,
  question: string,
  now: Date,
): Record<string, unknown> | null {
  if (Object.values(spec.args).some((a) => a.required)) return null;
  const day = spec.args.day ? dayNamed(question, now) : null;
  return day ? { day } : {};
}

/** The first day [question] names within the week, as the argument step writes one; else null. */
export function dayNamed(question: string, now: Date): string | null {
  // The first day the request names, in any language (moment-words.ts), written as the argument
  // step writes a day: today, tomorrow, or the weekday's name.
  const at = momentsIn(question, now).find((m) => m.day !== null)?.day ?? null;
  if (at === null) return null;
  const ahead = Math.round((at - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  if (ahead < 0 || ahead > 6) return null;
  return ahead === 0
    ? 'today'
    : ahead === 1
      ? 'tomorrow'
      : new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date(at));
}

/**
 * The day a reminder is for, among the several its request names (clarify-logic.ts
 * DAY_CHOICE_SYSTEM): one short pass with a one-letter reply. The day as the request words it, or
 * null when the model gave no clear letter.
 */
export async function chooseDay(question: string, now: Date, ask: FillAsk): Promise<string | null> {
  const days = namedDays(question, now).map((d) => d.words);
  if (days.length < 2) return null;
  const reply = await ask(dayChoicePrompt(question, days), DAY_CHOICE_SYSTEM, 2).catch(() => '');
  return parseDayChoice(reply, days);
}

/**
 * A half of the day the alarm's argument pass wrote in another word than am or pm ("tonight"):
 * a value that is no choice was dropped, and "an alarm for 9 tonight" was 09:00 (fill bench, 22
 * Dec). The half pass says which it is; with no clear answer the time is left out and asked for.
 */
export async function halfSaid(
  written: unknown,
  args: Record<string, unknown>,
  question: string,
  ask: FillAsk,
): Promise<Record<string, unknown>> {
  const hour = Number(args.hour);
  if (typeof written !== 'string' || !/\p{L}/u.test(written) || args.ampm != null) return args;
  if (!(hour >= 1 && hour <= 12)) return args;
  const half = HALF_PASS.parse(
    await ask(HALF_PASS.prompt(question, question), HALF_PASS.system, 2).catch(() => ''),
  );
  return half ? { ...args, ampm: half } : withoutClock(args);
}

/** [merged] with the alarm time [settled] has, or with none where it has none. */
export function retimed(
  tool: string,
  settled: Record<string, unknown> | undefined,
  merged: Record<string, unknown>,
) {
  if (tool !== 'alarm' || !settled || typeof merged.time !== 'string') return merged;
  return settled.time ? { ...merged, time: settled.time } : withoutClock(merged);
}

/**
 * The things a list add adds, named by the model one a line (clarify-logic.ts THINGS_SYSTEM), or
 * null when its reply is no clean list of the request's own words.
 */
export async function thingsAsked(question: string, ask: FillAsk): Promise<string[] | null> {
  const reply = await ask(thingsPrompt(question), THINGS_SYSTEM, 80).catch(() => '');
  return parseThings(reply, question);
}

/**
 * The arguments for the one tool the model chose (decide-logic.ts), checked against its schema.
 * The model may still decline ({"none":true}) when, seeing the tool's details, it doesn't fit.
 */
export async function fillCall(
  question: string,
  tool: string,
  ctx: FillContext,
): Promise<ToolPick | null> {
  const filled = await filledCall(question, tool, ctx);
  if (tool === 'draft' && ctx.eventCard && filled) return eventChange(question, filled, ctx);
  const odd =
    !!filled?.tool &&
    !ctx.previous &&
    (mayBeSnooze(filled.tool, filled.args ?? {}, question) ||
      (filled.tool === 'timer' && !!ctx.notifying && (await timesAnApp(question, ctx.notifying))));
  if (filled && odd) {
    // Notifications put off that would have become a reminder, a routine or an alarm
    // (notification-scope-logic.ts): read once more, and theirs is the call. No clear reading, or
    // no usable call: the person is asked which, and for how long; nothing else is set up.
    const about = parseHold(
      await ctx.ask(holdPrompt(question), HOLD_SYSTEM, HOLD_TOKENS).catch(() => ''),
    );
    // An alarm with no time sets nothing: it asks for the time, unless the request reads as theirs.
    const asksItself = filled.tool === 'alarm' && !filled.args.time;
    if (about || (about === null && !asksItself)) {
      const m = about ? await filledCall(question, 'missed', { ...ctx, held: true }) : null;
      const usable = m?.tool === 'missed' && !m.error && Object.keys(m.args).length > 0;
      return {
        offered: [...filled.offered, 'missed'],
        tool: 'missed',
        args: usable ? m.args : { do: 'snooze', from: ASK_WHICH },
        ms: filled.ms + (m?.ms ?? 0),
      };
    }
  }
  if (!filled) return filled;
  if (NAMING_FILLED.has(tool) && mayBeNaming(tool, filled, question)) {
    // A name given with a verb that also means phoning (naming-pick-logic.ts): never a phone call.
    const to = parseNaming(
      await ctx.ask(namingPrompt(question), NAMING_SYSTEM, NAMING_TOKENS).catch(() => ''),
    );
    const named =
      to && to !== tool ? await filledCall(question, to, { ...ctx, onArgs: undefined }) : null;
    // A fact stays one where the place's name was not read; a phone call does not.
    if (named && (tool === 'call' || (named.tool && !named.error)))
      return {
        ...named,
        offered: [...filled.offered, ...named.offered],
        settled: true,
        ms: filled.ms + named.ms,
      };
  }
  if (CALLER_FILLED.has(tool)) {
    // The ringer made silent, or a call to nobody the phone knows, may be a request about Sidekick
    // saying callers' names (caller-pick-logic.ts): read once more before it goes any further.
    const to = typeof filled.args.to === 'string' ? filled.args.to.trim() : '';
    const known = to && ctx.contacts ? (await ctx.contacts(to).catch(() => 1)) > 0 : undefined;
    const names = mayBeCallerCall(tool, filled, known) ? await readCaller(question, ctx.ask) : null;
    if (names)
      return {
        offered: [...filled.offered, 'app_setting'],
        tool: 'app_setting',
        args: callerArgs(names),
        settled: true,
        ms: filled.ms,
      };
  }
  if (!filled.tool) return filled;
  if (filled.error) {
    // The setting's name written as the argument's: settled below, else the refusal stands.
    if (tool !== 'phone_setting' || filled.args.setting) return filled;
    const args = await settledChange(question, filled.args, false, ctx.ask);
    if (!isSwitch(args)) return filled;
    const { error: _error, ...rest } = filled;
    return { ...rest, args };
  }
  const g = await settledState(question, filled, ctx);
  if (!g.tool || g.error) return g;
  // A delete of the phone's own data that ended at an unrelated act (setting-fill-logic.ts).
  const said = await strayDelete(question, g.tool, g.args ?? {}, ctx.ask, ctx.moved);
  return said
    ? { ...g, offered: [...g.offered, 'app_setting'], tool: 'app_setting', args: said }
    : g;
}

/**
 * A phone setting asked for with an end, or a routine that may be one (phone-state-logic.ts): on
 * or off from now is that change; only later is a routine. Asked nothing without a word for a
 * time. A routine that would turn on at the end what was asked for until then never stands.
 */
async function settledState(question: string, g: ToolPick, ctx: FillContext): Promise<ToolPick> {
  const as = (p: ToolPick, args: Record<string, unknown>): ToolPick => ({
    ...p,
    offered: [...new Set([...g.offered, ...p.offered])],
    args,
    ms: p === g ? g.ms : g.ms + p.ms,
  });
  const settled = (p: ToolPick, now: boolean) => settledChange(question, p.args, now, ctx.ask);
  if (g.tool === 'phone_setting') {
    const state = await readStateTwice(question, ctx.ask);
    if (state !== 'later') return as(g, await settled(g, state === 'now'));
    const r = await filledCall(question, 'routine', ctx);
    const adds = r?.tool === 'routine' && !r.error && r.args.do === 'add' && !!r.args.when;
    return adds ? as(r, r.args) : as(g, await settled(g, false));
  }
  const when = typeof g.args.when === 'string' ? g.args.when : '';
  if (g.tool !== 'routine' || g.args.do !== 'add' || !when || parseRepeat(when)) return g;
  if ((await readState(question, ctx.ask)) !== 'now') return g;
  const p = await filledCall(question, 'phone_setting', ctx);
  const args = p?.tool === 'phone_setting' && !p.error ? await settled(p, true) : {};
  return p && isSwitch(args)
    ? as(p, args)
    : { ...g, tool: null, args: {}, error: 'a setting with an end, not a routine' };
}

const timesAnApp = async (question: string, notifying: NonNullable<FillContext['notifying']>) => {
  try {
    return namesAnApp(question, await notifying());
  } catch {
    return false;
  }
};

/**
 * A change to an event's card, read by the move tool's argument step too. The draft tool's own
 * wrote wrong years, times nobody said and a weekday for a date in most requests said in full
 * (movedate bench, 28 Dec 2026: 35 of 55 a wrong day or time, the move step none).
 */
async function eventChange(
  question: string,
  filled: ToolPick,
  ctx: FillContext,
): Promise<ToolPick> {
  const now = ctx.now ?? new Date();
  // Declined, or refused for its form: the message is about the card all the same.
  const failed = !!filled.error || filled.tool !== 'draft';
  if (!needsMove(question, filled.args ?? {}, failed)) return filled;
  const { previous: _p, recent: _r, onArgs: _o, eventCard: _e, ...own } = ctx;
  const m = await filledCall(question, 'move_event', own).catch(() => null);
  const moved = m && !m.error && m.tool === 'move_event' ? m.args : null;
  const args =
    (moved && (await movedCard(question, filled.args ?? {}, moved, now, ctx.ask))) ||
    (failed
      ? null
      : await onlySaid(
          question,
          await settledMoveDay('draft', question, filled.args, now, ctx.ask),
          ctx.ask,
        ));
  if (!args) return filled;
  const { error: _error, ...rest } = filled;
  return { ...rest, tool: 'draft', args, ms: filled.ms + (m?.ms ?? 0) };
}

async function filledCall(
  question: string,
  tool: string,
  ctx: FillContext,
): Promise<ToolPick | null> {
  const spec = toolByName(tool);
  if (!spec) return null;
  // A tool with no arguments has nothing to fill: the sorter's pick stands and the whole pass (a
  // prompt read and a reply written, 4 s or more on a Pixel 5) is not run (docs/BENCH.md, Latency).
  if (!Object.keys(spec.args).length) return { offered: [tool], tool, args: {}, ms: 0 };
  const t0 = Date.now();
  const ask = ctx.ask;
  // The tool's own argument prompt as the system prompt (kept read in per tool on the phone:
  // tools.ts diskSystem), the request's part as the message (fillAsk).
  const now = ctx.now ?? new Date();
  const asked = fillAsk(question, now, spec, ctx.previous, ctx.recent, ctx.whole);
  type Try = {
    reply: string;
    none?: boolean;
    asksCan?: boolean;
    args?: Record<string, unknown>;
    error?: string;
  };
  // The things pass is asked at most once for a request (the retry reads its answer again).
  let thingsOnce: Promise<string[] | null> | undefined;
  // Whether the check on a reminder's repeat took one out that the argument step wrote.
  let repeatDropped = false;
  const askedRepeat = async (a: Record<string, unknown>) => {
    const before = withoutUnsaidRepeat(repeatOutOfWhen(a), question, now);
    const after = await withAskedRepeat(before, question, ask);
    repeatDropped = !!before.repeat && !after.repeat;
    return after;
  };
  // A reminder's start as first written, before it is read or asked for again.
  let wroteWhen: string | undefined;
  const tryOnce = async (p: string, system = ROUTER_SYSTEM): Promise<Try> => {
    const reply = await ask(
      p,
      system,
      fillTokens(tool),
      ctx.onArgs
        ? (t) => ctx.onArgs?.(withoutSpecWords(spec, partialArgs(t), question))
        : undefined,
    ).catch(() => '');
    const call = parseFillReply(reply, tool);
    if (!call) return { reply, error: 'unparsed' };
    if (call.tool === 'none') return { reply, none: true };
    // Asking whether it can: the help tool answers. For the help tool itself the call is the answer
    // (its arguments, the setting or the topic, are what the filling is for).
    if (call.tool === 'help' && tool !== 'help') return { reply, args: {}, asksCan: true };
    // The tool's own words for an argument copied as its value: no value (spec-words.ts).
    call.args = withoutSpecWords(spec, call.args, question);
    // A setting change filled with no setting while the request names one by its name, as
    // Settings shows it in any of the app's languages: the name settles it (emulator, 21 Dec:
    // "Turn on online lookup" filled twice with no setting, and the request was answered as chat,
    // "I do not have an online lookup feature"). No name in it: asked once more below, with the
    // whole list of settings to choose from.
    if (tool === 'app_setting' && call.args.setting === undefined) {
      const named = settingNamedIn(question);
      if (named) call.args = { ...call.args, setting: named };
    }
    if (tool === 'message') {
      const split = await splitSharedContact(call.args, ctx.contacts ?? (async () => 0));
      if (split) call.args = split;
    }
    if (typeof call.args.when === 'string') wroteWhen ??= call.args.when;
    const checked = validateCall(call, [spec]);
    // A repeat no words of the request state, beside several days named: no rule, a choice.
    // A repeat written as the time words is the repeat; one the request's words may not ask for
    // (none the English reader reads) is asked about with one letter (clarify-logic.ts).
    const v =
      checked.ok && tool === 'reminder'
        ? { ...checked, args: await askedRepeat(checked.args) }
        : checked.ok && tool === 'event'
          ? // A repeat of an event the request may not ask for (emulator, 23 Dec: "el sábado" was
            // put in the calendar every week).
            { ...checked, args: await withAskedRepeat(checked.args, question, ask) }
          : checked;
    // A time or day copied from the prompt's clock, never said: asked again with the reason.
    // An alarm's hour and minute are read as the time they make (clock-half-logic.ts).
    const copied = v.ok
      ? nowCopied(tool === 'alarm' ? withAlarmHalf(v.args, now) : v.args, question, now, parseDays)
      : [];
    if (v.ok && copied.length) {
      // Only today's day, or a look's time, with none in the request: left out, not asked again.
      const kept =
        tool === 'look'
          ? withoutCopiedWhen(v.args, copied, question, now)
          : withoutCopiedDay(v.args, copied, question);
      const again = kept ? validateCall({ tool, args: kept }, [spec]) : null;
      if (again?.ok) return { reply, args: repairArgs(tool, question, again.args, now) };
      return { reply, error: NOW_COPIED_ERROR, args: v.args };
    }
    let unread = v.ok ? unreadWhen(tool, v.args, question) : null;
    // Time words left in the person's own language: read with the platform's locale data when
    // they are whole (when-neutral-logic.ts), with no second argument pass. An event's time has
    // no retry of its own: read here or asked for by the tool.
    if (
      v.ok &&
      (unread === WHEN_ERROR ||
        (tool === 'event' && !isLongInput(question) && timeUnread(v.args.when, now)))
    ) {
      const read = await neutralWhen(v.args, question, now, ask, HALF_PASS, tool !== 'event');
      if (read) {
        v.args = { ...v.args, when: read };
        unread = unreadWhen(tool, v.args, question);
      }
    } else if (v.ok && !unread && TIMED_TOOLS.has(tool) && !isLongInput(question)) {
      // Words the English reader reads, but not all of: a clock time or a day written in the
      // person's language beside English words (when-neutral-logic.ts englishMisses).
      const when = typeof v.args.when === 'string' ? v.args.when.trim() : '';
      const english = when ? parseWhen(when, now) : null;
      const reads = (w: string) => parseWhen(w, now);
      // The clock on a day the request does not name, or an hour written as that many hours
      // from now: the request's own day, or the model's letter (when-neutral-logic.ts).
      const day =
        english && tool !== 'todo_list' ? saidDayFor(english, question, now, reads) : null;
      const hour =
        english && !day && tool !== 'todo_list'
          ? await hourSaidAsLength(english, question, now, ask)
          : null;
      if (day || hour) {
        v.args = { ...v.args, when: day ?? hour };
      } else if (english && englishMisses(when, english, now, reads)) {
        const read = await neutralWhen(v.args, question, now, ask, HALF_PASS, false);
        if (read) v.args = { ...v.args, when: read };
      } else if (
        (!when || english?.allDay) &&
        tool === 'reminder' &&
        !parseReminderRequest(question, now)?.dueAt
      ) {
        // Filled with no time, or with the day and not its time, and the English reader finds
        // none in the request: the one time the request names in its own language.
        const day = english ? new Date(english.at).setHours(0, 0, 0, 0) : undefined;
        const read = await saidWhen(v.args, question, now, ask, HALF_PASS, day);
        if (read) v.args = { ...v.args, when: read };
      }
    }
    if (unread) return { reply, error: unread, args: v.ok ? v.args : call.args };
    // A list add that may hold several things, or more than the things: the model names them in
    // a short pass of its own, one a line (clarify-logic.ts THINGS_SYSTEM), and they are the
    // title, a line each. With no clean answer, a title that is the request copied, or ends in
    // its closing words, is asked for once more (titleNotThings).
    if (v.ok && tool === 'todo_list' && mayListThings(v.args, question)) {
      const things = await (thingsOnce ??= thingsAsked(question, ask));
      if (things) return { reply, args: { ...v.args, title: things.join('\n') } };
      if (titleNotThings(v.args, question)) return { reply, error: TITLE_ERROR, args: v.args };
    }
    if (v.ok && tool === 'alarm') v.args = await halfSaid(call.args.ampm, v.args, question, ask);
    // An alarm's hour or minute that is none of the numbers the request says: asked once more.
    if (v.ok && tool === 'alarm' && alarmAtOdds(v.args, question))
      return { reply, error: CLOCK_AT_ODDS, args: v.args };
    // A reminder whose request names several days, filled with none of them: asked once more,
    // told which days the request names (clarify-logic.ts dayNotChosen).
    const day = v.ok && tool === 'reminder' ? dayNotChosen(v.args, question, now) : null;
    if (v.ok && day) {
      // Which day is the reminder's: one letter among the days the request names, before the
      // arguments are asked for again (the when stayed empty after that retry: f-024).
      const chosen = await chooseDay(question, now, ask);
      if (!chosen) return { reply, error: day, args: v.args };
      return { reply, args: repairArgs(tool, question, { ...v.args, when: chosen }, now) };
    }
    if (!v.ok) return { reply, error: v.error, args: call.args };
    const fixed = repairArgs(tool, question, v.args, ctx.now ?? new Date());
    // An alarm set with its time in words: the words taken apart, the sum done in code; readings
    // that do not fit together ask for the time.
    if (tool === 'alarm' && typeof fixed.time === 'string') {
      const time = await settledClock(v.args, fixed.time, question, ask);
      return { reply, args: time ? { ...fixed, time } : withoutClock(fixed) };
    }
    return { reply, args: fixed };
  };
  let r = await tryOnce(asked.prompt, asked.system);
  // A subject that is only "it" with no exchange before it to say what: not asked again, the
  // tool asks the user (clarify-logic.ts).
  const nothingBefore = !ctx.previous && !ctx.recent;
  if (r.error === STAND_IN_ERROR && nothingBefore && r.args)
    return { offered: [tool], tool, args: r.args, ms: Date.now() - t0 };
  // A call the schema refuses (a made-up argument name, a value outside the list) is asked once
  // more with the reason, so the model corrects it. A message to the user is refused on purpose.
  let twoReadings = false;
  let retry: string | undefined;
  if (r.error && r.error !== TO_USER) {
    const first = r.args;
    retry = retryLabel(r.error, Object.keys(spec.args));
    r = await tryOnce(
      fillRetryPrompt(question, ctx.now ?? new Date(), spec, r.error, ctx.previous, ctx.recent),
    );
    twoReadings = r.error === CLOCK_AT_ODDS;
    // The retry may answer only the argument it was asked about: the first reply's others stay.
    if (r.error === 'unparsed' || r.none) {
      // nothing to merge
    } else if (first) {
      const merged = withFirstArgs(spec, first, r.args);
      const v = validateCall({ tool, args: merged }, [spec]);
      r = v.ok
        ? {
            reply: r.reply,
            // An alarm's time the retry settled, or left out to be asked for, stays so: the first
            // reply's hour is the one that was refused.
            args: retimed(tool, r.args, repairArgs(tool, question, v.args, ctx.now ?? new Date())),
          }
        : { ...r, args: merged };
    }
  }
  // A recipient that is no contact, when the chat was just about one who is: asked once more,
  // told who that was. The retry counts only when it names that person or another contact;
  // otherwise the first reply stands and the tool asks who is meant, as before.
  const whoKey = WHO_ARGS[tool];
  const person = ctx.people?.[0];
  if (whoKey && person && ctx.contacts && r.args && !r.error && !r.none && !r.asksCan) {
    const first = r.args;
    const written = typeof first[whoKey] === 'string' ? (first[whoKey] as string).trim() : '';
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    if (
      written &&
      !/[\d@]/.test(written) &&
      !ctx.people?.some((p) => same(p, written)) &&
      (await ctx.contacts(written)) === 0
    ) {
      const again = await tryOnce(
        fillRetryPrompt(
          question,
          now,
          spec,
          unknownWhoReason(whoKey, person),
          ctx.previous,
          ctx.recent,
        ),
      );
      const named =
        again.args && typeof again.args[whoKey] === 'string'
          ? (again.args[whoKey] as string).trim()
          : '';
      if (
        // The retry may give only the name (the other arguments then read as missing).
        named &&
        !same(named, written) &&
        (ctx.people?.some((p) => same(p, named)) || (await ctx.contacts(named)) > 0)
      ) {
        const merged = withFirstArgs(spec, first, { [whoKey]: named });
        const v = validateCall({ tool, args: merged }, [spec]);
        if (v.ok) r = { reply: again.reply, args: v.args };
      }
      ctx.onWhoAsked?.();
    }
  }
  // Still no contact's own name, number or person of the chat: whether it names anyone at all
  // (who-named.ts). Nobody: who the exchange before names, else left out, and the tool asks who. A
  // question about what the app can do: no call.
  if (whoKey && ctx.contacts && r.args && !r.error && !r.none && !r.asksCan) {
    const to = typeof r.args[whoKey] === 'string' ? (r.args[whoKey] as string).trim() : '';
    const known =
      !to ||
      /[\d@]/.test(to) ||
      ctx.people?.some((p) => p.toLowerCase() === to.toLowerCase()) ||
      (await (ctx.contactNamed?.(to) ?? ctx.contacts(to).then((n) => n > 0)));
    if (!known) {
      const said = await whoNamed(question, to, ask, ctx.answersWho);
      if (said === 'can') r = { reply: r.reply, args: {}, asksCan: true };
      else if (said === 'nobody') {
        // The contact the chat was just about goes with its last words.
        const chat = { q: ctx.chat?.q ?? '', a: [ctx.chat?.a, ctx.people?.[0]].filter(Boolean).join('\n') }; // prettier-ignore
        const who = chat.q || chat.a ? await whoInChat(question, chat, ask) : null;
        r = { reply: r.reply, args: { ...r.args, [whoKey]: who ?? '' } };
      }
    }
  }
  // Still the clock's time or day after the retry: left out, never guessed. An alarm with no
  // time then asks for one (tool-fit-logic.ts); time words left out are read from the request.
  // The first reply's arguments merged back in may bring the copy back too: read again.
  const stillCopied =
    r.args && (!r.error || r.error === NOW_COPIED_ERROR)
      ? nowCopied(r.args, question, now, parseDays)
      : [];
  if (stillCopied.length && r.args) {
    const keep = Object.fromEntries(
      Object.entries(r.args).filter(([k]) => !stillCopied.includes(k)),
    );
    const v = validateCall({ tool, args: keep }, [spec]);
    r = v.ok
      ? { reply: r.reply, args: repairArgs(tool, question, v.args, now) }
      : { ...r, args: keep };
  }
  // An alarm's hour still at odds with the request's numbers after the retry: two readings that
  // differ, so the time is asked for, never guessed (clock-half-logic.ts).
  if (twoReadings && r.args) r = { reply: r.reply, args: withoutClock(r.args) };
  // A settings call is asked once more for what a wrong reading would cost most: how much a
  // delete of everything deletes, and what a switch named with nothing to do is to do
  // (setting-fill-logic.ts). Any other settings call goes on as it is, with no pass.
  if (tool === 'app_setting' && r.args && !r.error && !r.none && !r.asksCan)
    r = { reply: r.reply, args: await settledSetting(question, r.args, ask, ctx.erase) };
  // What a message or email is to carry: words, a number, a photo or something kept here
  // (carried.ts). With no words written even after the retry, the request stands in for them:
  // it is never sent, only told apart.
  const words = textKey(tool);
  if (words && r.none && question.length <= 400) {
    const to = await handedTo(question, ask);
    const v = to ? validateCall({ tool, args: { to, [words]: question } }, [spec]) : null;
    if (v?.ok) r = { reply: r.reply, args: v.args };
  }
  const has = ctx.contactNamed;
  if (words && has && r.args && !r.none && !r.asksCan)
    r = { ...r, args: await wholeName(question, r.args, words, has) };
  if (words && r.args && !r.none && !r.asksCan) {
    if (r.error === `${words} missing`) {
      const v = validateCall({ tool, args: { ...r.args, [words]: question } }, [spec]);
      if (v.ok) r = { reply: r.reply, args: v.args };
    }
    if (!r.error && r.args)
      r = {
        reply: r.reply,
        args: await settledCarried(tool, question, r.args, !!ctx.sentFile, ask),
      };
  }
  // A clear or snooze of notifications with no app or person is every one waiting: the request
  // is read twice more before that stands, and an app it names is asked for once more
  // (notification-scope-logic.ts). A call that names one goes on as it is, with no pass.
  if (tool === 'missed' && r.args && !r.error && !r.none && !r.asksCan)
    r = {
      reply: r.reply,
      args: await settledNotifications(question, r.args, ask, ctx.notifying, ctx.onScope, {
        ...(ctx.held ? { held: true } : {}),
        ...(ctx.moved ? { moved: true } : {}),
      }),
    };
  // A repeat with words of the request left out: whether they say when it stops (repeat-end-logic).
  if (r.args && !r.error && !r.none && !r.asksCan)
    r = { reply: r.reply, args: await settledEnd(tool, question, r.args, ask) };
  // A length of time from now has no repeat, no clock time and no day to read (from-now.ts).
  let fromNowOn = false;
  if (
    tool === 'reminder' &&
    r.args &&
    !r.none &&
    !r.asksCan &&
    (!r.error || r.error === WHEN_ERROR)
  ) {
    // prettier-ignore
    const start = await fromNow(question, r.args, now, ask);
    fromNowOn = !!start;
    if (start)
      r = {
        reply: r.reply,
        args:
          start === 'unsure' ? { ...r.args, when: '', unsure: 'when' } : { ...r.args, ...start },
      };
  }
  // Each part of a repeat, and a time in words, needs two readings that agree; what does not is
  // marked, and asked about before any card (repeat-parts-logic.ts).
  if (r.args && !fromNowOn && !r.error && !r.none && !r.asksCan)
    r = {
      reply: r.reply,
      args: await settledRepeat(tool, question, r.args, now, ask, {
        repeatDropped,
        reply: !!ctx.previous,
      }),
    };
  // The calendar asked for events: whether free time was meant is read once more
  // (free-ask-logic.ts); a part of the day said comes with the answer.
  if (tool === 'calendar' && r.args && !r.error && !r.none && !r.asksCan) {
    const one = (prompt: string, system: string) =>
      ask(prompt, system, FREE_TOKENS).catch(() => '');
    if (asksEvents(r.args) && parseFree(await one(freePrompt(question), FREE_SYSTEM))) {
      // A name written for the free time itself ("free", "time") is no event to look for.
      const { about: _about, ...rest } = r.args;
      r = { reply: r.reply, args: freeAsk({ ...rest, want: 'free' }) };
    }
    if (r.args?.free === true && noHours(r.args)) {
      const part = parsePart(await one(partPrompt(question), PART_SYSTEM));
      if (part) r = { reply: r.reply, args: freeAsk({ ...r.args, part }) };
    }
  }
  // A move's new time the time reader cannot read as written ("4", "um 16 Uhr"): read here, so
  // it is not asked for again (move-time-logic.ts).
  if (tool === 'move_event' && r.args && !r.error && typeof r.args.to === 'string') {
    const to = await moveTime(r.args.to, question, now, ask);
    if (to) r = { reply: r.reply, args: { ...r.args, to } };
  }
  // Translate with the whole message as its text after the retry, or with no text once the words
  // alone were asked for: the message is no request for a translation of something in it (a trouble written in German; "do you know any Greek?"), so it is answered in
  // words. As it was, such a message was itself translated, or answered with a wish for a photo.
  if (
    tool === 'translate' &&
    ctx.noPicture &&
    r.args &&
    (isWholeInstruction(question, r.args.text) ||
      (retry === retryLabel(WHOLE_TEXT_ERROR, []) && !String(r.args.text ?? '').trim())) &&
    !r.args.talk &&
    !r.args.playing &&
    !r.args.offline
  )
    r = { reply: r.reply, none: true };
  const again = retry ? { retry } : {};
  const ms = Date.now() - t0;
  const reply = r.reply.trim().slice(0, 200);
  // Still only a pointing word after the retry: the tool asks the user what is meant.
  if (r.error === STAND_IN_ERROR && r.args)
    return { offered: [tool], tool, args: r.args, ms, ...again };
  // Time words still unread after the retry: the call goes on, its card shows them as written (an
  // end that cannot be read: the tool asks when it should stop).
  // Still no day of the several named: the call goes on, and the person is asked which day
  // (clarify-logic.ts askBeforeCall) when it has no when.
  // A list add's title still not the things alone: the call goes on, and the card shows it.
  // Time words still unread after the retry: what the locale data reads of them (a day with
  // other words beside it), or the one time the request itself names; else the words as written.
  // Its clock time in words is read twice, or asked for (spoken-when.ts).
  if (r.error === WHEN_ERROR && r.args) {
    const read = await neutralWhen(r.args, question, now, ask, HALF_PASS, false);
    if (read) {
      const v = validateCall({ tool, args: { ...r.args, when: read } }, [spec]);
      if (v.ok) r = { reply: r.reply, args: repairArgs(tool, question, v.args, now) };
    }
  }
  // A message's time to send is read, or asked about when it was lost, never sent now (send-when.ts).
  if (r.args && !r.error && !r.none && !r.asksCan) {
    const args = await settledSend(tool, question, r.args, now, ask, HALF_PASS, async (q) => {
      const again = (await tryOnce(fillAsk(q, now, spec).prompt, asked.system)).args;
      return String(again?.[tool === 'email' ? 'body' : 'text'] ?? '');
    });
    if (args !== r.args) r = { reply: r.reply, args };
  }
  if (
    tool === 'reminder' &&
    r.args &&
    !fromNowOn &&
    !r.none &&
    !r.asksCan &&
    (!r.error || r.error === WHEN_ERROR)
  ) {
    const args = await settledWhen(tool, question, r.args, now, ask, wroteWhen);
    if (args !== r.args) r = { reply: r.reply, args };
  }
  // The day of a reminder, an event or an alarm is read twice, or asked about (said-day.ts).
  if (r.args && !fromNowOn && !r.none && !r.asksCan && (!r.error || r.error === WHEN_ERROR)) {
    const args =
      tool === 'alarm'
        ? await settledAlarmDay(question, r.args, now, ask)
        : await settledDay(tool, question, r.args, now, ask);
    if (args !== r.args) r = { reply: r.reply, args };
  }
  // So is the day an event moves to, or a draft is changed to (move-day.ts).
  if (r.args && !r.error && !r.none && !r.asksCan && !ctx.eventCard) {
    const args = await settledMoveDay(tool, question, r.args, now, ask);
    if (args !== r.args) r = { reply: r.reply, args };
  }
  if (
    (r.error === WHEN_ERROR ||
      r.error === UNTIL_ERROR ||
      r.error === TITLE_ERROR ||
      r.error === WHOLE_TEXT_ERROR ||
      r.error?.startsWith(DAY_NOT_CHOSEN)) &&
    r.args
  )
    return { offered: [tool], tool, args: r.args, ms, ...again };
  // Nobody named for a tool that has a sibling for that (ToolSpec.noTarget): the sibling acts.
  const missing = (e?: string) =>
    !!e && Object.entries(spec.args).some(([k, a]) => a.required && e === `${k} missing`);
  if (spec.noTarget && (r.none || missing(r.error)))
    return { offered: [tool, spec.noTarget], tool: spec.noTarget, args: {}, reply, ms, ...again };
  const needed = r.none && ctx.sure ? needArgs(spec, question, now) : null;
  if (needed) {
    // The arguments the request does name are asked for once more, told the tool is settled: read
    // by code alone the call had the day and never the place, so a question about a named town
    // would get the forecast for where the phone is. One more argument pass, only after a
    // decline of a settled pick; what it writes is kept over what code read, and its second
    // decline leaves the call as code read it.
    const told = parseFillReply(
      await ask(
        fillRetryPrompt(question, now, spec, SETTLED_NOTE, ctx.previous, ctx.recent),
        ROUTER_SYSTEM,
        fillTokens(tool),
      ).catch(() => ''),
      tool,
    );
    // Only the tool's own arguments are read from it (it wrote the tool's name beside them).
    const own = Object.fromEntries(
      Object.entries(told?.tool === tool ? told.args : {}).filter(([k]) => k in spec.args),
    );
    const v = Object.keys(own).length ? validateCall({ tool, args: own }, [spec]) : null;
    const args = v?.ok ? { ...needed, ...repairArgs(tool, question, v.args, now) } : needed;
    return { offered: [tool], tool, args, ms: Date.now() - t0, ...again };
  }
  if (r.none) return { offered: [tool], tool: 'none', args: {}, reply, ms, ...again };
  if (r.asksCan) return { offered: [tool], tool: 'help', args: {}, reply, ms, ...again };
  // Help about one of the deletes of Sidekick's own data, for a request to delete the phone's
  // ("delete my call history"): the settings tool says it cannot and where to, not the guide.
  if (tool === 'help' && !r.error && r.args) {
    const said = await settledWhose(question, { setting: r.args.setting }, ask);
    if (typeof said.value === 'string')
      return { offered: [tool, 'app_setting'], tool: 'app_setting', args: said, ms, ...again };
    // About the phone, not Sidekick: its own page opens, and no steps are made up (steps-logic.ts).
    const part = r.args.setting ? 'settings' : r.args.about;
    if (part === 'settings' || part === 'features') {
      const about = parseSteps(
        await ask(stepsPrompt(question), STEPS_SYSTEM, STEPS_TOKENS).catch(() => ''),
      );
      if (about === 'phone') {
        const p = await fillCall(question, 'phone_setting', { ...ctx, onArgs: undefined });
        const page = p?.tool === 'phone_setting' && !p.error ? p.args.setting : undefined;
        // How it is done was asked: the page only, nothing switched.
        if (typeof page === 'string')
          return { offered: [tool, 'phone_setting'], tool: 'phone_setting', args: { setting: page }, ms, ...again }; // prettier-ignore
        return { offered: [tool], tool, args: { about: PHONE_HELP }, ms, ...again };
      }
    }
  }
  // The phone's space, or the downloads with it: one letter (storage-part-logic.ts).
  if (tool === 'phone_info' && !r.error && r.args)
    r.args = await settledStoragePart(question, r.args, ask);
  if (!r.error) return { offered: [tool], tool, args: r.args ?? {}, ms, ...again };
  return {
    offered: [tool],
    tool: r.error === 'unparsed' ? null : tool,
    args: r.args ?? {},
    error: r.error,
    reply,
    ms,
    ...again,
  };
}
