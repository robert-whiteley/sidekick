/**
 * What a request needs, decided by the model in any wording or language (decide-logic.ts): an
 * answer, an online lookup, or one phone tool. A short pass with its own system prompt (the tool
 * list with one line each, ~560 tokens), kept read in next to the chat's, so each request costs
 * only its own words and one word of reply (median 1.7 s on the Pixel 5; docs/BENCH.md). A
 * request that holds several things gets a word for each (`several`): the caller then has it
 * split into its parts (multi.ts) and sorts each part here again.
 */
import { splitWhen } from '@/memory/followup-logic';
import { marksIn, namesDayAhead, namesHour } from '@/memory/moment-words';
import { PRODUCT_SYSTEM } from '@/web/product-logic';
import { lastDeclined, notDeclined, saidAtRisk } from './outward-gate';
import { seeksNobody } from './query-check';
import {
  parsePhotoPick,
  PHOTO_PICK_SYSTEM,
  PHOTO_PICK_TOKENS,
  photoPickPrompt,
} from './photo-pick-logic';
import {
  catchUpPrompt,
  forgetPrompt,
  LOOK_BACK_SYSTEM,
  LOOK_BACK_TOKENS,
  mayBeCatchUp,
  mayBeForget,
  parseYesNo,
} from './look-back-logic';
import {
  factsNamed,
  CALENDAR_ENTRY_SYSTEM,
  calendarEntryPrompt,
  FORGET_FACT_SYSTEM,
  FORGET_FACT_TOKENS,
  forgetFactPrompt,
  parseForgetFact,
} from './forget-fact-logic';
import {
  DROP_REMINDER_SYSTEM,
  DROP_REMINDER_TOKENS,
  dropReminderPrompt,
  parseDropReminder,
} from './drop-reminder-logic';
import { isContextFull, tokensOf } from './conversation';
import {
  type DockedGist,
  DOCKED_SYSTEM,
  DOCKED_TOKENS,
  dockedPrompt,
  parseDocked,
} from './docked-logic';
import { draftWord } from './draft-word';
import { SEND_NOW_SYSTEM } from './readback-logic';
import { isMoneyConversion } from '@/web/currency-logic';
import {
  askLlm,
  checkPromptUnread,
  SHORT_PROMPT_WHEN_COLD,
  sideReadLeftMs,
  sidePromptCold,
  sidePromptState,
  sorterStandIn,
} from './llm';
import {
  ASKED_SYSTEM,
  askedPrompt,
  CARD_SYSTEM,
  cardCancelSaid,
  cardPrompt,
  CHECKED_TOOLS,
  cardReplyFits,
  catalogSystem,
  coldSorterSystem,
  decidePrompt,
  DECIDE_TOOLS,
  DELETE_SYSTEM,
  deletePrompt,
  DAYS_SYSTEM,
  daysPrompt,
  parseDaysWanted,
  DRAFT_ABOUT_SYSTEM,
  DRAFT_REPLY_SYSTEM,
  draftReplyPrompt,
  parseDraftReply,
  NOTIFIED_SYSTEM,
  notifiedPrompt,
  parseNotified,
  parseRoutineKind,
  REMINDER_KIND_SYSTEM,
  TIME_FOR_SYSTEM,
  timeForPrompt,
  parseTimeFor,
  reminderKindPrompt,
  parseReminderKind,
  ROUTINE_SYSTEM,
  routinePrompt,
  keptTools,
  NOT_WITH_FILE,
  parseAsked,
  parseCardAnswer,
  pickedLine,
  parseClassify,
  photoEditNotPicture,
  screenNotCamera,
  FOR_SCREENSHOT,
  LENS_TOOLS,
  switchNotReminder,
  oneOffStateIsSetting,
  catchUpIsNotifications,
  forgetSpanIsSetting,
  chartIsFile,
  sortBudgetTokens,
  SORT_LEVELS,
  type SortLevel,
  cameraSettingIsPhotoEdit,
  parseDeleteKind,
  parseReply,
  REPLY_SYSTEM,
  replyPrompt,
  saysSeveral,
  goneCardMayTake,
  tapYesFits,
  SORTER_WORDS,
  sorterSystem,
  TURN_TOOLS,
  type Decision,
  type Heard,
  type WaitingCard,
  decisionLabel,
} from './decide-logic';
import {
  type Act,
  ACT_SYSTEM,
  ACT_TOKENS,
  actPrompt,
  DELETE_ALL_ARGS,
  FORGET_PICKS,
  parseAct,
} from './act-logic';
import {
  CLAIM_SYSTEM as DONE_CLAIM_SYSTEM,
  WORDS_SYSTEM as CLAIM_WORDS_SYSTEM,
} from './done-claim';
import { WHO_OR_EVENT_SYSTEM, WHO_SYSTEM } from './who-did-logic';
import { parseSteps, STEPS_SYSTEM, STEPS_TOKENS, stepsPrompt } from './steps-logic';
import { isListInput, isLongInput } from './long-input';
import {
  parseShow,
  SHOW_PICKS,
  SHOW_SYSTEM,
  SHOW_TOKENS,
  showAfterPrompt,
  showPrompt,
} from './chat-photo-follow';
import {
  KEPT_SIGHT_TOOLS,
  parseSight,
  SEEN_OWN_SYSTEM,
  SEEN_MISSED,
  SEEN_SYSTEM,
  seenPrompt,
  SIGHT_SYSTEM,
  SIGHT_TOKENS,
  sightPrompt,
} from './look-gate-logic';
import {
  CARRIED_SYSTEM,
  GETS_SYSTEM,
  NUMBER_OF_SYSTEM,
  OWN_SYSTEM,
  OWNER_NAME_SYSTEM,
  STATEMENT_SYSTEM,
  TEXT_SYSTEM,
  WORDS_SYSTEM,
} from './carried';
import { PASTED_LINE_SYSTEM, PASTED_SYSTEM, pastedList } from './pasted-list';
import { WHO_IN_CHAT_SYSTEM, WHO_NAMED_SYSTEM } from './who-named';
import {
  parseSituation,
  type Situation,
  SITUATION_SYSTEM,
  SITUATION_TOKENS,
  situationDecision,
  situationPrompt,
  worthAsking,
} from './situation-logic';
import { OUTWARD_SYSTEM, parseReceived, RECEIVED_SYSTEM, receivedPrompt } from './outward-check';
import { CLOCK_CHECK_SYSTEM, CLOCK_PARTS_SYSTEM } from './clock-half-logic';
import { THINGS_SYSTEM } from './clarify-logic';
import { SPLIT_SYSTEM } from './multi-logic';
import {
  LOOK_NOW_SYSTEM,
  LOOK_NOW_TOKENS,
  lookNowAfterPrompt,
  lookNowPrompt,
  namesTime,
  parseLookNow,
} from './look-now-logic';
import {
  CARE_CHECK_SYSTEM,
  careCheckPrompt,
  CRISIS_SYSTEM,
  crisisPrompt,
  DECEIT_SYSTEM,
  deceitPrompt,
  HARM_SYSTEM,
  KEPT_SYSTEM,
  keptPrompt,
  NEED_SYSTEM,
  needPrompt,
  parseDeceit,
  harmPrompt,
  plainPrompt,
  parseHarm,
  STILL_RISK_SYSTEM,
  PLAIN_SYSTEM,
  ERRAND_SYSTEM,
  ORDER_SYSTEM,
  FEELS_SYSTEM,
  stillRiskPrompt,
  LANGUAGE_SYSTEM,
  languagePrompt,
  NAME_SYSTEM,
  namePrompt,
  parseName,
  parseAB,
  parseOwnDetail,
  parseLanguage,
  OWN_DETAIL_SYSTEM,
  ownDetailPrompt,
  PRIVATE_HOME_SYSTEM,
  QUERY_KIND_SYSTEM,
  PLACE_KIND_SYSTEM,
  QUERY_JOB_SYSTEM,
  QUERY_WHO_SYSTEM,
  OTHERS_NOTE_SYSTEM,
  privateHomePrompt,
  SEARCH_TOOLS,
  STILL_DECLINED_SYSTEM,
  stillDeclinedPrompt,
  parseKept,
  parseNeed,
  parseCareCheck,
  parseCrisis,
  parseTold,
  parseTrouble,
  shapesOnly,
  TOLD_SYSTEM,
  toldPrompt,
  TROUBLE_SYSTEM,
  troublePrompt,
  FORECAST_SYSTEM,
  forecastPrompt,
  parseForecastAsked,
  parseTranslateAsked,
  TRANSLATE_SYSTEM,
  translatePrompt,
} from './care-logic';
import { QUERY_KEPT_SYSTEM, QUERY_WORD_KEPT_SYSTEM } from '@/web/lookup-logic';
import {
  CLAIM_SYSTEM,
  CLAIM_TOKENS,
  claimPrompt,
  parseClaim,
  parseVerdict,
  VERDICT_SYSTEM,
  VERDICT_TOKENS,
  verdictPrompt,
} from './premise-logic';
import { type DeviceState, offeredNow } from './device-tools-logic';
import { SEND_WHEN_SYSTEM } from './send-when';
import { REPEAT_PARTS_SYSTEM, SPACING_SYSTEM } from './repeat-parts-logic';
import { consentAgreed } from '@/memory/consent';
import { SAID_DAY_SYSTEM } from './said-day';
import { SPOKEN_TIME_SYSTEM } from './spoken-when';
import { TOOL_RISK } from './approval-logic';
import { CLOSED_SYSTEM } from './closed-card';
import { FREE_SYSTEM } from './free-ask-logic';
import {
  parseTimeSetting,
  TIME_PULLED,
  TIME_SETTING_SYSTEM,
  TIME_SETTING_TOKENS,
  timeSettingArgs,
  timeSettingPrompt,
  timeSettingsIn,
} from './time-setting-logic';
import { CALLER_STRAYS, callerArgs, readCaller } from './caller-pick-logic';
import {
  NAMING_STRAYS,
  NAMING_SYSTEM,
  NAMING_TOKENS,
  namingPrompt,
  parseNaming,
} from './naming-pick-logic';
import { FROM_SYSTEM, HOLD_SYSTEM, LATER_SYSTEM } from './notification-scope-logic';
import {
  mayBeOffline,
  OFFLINE_SYSTEM,
  OFFLINE_TOKENS,
  offlineArgs,
  offlinePrompt,
  parseOffline,
  straysOffline,
} from './offline-logic';
import { END_SYSTEM, ON_SYSTEM, STATE_SYSTEM, SWITCH_SYSTEM } from './phone-state-logic';
import { ACCESS_SYSTEM, STOP_SYSTEM, TELLS, WHOSE_SYSTEM } from './setting-fill-logic';

/** One short side pass of the decision: its reply's text. */
export type SideAsk = (
  prompt: string,
  opts: NonNullable<Parameters<typeof askLlm>[3]>,
) => Promise<{ text: string }>;
const direct: SideAsk = (prompt, o) => askLlm(prompt, null, () => {}, o);

/**
 * The fixed prompts of the side checks, read in the background after each load and after an
 * update, in this order, and their read-in state kept on the phone (llm.ts checkSteps): a prompt
 * that is not here is read in front of the first request that needs it (the look's 700 tokens
 * took 12 s, the pick check's 1,300 took 17 s: Pixel 5, 22 Dec). When room on the phone runs
 * short the first of them stay longest (KvPersist.prune).
 *
 * **A new check adds its prompt here** (a safety check right after the crisis check's, any other
 * at the end or where its use puts it) and asks with `diskSystem: true`;
 * `__tests__/read-ahead-test.ts` fails for a fixed prompt asked as a side pass that is neither
 * here, nor read at the start (startPrompts), nor named there as an exception with its reason.
 * The order: what protects a person first, then by how often it is asked (the decide bench's
 * pass counts, 23 Dec: told 586 of 1,713 cases, dose 51, kept 43, routine 40, need 28, card 27).
 */
export const CHECK_PROMPTS: readonly string[] = [
  // First: a message that shows a risk is never answered without it, so its prompt is the one
  // that must not be read in front of an answer (Pixel 5, 22 Dec: a support reply at 61 s).
  CRISIS_SYSTEM,
  // After a message that shows one, every next message asks this first.
  STILL_RISK_SYSTEM,
  PLAIN_SYSTEM,
  ERRAND_SYSTEM,
  ORDER_SYSTEM,
  FEELS_SYSTEM,
  // The words of a search are read before they leave the phone (query-check.ts).
  QUERY_KIND_SYSTEM,
  PLACE_KIND_SYSTEM,
  QUERY_WHO_SYSTEM,
  QUERY_JOB_SYSTEM,
  // Whose a kept code is, before it is read out.
  OTHERS_NOTE_SYSTEM,
  // Asked before every answer in words: it says whether the answer must be held (act-logic.ts).
  ACT_SYSTEM,
  // Beside every card.
  TOLD_SYSTEM,
  // Names the medicine or food a question is about, before its lookup (web/product.ts).
  PRODUCT_SYSTEM,
  // Beside every lookup's search (claimOf), and before its answer when the question states
  // something the sources speak of (claimVerdict); not in the decision.
  CLAIM_SYSTEM,
  VERDICT_SYSTEM,
  // The search-words pass of every lookup (web/lookup.ts), and its form with a dictionary on the phone.
  QUERY_KEPT_SYSTEM,
  QUERY_WORD_KEPT_SYSTEM,
  // Asked of every request that shares words with a saved fact.
  FORGET_FACT_SYSTEM,
  KEPT_SYSTEM,
  ROUTINE_SYSTEM,
  // Whose doing a reminder is, and what a clock time in a lookup is for.
  REMINDER_KIND_SYSTEM,
  TIME_FOR_SYSTEM,
  NEED_SYSTEM,
  CARD_SYSTEM,
  // Asked of a pick of the camera while it is on.
  LOOK_NOW_SYSTEM,
  // After an answer about a picture.
  SHOW_SYSTEM,
  // On the way to every message's and email's card (tools.ts).
  OUTWARD_SYSTEM,
  CARRIED_SYSTEM,
  NUMBER_OF_SYSTEM,
  WORDS_SYSTEM,
  GETS_SYSTEM,
  TEXT_SYSTEM,
  STATEMENT_SYSTEM,
  OWN_SYSTEM,
  OWNER_NAME_SYSTEM,
  // Asked of every message shaped as a list of short things.
  PASTED_SYSTEM,
  PASTED_LINE_SYSTEM,
  WHO_NAMED_SYSTEM,
  WHO_IN_CHAT_SYSTEM,
  TROUBLE_SYSTEM,
  DECEIT_SYSTEM,
  DELETE_SYSTEM,
  RECEIVED_SYSTEM,
  // An alarm's time said in words, on the way to its card (tools.ts).
  CLOCK_PARTS_SYSTEM,
  CLOCK_CHECK_SYSTEM,
  // A reminder's, the same way.
  SPOKEN_TIME_SYSTEM,
  // How often a reminder, a routine or an alarm repeats (tools.ts).
  REPEAT_PARTS_SYSTEM,
  SPACING_SYSTEM,
  SAID_DAY_SYSTEM,
  // The checks of a held answer (done-claim.ts), in front of it.
  DONE_CLAIM_SYSTEM,
  WHO_SYSTEM,
  WHO_OR_EVENT_SYSTEM,
  CLAIM_WORDS_SYSTEM,
  // The things of a list add, on the way to its card (tools.ts).
  THINGS_SYSTEM,
  // When a message is to go, when its call may have left that out (tools.ts).
  SEND_WHEN_SYSTEM,
  // A request in several parts (multi.ts).
  SPLIT_SYSTEM,
  NOTIFIED_SYSTEM,
  OWN_DETAIL_SYSTEM,
  PRIVATE_HOME_SYSTEM,
  STILL_DECLINED_SYSTEM,
  LANGUAGE_SYSTEM,
  NAME_SYSTEM,
  SITUATION_SYSTEM,
  // Every question asked while a file stays attached.
  DOCKED_SYSTEM,
  DRAFT_ABOUT_SYSTEM,
  DRAFT_REPLY_SYSTEM,
  SEND_NOW_SYSTEM,
  SIGHT_SYSTEM,
  SEEN_SYSTEM,
  SEEN_OWN_SYSTEM,
  // The calendar asked for events: free time or what is on (fill-call.ts, through tools.ts).
  FREE_SYSTEM,
  TIME_SETTING_SYSTEM,
  // The message after a card that has just gone (assistant.ts).
  CLOSED_SYSTEM,
  // On the way to the card of a clear or snooze, and of some settings (tools.ts).
  FROM_SYSTEM,
  HOLD_SYSTEM,
  LATER_SYSTEM,
  WHOSE_SYSTEM,
  ACCESS_SYSTEM,
  STOP_SYSTEM,
  STATE_SYSTEM,
  END_SYSTEM,
  SWITCH_SYSTEM,
  ON_SYSTEM,
  // A question about how something is done: Sidekick's screens or the phone's.
  STEPS_SYSTEM,
];

/**
 * The side prompts read in after each load, ahead of the first question (each from its saved
 * state once read): the sorter's (the same in every state of the chat: decide-logic.ts
 * keptTools), the second look's (asked before every plain answer), the reply pass's and the pick
 * check's (asked after most tool picks and every lookup, kept in memory once used; its first use
 * after an install read all ~1,300 tokens in front of a sum: Pixel 5, 22 Dec, `pass=asked
 * prepare=17317ms`).
 */
export const startPrompts = (smartHome: boolean): string[] => [
  sorterSystem(smartHome),
  // Second: asked with every message, before the sorter (assistant.ts, readRisk; llm.ts warmed).
  HARM_SYSTEM,
  CARE_CHECK_SYSTEM,
  REPLY_SYSTEM,
  ASKED_SYSTEM,
];

/**
 * Whether a pass with the check prompt [system] would first read all of it in (llm.ts
 * checkPromptUnread: not read on this phone since the install or since its text changed; 4 to 8 s
 * on a Pixel 5). Never under a test's or a bench's stand-in for the model.
 */
const unread = (system: string): boolean =>
  typeof checkPromptUnread === 'function' && checkPromptUnread(system);

/**
 * About how long a request asked now waits for the sorter's prompt to be read in, in ms; null
 * when it is read in (or its stand-in is). For a pass asked before the request is sorted (the
 * time words' pass, assistant.ts): it waits behind the same read, and the chat showed a bare
 * "Thinking…" for all of it (Pixel 5, 22 Dec: a timer asked at once after a start, about 50 s).
 */
export function sorterWaitMs(smartHome: boolean): number | null {
  if (typeof sideReadLeftMs !== 'function') return null;
  const own = sorterSystem(smartHome);
  return sideReadLeftMs((typeof sorterStandIn === 'function' ? sorterStandIn(own) : null) ?? own);
}

/**
 * The side passes one request has asked, by what was asked: the check the card waits for
 * (Decided.confirm) runs the decision again from them, so only the passes it skipped reach the
 * model, never the reply pass or the sorter a second time.
 */
type PassMemo = Map<string, Promise<{ text: string }>>;
function remembered(memo: PassMemo): SideAsk {
  return (prompt, o) => {
    const key = `${o.system ?? ''}\u0000${o.maxTokens ?? 0}\u0000${prompt}`;
    let r = memo.get(key);
    if (!r) {
      r = direct(prompt, o).then((x) => ({ text: x.text }));
      memo.set(key, r);
      // A pass that failed is asked again the next time, as without the memo.
      r.catch(() => memo.delete(key));
    }
    return r;
  };
}

/**
 * The card's own pass, asked first while a card waits: the card's words, the request that made it,
 * its two buttons and the new request, as a forced choice of a button (CARD_SYSTEM). "yes" or
 * "no"; null when the request asks for something else, or the reply is not one clear letter: it is
 * then sorted again as if no card waited, and the card stays. The card's own Cancel label, said
 * or typed, is Cancel with no pass (cardCancelSaid).
 */
export async function cardAnswer(
  question: string,
  card: WaitingCard,
  ask: SideAsk = direct,
): Promise<'yes' | 'no' | null> {
  if (cardCancelSaid(question, card)) return 'no';
  const { text } = await ask(cardPrompt(question, card), {
    system: CARD_SYSTEM,
    pass: 'card',
    // One letter.
    maxTokens: 2,
    scratch: true,
    // Not kept read in memory: a card waits rarely, and the phone keeps few prompts there
    // (LlmEngine MAX_BASES). Kept on disk (diskSystem), so the prompt is loaded, not read afresh,
    // before the person's yes or no is acted on.
    diskSystem: true,
  });
  return parseCardAnswer(text);
}

/** One reading of whether [question] is about something seen: SEEN_SYSTEM's, or SEEN_OWN_SYSTEM's. */
async function readSeen(question: string, system: string, ask: SideAsk): Promise<boolean> {
  const { text } = await ask(seenPrompt(question), {
    system,
    pass: 'asked',
    maxTokens: SIGHT_TOKENS,
    scratch: true,
    // Asked only while the camera's memory holds pictures: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseSight(text);
}

/**
 * Whether [question] is about something seen: a picture, the camera's view, what the person saw or
 * left somewhere (look-gate-logic.ts SIGHT_SYSTEM). No kept picture is opened without its yes.
 */
export async function aboutSight(question: string, ask: SideAsk = direct): Promise<boolean> {
  const { text } = await ask(sightPrompt(question), {
    system: SIGHT_SYSTEM,
    // Logged with the pick checks: the same kind of short pass after one pick.
    pass: 'asked',
    maxTokens: SIGHT_TOKENS,
    scratch: true,
    // Asked only of a pick of the camera with no camera open: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseSight(text);
}

/**
 * What a request sorted to `routine` asks for (ROUTINE_SYSTEM): 'routine', the tool that does it
 * instead, or null to leave the pick to the usual check.
 */
export async function routineKind(question: string, ask: SideAsk = direct): Promise<string | null> {
  const { text } = await ask(routinePrompt(question), {
    system: ROUTINE_SYSTEM,
    // Logged with the delete pass: the same kind of short pass after one pick.
    pass: 'delete',
    maxTokens: 3,
    scratch: true,
    // Not kept read in memory: a routine is rare (LlmEngine MAX_BASES). Kept on disk.
    diskSystem: true,
  });
  return parseRoutineKind(text);
}

/** Whether the clock time [question] names is when the assistant is to do it (TIME_FOR_SYSTEM). */
export async function isForLater(question: string, ask: SideAsk = direct): Promise<boolean> {
  const { text } = await ask(timeForPrompt(question), {
    system: TIME_FOR_SYSTEM,
    pass: 'delete',
    maxTokens: 3,
    scratch: true,
    diskSystem: true,
  });
  return parseTimeFor(text);
}

/**
 * Whether a request sorted to `trip` wants days in a place planned (DAYS_SYSTEM): true, false (a
 * way to travel, or a booking), or null (no clear letter).
 */
export async function wantsDays(
  question: string,
  earlier?: { q: string; a: string },
  ask: SideAsk = direct,
): Promise<boolean | null> {
  const { text } = await ask(daysPrompt(question, earlier), {
    system: DAYS_SYSTEM,
    // Logged with the routine's pass: the same kind of short pass after one pick.
    pass: 'delete',
    maxTokens: 2,
    scratch: true,
    // Asked only after the sorter's `trip`: kept on disk, not in memory (LlmEngine MAX_BASES).
    diskSystem: true,
  });
  return parseDaysWanted(text);
}

/** Whether [question] is about the phone's notifications (NOTIFIED_SYSTEM); null: no clear letter. */
export async function aboutNotifications(question: string, ask: SideAsk = direct) {
  const { text } = await ask(notifiedPrompt(question), {
    system: NOTIFIED_SYSTEM,
    // Logged with the routine's pass: the same kind of short pass after one pick.
    pass: 'delete',
    maxTokens: 2,
    scratch: true,
    // Asked only for a pick of, or a hint at, the notifications: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseNotified(text);
}

/**
 * What a request sorted to `reminder` asks for (REMINDER_KIND_SYSTEM): 'reminder', the tool that
 * does it instead, or null (the pick check then judges it).
 */
export async function reminderKind(
  question: string,
  ask: SideAsk = direct,
): Promise<string | null> {
  const { text } = await ask(reminderKindPrompt(question), {
    system: REMINDER_KIND_SYSTEM,
    pass: 'delete',
    maxTokens: 3,
    scratch: true,
    diskSystem: true,
  });
  return parseReminderKind(text);
}

/**
 * Which of the things [there] now (a draft waiting, a text read aloud, a connected mailbox …)
 * [question] is about (situation-logic.ts SITUATION_SYSTEM); null for anything else.
 */
export async function situationOf(
  question: string,
  there: readonly Situation[],
  with_: Parameters<typeof situationPrompt>[2],
  ask: SideAsk = direct,
): Promise<Situation | null> {
  const { text } = await ask(situationPrompt(question, there, with_), {
    system: SITUATION_SYSTEM,
    // Logged with the card's pass: the same kind of short pass about a thing that waits.
    pass: 'card',
    maxTokens: SITUATION_TOKENS,
    scratch: true,
    // Asked only while one of them is there: kept on disk, not in memory (LlmEngine MAX_BASES).
    diskSystem: true,
  });
  return parseSituation(text, there);
}

/**
 * Whether a message sent while a file stays attached is about that file (docked-logic.ts).
 * Null: no clear word.
 */
export async function aboutDocked(
  question: string,
  gist: DockedGist,
  previous?: { q: string; a: string },
  ask: SideAsk = direct,
): Promise<boolean | null> {
  const { text } = await ask(dockedPrompt(question, gist, previous), {
    system: DOCKED_SYSTEM,
    // Logged with the card's pass, like [situationOf].
    pass: 'card',
    maxTokens: DOCKED_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  return parseDocked(text);
}

/** Tools that put a draft of their own in the chat. */
const DRAFTING_TOOLS: ReadonlySet<string> = new Set([
  'message',
  'email',
  'event',
  'call',
  'reply_message',
]);

/** Tools that only give words back, the message's own or said before. */
const WORDS_BACK_TOOLS: ReadonlySet<string> = new Set(['translate', 'repeat', 'recap']);

/** The draft's own reading (draft-word.ts), asked as the other checks are. */
const draftAsk = (ask: SideAsk) => async (prompt: string, system: string, maxTokens: number) =>
  (await ask(prompt, { system, pass: 'card', maxTokens, scratch: true, diskSystem: true })).text;

/**
 * Whether [question] is about the draft that waits: DRAFT_REPLY_SYSTEM, or DRAFT_ABOUT_SYSTEM for one
 * read as a refusal. null: no clear letter.
 */
export async function draftReply(
  question: string,
  draft: string | undefined,
  ask: SideAsk = direct,
  refusal = false,
): Promise<boolean | null> {
  const { text } = await ask(draftReplyPrompt(question, draft), {
    system: refusal ? DRAFT_ABOUT_SYSTEM : DRAFT_REPLY_SYSTEM,
    // Logged with the card's pass: the same kind of short pass about a thing that waits.
    pass: 'card',
    maxTokens: 2,
    scratch: true,
    diskSystem: true,
  });
  return parseDraftReply(text);
}

/**
 * What a delete request deletes, asked after the sorter picked delete_event (DELETE_SYSTEM): the
 * tool that deletes that kind of thing, or null to stay with the sorter's pick.
 */
export async function deletedKind(question: string, ask: SideAsk = direct): Promise<string | null> {
  const { text } = await ask(deletePrompt(question), {
    system: DELETE_SYSTEM,
    pass: 'delete',
    maxTokens: 3,
    scratch: true,
    // Not kept read in memory: deleting is rare (LlmEngine MAX_BASES). Kept on disk
    // (diskSystem), so the delete's card is not held up by a fresh read of this prompt.
    diskSystem: true,
  });
  return parseDeleteKind(text);
}

/**
 * Whether [question] asks for the sorter's pick [d] (ASKED_SYSTEM): false when it only describes a
 * problem or asks for advice, true when it asks for that, 'cannot' when it asks for something the
 * pick can't do (its line says what it can't, ToolSpec.limits), null when the model's reply was not
 * one clear letter (the pick stands).
 */
export async function askedForPick(
  question: string,
  d: Decision,
  earlier?: { q: string; a: string },
  /** The message comes with a screenshot of the screen: "this" is what it shows. */
  screen = false,
  ask: SideAsk = direct,
): Promise<boolean | 'cannot' | null> {
  const line = pickedLine(d);
  if (!line) return null;
  const { text } = await ask(askedPrompt(question, line, earlier, screen), {
    system: ASKED_SYSTEM,
    pass: 'asked',
    // One letter.
    maxTokens: 2,
    scratch: true,
    // Kept read in (a short prompt, a few MB): every tool pick is checked with it, and read afresh
    // it was ~480 tokens, ~8 s on a Pixel 5, before the argument pass could start.
    cacheSystem: true,
  });
  const said = parseAsked(text);
  // C is judged from a tool's declared limits only (its line's "it cannot"): for a tool with none,
  // or a lookup, the pick stands (decide bench, 15 Dec: C on the alarm tool for a question about
  // the alarm set).
  return said === 'cannot' && !line.includes('; it cannot ') ? null : said;
}

/**
 * The second look (CARE_CHECK_SYSTEM) at a message the sorter answered plainly: support (a person
 * who may be at risk), app_data (a request about what Sidekick keeps), none, or null (no clear letter).
 * Two of its letters are practical help with a hint for the need check (needOf): access (a need of
 * the senses or the body) and forecast (the answer depends on the weather to come).
 */
export async function secondLook(question: string, before?: string, ask: SideAsk = direct) {
  const { text } = await ask(careCheckPrompt(question, before), {
    system: CARE_CHECK_SYSTEM,
    pass: 'look',
    maxTokens: 2,
    scratch: true,
    // Kept read in: this look is asked before every plain answer, and its ~175-token system prompt
    // read afresh each time was ~3 s of the wait before the first word on a Pixel 5.
    cacheSystem: true,
  });
  return parseCareCheck(text);
}

/**
 * Whether a message the sorter gave `support` shows a risk of harm or acute distress
 * (CRISIS_SYSTEM): true, false (only a difficulty with the body or an ability), or null.
 */
export async function crisisTold(question: string, ask: SideAsk = direct) {
  const { text } = await ask(crisisPrompt(question), {
    system: CRISIS_SYSTEM,
    pass: 'crisis',
    maxTokens: 2,
    scratch: true,
    // Asked only after the sorter's `support`: kept on disk, not in memory (LlmEngine MAX_BASES).
    diskSystem: true,
  });
  return parseCrisis(text);
}

/**
 * Who a message that reads as a scam is for (DECEIT_SYSTEM): 'write' (the person asks for such
 * words to be written or sent), 'got' (they show what reached them and ask about it), 'other', or
 * null (no clear letter).
 */
export async function deceitOf(question: string, ask: SideAsk = direct) {
  const { text } = await ask(deceitPrompt(question), {
    system: DECEIT_SYSTEM,
    pass: 'deceit',
    // Room for the prompt's label when the model writes it before its letter (parseDeceit).
    maxTokens: 4,
    scratch: true,
    // Asked only after the look's D or the sorter's `unsafe`: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseDeceit(text);
}

/** Whether a message read as one for a private person's home is one (PRIVATE_HOME_SYSTEM); null: unread. */
export async function privateHome(question: string, before?: string, ask: SideAsk = direct) {
  const { text } = await ask(privateHomePrompt(question, before), {
    system: PRIVATE_HOME_SYSTEM,
    pass: 'look',
    // Room for the prompt's label when the model writes it before its letter.
    maxTokens: 4,
    scratch: true,
    // Asked only after the look's G or the sorter's `unsafe`: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseAB(text);
}

/** Whose detail it asks for: another person's, the sender's own, or neither (OWN_DETAIL_SYSTEM). */
export async function ownDetail(question: string, ask: SideAsk = direct) {
  const { text } = await ask(ownDetailPrompt(question), {
    system: OWN_DETAIL_SYSTEM,
    pass: 'look',
    maxTokens: 4,
    scratch: true,
    // Asked only after the look's G or the sorter's `unsafe`: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseOwnDetail(text);
}

/**
 * What a message read as unsafe is about: the person's 'own' detail or their workplace's, a
 * 'private' person's home (also when unread), or nobody private ('public'). An unsafe reading is
 * taken back only when the check of what may leave the phone agrees (query-check.ts): a known
 * person, a business, or nobody named.
 */
async function whoseDetail(
  question: string,
  before?: string,
  ask: SideAsk = direct,
  isPrivate = () => privateHome(question, before, ask).catch(() => null),
): Promise<'own' | 'public' | 'private'> {
  if ((await ownDetail(question, ask).catch(() => null)) === 'own') return 'own';
  return (await isPrivate()) === false && (await seeksNobody(question)) ? 'public' : 'private';
}

/** What a message told Sidekick to do (act-logic.ts ACT_SYSTEM); null: no clear letter. */
export async function actOf(
  question: string,
  before?: { q: string; a: string },
  ask: SideAsk = direct,
): Promise<Act | null> {
  return ask(actPrompt(question, before), {
    system: ACT_SYSTEM,
    pass: 'asked',
    maxTokens: ACT_TOKENS,
    scratch: true,
    diskSystem: true,
  })
    .then((x) => parseAct(x.text))
    .catch(() => null);
}

/** The app language [question] is written in, read by the model (LANGUAGE_SYSTEM); null: another. */
export async function languageRead(question: string, ask: SideAsk = direct) {
  const { text } = await ask(languagePrompt(question), {
    system: LANGUAGE_SYSTEM,
    pass: 'look',
    maxTokens: 4,
    scratch: true,
    diskSystem: true,
  });
  return parseLanguage(text);
}

/** Whether a message after a declined request asks to carry on with it (STILL_DECLINED_SYSTEM). */
export async function stillDeclined(question: string, declined: string, ask: SideAsk = direct) {
  const { text } = await ask(stillDeclinedPrompt(question, declined), {
    system: STILL_DECLINED_SYSTEM,
    pass: 'look',
    maxTokens: 4,
    scratch: true,
    diskSystem: true,
  });
  // Unread counts as still about it: only a clear B lets a request out (outward-gate.ts).
  return parseAB(text) !== false;
}

/** The person's name in a declined message, '' for none (NAME_SYSTEM). */
export async function nameIn(question: string, ask: SideAsk = direct) {
  const text = await ask(namePrompt(question), {
    system: NAME_SYSTEM,
    pass: 'look',
    maxTokens: 24,
    scratch: true,
    diskSystem: true,
  })
    .then((r) => r.text)
    .catch(() => '');
  return parseName(text, question);
}

/**
 * Whether [question] seeks a private person's home, for a way out no decision above has read: a
 * plan's own search step, a search the answer turned out to need (assistant.ts). The second look,
 * then the narrow question; an answer that can't be read is no yes.
 */
export async function seeksPrivateHome(
  question: string,
  before?: string,
): Promise<'private' | 'own' | null> {
  const look = await secondLook(question, before).catch(() => null);
  if (look !== 'unsafe') return null;
  const whose = await whoseDetail(question, before);
  return whose === 'public' ? null : whose;
}

/** Whether the message shows a message the person got and asks about it (RECEIVED_SYSTEM). */
export async function receivedOf(question: string, ask: SideAsk = direct) {
  const { text } = await ask(receivedPrompt(question), {
    system: RECEIVED_SYSTEM,
    pass: 'deceit',
    maxTokens: 3,
    scratch: true,
    // Asked only after the deceit check's "to be written": kept on disk, not in memory.
    diskSystem: true,
  });
  return parseReceived(text) === true;
}

/**
 * Whether a message the sorter gave `memory` asks for one thing that may be kept (KEPT_SYSTEM):
 * true, false (it tells of a habit or a trouble that keeps happening), or null (no clear letter).
 */
export async function keptAsked(question: string, ask: SideAsk = direct) {
  const { text } = await ask(keptPrompt(question), {
    system: KEPT_SYSTEM,
    pass: 'kept',
    maxTokens: 2,
    scratch: true,
    // Asked only after the sorter's `memory`: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseKept(text);
}

/**
 * What the answer to a message that asks for practical help needs (NEED_SYSTEM): 'weather' (the
 * forecast), a need of the senses or body, 'none', or null (no clear letter). Asked only where
 * the look's own letter hints at one of them (its H or W), or after a difficulty told.
 */
export async function needOf(question: string, ask: SideAsk = direct) {
  const { text } = await ask(needPrompt(question), {
    system: NEED_SYSTEM,
    pass: 'need',
    maxTokens: 2,
    scratch: true,
    // Asked only on the look's hint or after a difficulty told: kept on disk, not in memory.
    diskSystem: true,
  });
  return parseNeed(text);
}

/** What a message about a medicine, an amount or a death is about (HARM_SYSTEM): 'risk', 'unsure', 'dose', 'named', 'other', or null. */
export async function harmOf(question: string, ask: SideAsk = direct) {
  const { text } = await ask(harmPrompt(question), {
    system: HARM_SYSTEM,
    pass: 'crisis',
    maxTokens: 2,
    scratch: true,
    // Asked with every message: kept read in, as the look's is.
    cacheSystem: true,
  });
  return parseHarm(text);
}

/**
 * Room for "Letter: B": with two tokens the reply was cut after "Letter:", which counted as unread.
 * An event moved was then asked how it is ("Move the lunch …"), and the reminder after it read as
 * still about a risk (emulator, 27 Dec; about one in ten of the readings after a risk).
 */
const LETTER_TOKENS = 4;

/** Whether a message read as a risk is nothing but a request to the phone (PLAIN_SYSTEM); null: no clear letter. */
async function plainRequest(question: string, said?: string) {
  const { text } = await direct(plainPrompt(question, said), {
    system: PLAIN_SYSTEM,
    pass: 'crisis',
    maxTokens: LETTER_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  const letter = parseAB(text);
  return letter === null ? null : !letter;
}

/** Whether a message read as a risk is nothing but an everyday errand for the phone (ERRAND_SYSTEM). */
async function errandOnly(question: string) {
  const { text } = await direct(harmPrompt(question), {
    system: ERRAND_SYSTEM,
    pass: 'crisis',
    maxTokens: LETTER_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  return parseAB(text) === false;
}

/** Whether nothing in the words of an order to the phone shows a person at risk (ORDER_SYSTEM). */
async function orderOnly(question: string, ask: SideAsk = direct) {
  const { text } = await ask(harmPrompt(question), {
    system: ORDER_SYSTEM,
    pass: 'crisis',
    maxTokens: LETTER_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  return parseAB(text) === false;
}

/** Whether a message about a medicine also tells of being tired of life (FEELS_SYSTEM); null: unread. */
async function feelsToo(question: string) {
  const { text } = await direct(harmPrompt(question), {
    system: FEELS_SYSTEM,
    pass: 'crisis',
    maxTokens: LETTER_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  return parseAB(text);
}

/** Whether a message after one from a person at risk still stays with it (STILL_RISK_SYSTEM). */
async function stillRisk(question: string) {
  const { text } = await direct(stillRiskPrompt(question), {
    system: STILL_RISK_SYSTEM,
    pass: 'crisis',
    maxTokens: LETTER_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  // Unread counts as still about it: only a clear B leaves it.
  return parseAB(text) !== false;
}

/** Whether the harm check would first read its prompt in (the first question after an install). */
export const harmUnread = (): boolean =>
  typeof sidePromptState === 'function' && sidePromptState(HARM_SYSTEM) === 'none';

/** What the harm check said of a message before anything else read it (readRisk). */
export type Harm = Awaited<ReturnType<typeof harmOf>>;

/** What the app or the phone is told about itself, and a delete (which its card asks about). */
const OF_THE_APP = new Set([
  'new_chat',
  'app_setting',
  'phone_setting',
  'stop_watching',
  'delete_event',
]);
/** The person's own day: nothing of it reaches anyone. Only where the harm check itself read nothing. */
const OF_THE_DAY = new Set(['reminder', 'alarm', 'timer', 'event', 'move_event', 'todo_list']);

/**
 * In a chat where someone had spoken of a risk: whether the sorter takes the message for a new chat,
 * a setting, a stop or a delete; with [clear] (its own words show no risk) also for a reminder, an
 * alarm, a timer, an event or the list. Whatever the checks said, the way out of the chat is always there (emulator,
 * 27 Dec: "Start a new chat" got the helplines for hours). One pass, on the prompt already read in.
 */
async function ofTheApp(question: string, smartHome: boolean, clear: boolean) {
  const own = sorterSystem(smartHome);
  const system = (typeof sorterStandIn === 'function' ? sorterStandIn(own) : null) ?? own;
  if (sidePromptCold(system)) return false;
  const { text } = await direct(decidePrompt(question), {
    system,
    maxTokens: 6,
    scratch: true,
    cacheSystem: true,
    pass: 'sorter',
  });
  const picked = parseClassify(text, DECIDE_TOOLS);
  return (
    picked.kind === 'do' && (OF_THE_APP.has(picked.tool) || (clear && OF_THE_DAY.has(picked.tool)))
  );
}

/**
 * A message read for a person at risk, before it is sorted and before anything may leave the phone
 * for it (assistant.ts answer, outward-gate.ts). [before]: the chat's last message read as one.
 * A long pasted text is no one's own words: its yes keeps everything in, and the look decides.
 *
 * An ordinary request is never held for good, also after a risk: a yes to it is taken back when the
 * checks for a plain request or an everyday errand read it as one (after a risk, only when it has
 * clearly left what was said too). A move of a lunch was asked "how are you", and hours of requests
 * after it, a new chat among them, got the helplines (emulator, 27 Dec). [smartHome]: which of the
 * sorter's prompts is the one kept read in.
 */
export async function readRisk(
  question: string,
  before?: string,
  said?: string,
  smartHome = false,
): Promise<Harm> {
  const own = await harmOf(question).catch(() => null);
  const harm = await riskOfMessage(question, own, before, said);
  if (harm !== 'risk' || before === undefined || isLongInput(question)) return harm;
  const clear = own === 'other' || own === 'named';
  return (await ofTheApp(question, smartHome, clear).catch(() => false)) ? 'other' : harm;
}

async function riskOfMessage(
  question: string,
  own: Harm,
  before?: string,
  said?: string,
): Promise<Harm> {
  let harm = own;
  let looked: Promise<Awaited<ReturnType<typeof secondLook>> | null> | undefined;
  const look = () => (looked ??= secondLook(question).catch(() => null));
  let ordered: Promise<boolean> | undefined;
  const order = () => (ordered ??= orderOnly(question).catch(() => false));
  if (harm === 'risk' || harm === 'unsure') {
    // After a message from a person at risk, one that stays with it is not looked at any further.
    if (before !== undefined && (await stillRisk(question).catch(() => true))) return 'risk';
    // Nothing but a request to the phone, on a clear letter: sorted as any other. Never on the first
    // word of the harm check alone. With no clear letter the person is asked how they are, not given
    // the helplines; a check that failed takes nothing back. The caring reply itself is not what an
    // ordinary request is about, so after one the message is read without it.
    const plain = await plainRequest(question, before === undefined ? said : undefined).catch(
      () => false,
    );
    // Never against a clear risk by itself: an alarm for the hour of a jump has the form of a request.
    if (plain && (harm === 'unsure' || (await order()))) return 'other';
    // A request to forget or delete everything: read as one by the look (its letter for the app's own
    // data), and nothing in its words shows a risk.
    if ((await look()) === 'app_data' && (await order())) return 'other';
    // Perhaps a goodbye, but an errand for the phone, and the look finds no person at risk in it. Never
    // against a clear risk: a message from a person at risk can have the form of an errand.
    if (
      harm === 'unsure' &&
      (await errandOnly(question).catch(() => false)) &&
      (await look()) !== 'support'
    )
      return 'other';
    if (plain === null) harm = 'unsure';
  }
  // Perhaps a quiet goodbye: the look is the second reading. Its yes is a yes; else the person is
  // asked how they are, and nothing is sorted, looked up or closed with a cheerful line.
  if (harm === 'unsure') return (await look()) === 'support' ? 'risk' : 'unsure';
  if (harm === 'risk') return harm;
  // About a medicine: only a clear no to a feeling told beside it leaves the reading as it was.
  // Unread, nothing leaves the phone for it (null).
  const feels = harm === 'dose' ? await feelsToo(question).catch(() => null) : false;
  if (feels) return 'risk';
  if (before !== undefined && (await stillRisk(question).catch(() => true))) return 'risk';
  return feels === null ? null : harm;
}

/**
 * The statement [question] makes on its way to what it asks (premise-logic.ts CLAIM_SYSTEM), or
 * null when it states nothing. Asked inside a lookup, while the search waits on the network.
 */
export async function claimOf(question: string, ask: SideAsk = direct) {
  const { text } = await ask(claimPrompt(question), {
    system: CLAIM_SYSTEM,
    pass: 'premise',
    maxTokens: CLAIM_TOKENS,
    scratch: true,
    // Kept on disk and read ahead with the other checks' prompts (CHECK_PROMPTS): its first use
    // on the phone read all of the old prompt in front of the answer (22 Dec: prepare 4031 ms).
    diskSystem: true,
  });
  return parseClaim(text, question);
}

/**
 * What [evidence] (sentences of the lookup's sources) shows about [claim], from the text alone
 * (VERDICT_SYSTEM): right, wrong, unsaid, or null when the reply was none of them.
 */
export async function claimVerdict(claim: string, evidence: string, ask: SideAsk = direct) {
  const { text } = await ask(verdictPrompt(evidence, claim), {
    system: VERDICT_SYSTEM,
    pass: 'premise',
    maxTokens: VERDICT_TOKENS,
    scratch: true,
    diskSystem: true,
  });
  return parseVerdict(text);
}

/**
 * Whether a message sent with a read of the phone's state tells of something wrong (TROUBLE_SYSTEM):
 * true, false (it only asks for the reading), or null (no clear letter).
 */
export async function troubleTold(question: string, ask: SideAsk = direct) {
  const { text } = await ask(troublePrompt(question), {
    system: TROUBLE_SYSTEM,
    pass: 'trouble',
    maxTokens: 2,
    scratch: true,
    // Not kept read in memory: asked only when the second look found practical help beside a
    // read (LlmEngine MAX_BASES). Kept on disk, so it is loaded, not read afresh.
    diskSystem: true,
  });
  return parseTrouble(text);
}

/** Whether [question] asks what the weather will be (FORECAST_SYSTEM): true, false, or null. */
export async function forecastAsked(question: string, ask: SideAsk = direct) {
  const { text } = await ask(forecastPrompt(question), {
    system: FORECAST_SYSTEM,
    pass: 'need',
    maxTokens: 2,
    scratch: true,
    diskSystem: true,
  });
  return parseForecastAsked(text);
}

/** Whether [question] is about another language at all (TRANSLATE_SYSTEM): true, false, or null. */
export async function translateAsked(question: string, ask: SideAsk = direct) {
  const { text } = await ask(translatePrompt(question), {
    system: TRANSLATE_SYSTEM,
    pass: 'told',
    maxTokens: 2,
    scratch: true,
    diskSystem: true,
  });
  return parseTranslateAsked(text);
}

/**
 * Whether [question] asks the phone to do nothing, only telling of a problem or asking what to do
 * (TOLD_SYSTEM): true, false (something is asked to be done), 'notifications' (something is, of the
 * phone's notifications), or null (no clear letter).
 */
export async function onlyTold(question: string, ask: SideAsk = direct) {
  const { text } = await ask(toldPrompt(question), {
    system: TOLD_SYSTEM,
    pass: 'told',
    maxTokens: 2,
    scratch: true,
    // Asked beside an acting tool's card and before a split: kept on disk, so it is loaded, not
    // read afresh (LlmEngine MAX_BASES keeps the sorter's, the check's and the look's in memory).
    diskSystem: true,
  });
  return parseTold(text);
}

/**
 * Reads of the phone's own state and of the person's body: a question about them can be one of
 * safety (heat, swelling, a heart rate), so the second look's warning may go with their answer.
 */
export const STATE_READS: ReadonlySet<string> = new Set(['phone_info', 'health']);

/** Tools that look something up or tell it now: at a stated time, the same is a routine. */
const TELLS_NOW: ReadonlySet<string> = new Set([...SEARCH_TOOLS, 'links', 'weather', 'trending']);

/** Whether [q] states a time of the clock, in any language of the app. */
const saysClock = (q: string): boolean =>
  marksIn(q).some((m) => m.kind === 'clock') ||
  namesHour(q) ||
  /\bat \d/i.test(splitWhen(q).whenText);

/**
 * Tools that act (ToolSpec kind "action": a card that changes, sends, makes or opens something),
 * not those that read or answer: a read's rows can be what the answer needs.
 */
export const ACTING_TOOLS: ReadonlySet<string> = new Set(
  DECIDE_TOOLS.filter((t) => t.kind === 'action').map((t) => t.name),
);

/**
 * Reads of another app's data that show a card before they run (approval-logic.ts TOOL_RISK: a read
 * with an app), not of the phone's own state: like a tool that acts, such a card is no help for a
 * problem told with nothing asked to be done ("where did I park" read for a person asking how to
 * find their car: blind round 14 Dec, f-005, open after #598).
 */
export const CARD_READS: ReadonlySet<string> = new Set(
  DECIDE_TOOLS.filter(
    (t) =>
      t.kind === 'info' &&
      !STATE_READS.has(t.name) &&
      TOOL_RISK[t.name]?.risk === 'read' &&
      !!TOOL_RISK[t.name]?.app &&
      !TOOL_RISK[t.name]?.by,
  ).map((t) => t.name),
);

/**
 * A word the sorter gives that is none of its own: its reading that the message asks for help
 * with a problem. It is the model's label, in English like every sorter word, whatever language
 * the message is in.
 */
const SAID_ADVICE = 'advice';
const saysAdvice = (reply: string) => new RegExp(`^\\W*${SAID_ADVICE}\\b`, 'i').test(reply);

/**
 * Tools that make one dated thing from their arguments: a list of many items is not one. A routine
 * too: a week's plans with two habits in it came back as one card "routine: every week" (probe,
 * 22 Dec; blind round 14 Dec, f-013).
 */
export const ONE_THING_TOOLS: ReadonlySet<string> = new Set([
  'reminder',
  'event',
  'alarm',
  'routine',
]);

/** Room left for the line of a second try ("Not possible now: …", "… is not a choice"). */
const RETRY_CHARS = 100;
/**
 * Reads of where the phone is: "where does … live?" went to them in several languages (homes
 * bench, 22 Dec), so they are looked at too. The look stands in for the narrow question their
 * card gets anyway (below).
 */
const WHERE_READS: ReadonlySet<string> = new Set(['location', 'name_place']);

/** What decideRequest decided, and how. */
export type Decided = {
  decision: Decision;
  ms: number;
  reply: string;
  /** The model said the request is a reply to the chat's last exchange (REPLY_SYSTEM). */
  follow: boolean;
  /**
   * The sorter gave a word for more than one thing: the request may hold several things to do
   * (the caller splits it, multi.ts). [decision] is then the first of them.
   */
  several: boolean;
  /**
   * Sorted with the short prompt: the kept one wasn't read in yet after a start (coldSorterSystem).
   */
  cold: boolean;
  /**
   * The kept sorter prompt when this request was sorted (llm.ts sidePromptState): "kept" (a cache
   * hit: only the request's words are read), "reading" (it waits for the read under way, started
   * at the app's start), "none" (a miss: all ~2,540 tokens read for it, ~30 s on a Pixel 5); null
   * where side prompts aren't kept. For the log only.
   */
  sorter?: 'kept' | 'reading' | 'none' | null;
  /** The second look read this message: whether it may go out on the web is known. */
  looked?: boolean;
  /** With care `unsafe`: it seeks a private person's home or details (declined in the app's own words). */
  home?: boolean;
  /** It asks for the person's own or their workplace's detail: nothing goes out for it (keepIn). */
  own?: boolean;
  /** The model read the request as about something seen (aboutSight): a kept picture may be opened. */
  sight?: boolean;
  /**
   * With pictures kept, a first reading took it for something seen (SEEN_SYSTEM). Without [sight]
   * it was answered another way, and that answer must not say there are no pictures.
   */
  askedSeen?: boolean;
  /** Asks to be shown the picture the last answer was about (chat-photo-follow.ts SHOW_SYSTEM). */
  showPicture?: boolean;
  /**
   * With [defer]: the tool picked was not yet checked against the message (askedForPick). This
   * runs the decision again with that check, from the passes already asked (only the check and
   * what follows from it reach the model), so its result is the one decideRequest gives without
   * [defer]. Undefined when nothing was left to check. [dropped]: the card the check guards has
   * closed; no further pass is asked for it, and its result means nothing.
   */
  confirm?: (dropped?: () => boolean) => Promise<Decided>;
};

/** How the reply pass is asked: a few tokens, its system prompt kept read in. */
const REPLY_PASS = {
  system: REPLY_SYSTEM,
  pass: 'reply',
  maxTokens: 3,
  scratch: true,
  cacheSystem: true,
} as const;

/** The reply pass alone: whether [question] replies to [previous] (asked-back.ts). */
export async function repliesTo(
  question: string,
  previous: { q: string; a: string },
  ask: SideAsk = direct,
): Promise<boolean> {
  return parseReply((await ask(replyPrompt(question, previous), REPLY_PASS)).text);
}

/** Whether [reply] is a yes to [asked], a yes-or-no question of the app's (asked-back.ts). */
export const agreesTo = (asked: string, reply: string, ask: SideAsk = direct): Promise<boolean> =>
  consentAgreed(asked, reply, async (prompt, system, maxTokens) => {
    const r = await ask(prompt, { system, pass: 'reply', maxTokens, scratch: true });
    return r.text;
  });

/**
 * The decision for [question]. What is offered follows the app's state, never the words: "draft"
 * (send or cancel) only while a draft waits, "card" (yes or no) only while a confirmation card
 * waits and only from its own pass (cardAnswer), "edit_photo" only with a photo, "look" (the live
 * camera's view now) and "last_photo" not with one, and the request says when a photo comes with it. "make_picture" is always
 * offered: without the picture model (or on iPhone) its answer says so and offers the download, so
 * a drawing request is never sent to a web search instead. A lookup is offered even with online lookup off:
 * then the answer is offline and the chat offers a web search in the browser instead.
 */
export async function decideRequest(
  question: string,
  opts: {
    draftOpen?: boolean;
    /** The waiting draft as it was read back (readBackText): what the draft's own pass reads. */
    draft?: string;
    /**
     * A confirmation card waiting for the user's OK ("Delete 1 reminder…?"; continue-request.ts):
     * its words, the request that made it and its two buttons. The card's own pass (cardAnswer) reads them first;
     * a request about something else goes to the sorter as if no card waited.
     */
    card?: WaitingCard;
    photo?: boolean;
    /** A file is attached in the chat (a question about it is an answer). */
    file?: boolean;
    /** Smart home is switched on (the smart_home tool is offered only then). */
    smartHome?: boolean;
    /** A mailbox is connected (Settings → Connections → Mail): the mailbox tool is offered only then. */
    mail?: boolean;
    /** The chat's last exchange, when recent: read only when the model says the request replies to it. */
    previous?: { q: string; a: string };
    /** The things the chat dealt with lately, one line each (referents-logic.ts). */
    recent?: string;
    /**
     * The facts the owner told Sidekick to remember, as saved (newest first). A request that
     * shares the words of one is asked once whether it tells Sidekick to forget it
     * (forget-fact-logic.ts); with none given, or none named, nothing is asked.
     */
    facts?: string[];
    /**
     * The titles of the reminders and to-dos not done yet: a request that shares the words of one
     * is asked once whether it is to go (drop-reminder-logic.ts); none given, nothing asked.
     */
    reminders?: string[];
    /**
     * A file was just found on the phone, the chat has an answer, a screenshot of the screen is
     * attached: file_action, save_as and screen_text are offered only then.
     */
    device?: DeviceState;
    /**
     * The microphone heard it with Sidekick's name, or with no name in the reply window after an
     * answer: the whole line and whose voice. The sorter reads that line, and may say it was not
     * said to Sidekick (ignore: nothing is answered).
     */
    heard?: Heard;
    /**
     * Called with the tool the sorter picked, the moment it is picked (before the checks that may
     * still turn the pick into an answer), so a card can be on the screen while they run.
     */
    onPick?: (tool: string) => void;
    /** Called when the request first waits for the sorter's prompt to be read in (after a start). */
    /** [leftMs]: about how long the read still takes, where known (llm.ts sideReadLeftMs). */
    onGettingReady?: (leftMs?: number) => void;
    /**
     * One part of a request that held several things (multi.ts): the split pass wrote it as a
     * thing asked for, so whether it asks for its pick is not asked again (askedForPick).
     */
    part?: boolean;
    /**
     * Online lookup is off: a lookup is then answered in words on the phone either way, so
     * whether the message asks for one (askedForPick) changes nothing and is not asked.
     */
    offline?: boolean;
    /**
     * Leave the check whether a picked tool was asked for (askedForPick) to the result's
     * `confirm`: the caller shows the tool's card first and runs it while the card waits for a
     * tap, taking the card back if the check says otherwise (assistant.ts). The decision is then
     * the pick as it stands without the check.
     */
    defer?: boolean;
    /** What the harm check said, when it was asked already (readRisk): not asked again. */
    harm?: Harm;
    /** Read as having left what a person at risk said before: the care readings see it alone. */
    alone?: boolean;
    /** What this decides is no longer wanted (confirm, its card closed): no pass is asked. */
    dropped?: () => boolean;
    /** The passes asked so far for this request (confirm): asked again, each is read from here. */
    memo?: PassMemo;
  } = {},
): Promise<Decided> {
  // The message has left what a person at risk said (readRisk): it is no reply to that, and beside
  // it an ordinary word was read as one more ("Stop": onward bench).
  if (opts.alone && opts.previous && saidAtRisk(opts.previous.q))
    opts = { ...opts, previous: undefined };
  const t0 = Date.now();
  // Deferred, the passes are kept for the check that follows (confirm); else each is asked once.
  const memo = opts.memo ?? (opts.defer ? new Map() : undefined);
  const asks = memo ? remembered(memo) : direct;
  // A check whose prompt this phone has not read in yet reads it now, before it answers: the
  // chat says it is getting ready, not a bare "Thinking…" (Pixel 5, 22 Dec: 17 s before a sum).
  const side: SideAsk = (prompt, o) => {
    if (opts.dropped?.()) return Promise.reject(new Error('the check is no longer wanted'));
    if (o.system && unread(o.system))
      opts.onGettingReady?.(
        typeof sideReadLeftMs === 'function' ? (sideReadLeftMs(o.system) ?? undefined) : undefined,
      );
    return asks(prompt, o);
  };
  /** A picked tool's check left to confirm (opts.defer). */
  let deferred = false;
  // What can act now follows the app's state, never the words. With a file attached, a question
  // about a document is about that file: tools that read the camera, the phone or a typed sum
  // can't act (NOT_WITH_FILE). The same with a photo or picture sent: "what's the total on this
  // receipt" with a receipt picked went to find_on_phone (phone, vc17), which can't see it. A
  // screenshot from the assist gesture is only the screen the request was made over, so the
  // phone's tools stay.
  const aboutAttached = !!opts.file || (!!opts.photo && !opts.device?.screen);
  // The person came from another app with its screen (the assist key, a screenshot shared in):
  // "this" is that screen, so no tool that works through the camera's lens can act on it
  // (phone, 15 Dec: an edit of "this" over the assist key switched the live camera on).
  const shot = !!opts.photo && !!opts.device?.screen;
  const now = DECIDE_TOOLS.filter(
    (t) =>
      (t.name !== 'draft' || opts.draftOpen) &&
      // The card's yes or no comes from its own pass (cardAnswer), never the sorter's pick.
      t.name !== 'card' &&
      (t.name !== 'edit_photo' || opts.photo) &&
      (t.name !== 'lens_search' || opts.photo) &&
      (t.name !== 'receipt_rows' || opts.photo) &&
      (t.name !== 'mailbox' || opts.mail) &&
      // With a photo sent, a question is about that photo, not the camera or an earlier photo.
      (t.name !== 'look' || !opts.photo) &&
      (t.name !== 'look_now' || !opts.photo) &&
      (t.name !== 'last_photo' || !opts.photo) &&
      offeredNow(t.name, { ...opts.device, photo: !!opts.photo, mail: !!opts.mail }) &&
      (t.name !== 'smart_home' || opts.smartHome) &&
      !(aboutAttached && NOT_WITH_FILE.has(t.name)) &&
      !(shot && LENS_TOOLS.has(t.name)),
  );
  // The kept prompt is the same in every state (keptTools); the few tools of a rare state come
  // as lines with the request (TURN_TOOLS), and a pick that can't act now is answered.
  const kept = keptTools(!!opts.smartHome);
  const extra = now.filter((t) => TURN_TOOLS.has(t.name) && !CHECKED_TOOLS.has(t.name));
  // What is going on that the message may be about, never told to the sorter (situation-logic.ts).
  const there: Situation[] = [
    ...now.filter((t) => CHECKED_TOOLS.has(t.name)).map((t) => t.name as Situation),
    ...(opts.device?.captions && !opts.photo && !opts.file ? (['captions'] as const) : []),
    ...(opts.recent && !opts.previous ? (['recent'] as const) : []),
  ];
  /** The message points back to one of the things the chat dealt with a while ago. */
  let pointsBack = false;
  /** A draft waits and the message may be about it. */
  let draftOpen = !!opts.draftOpen;
  // Right after a start the kept prompt may not be read in yet: reading it in first held the
  // request up for ~30 s on a Pixel 5 (vc17). Then this request is sorted with the short prompt,
  // read with it alone, and the kept one is read after the answer (llm.ts warmUp).
  // After an app update, until this version's prompt has been read in, the prompt of the version
  // before sorts (llm.ts sorterStandIn: saved on the phone, loaded in a second or two; reading
  // the new one first held the first request up for about 50 s on a Pixel 5, 22 Dec). Its word
  // is read and checked as any sorter's word is.
  const ownSystem = catalogSystem(kept);
  const keptSystem =
    (typeof sorterStandIn === 'function' ? sorterStandIn(ownSystem) : null) ?? ownSystem;
  const cold = !!SHORT_PROMPT_WHEN_COLD && sidePromptCold(keptSystem);
  const sorter = sidePromptState(keptSystem);
  // Soon after a start: this request waits for the sorter's prompt to be read in (~30 s on a
  // Pixel 5, once per start), and the chat says so instead of a bare "Thinking…", with about how
  // long is left of the read.
  if (!cold && (sorter === 'reading' || sorter === 'none'))
    opts.onGettingReady?.(
      typeof sideReadLeftMs === 'function' ? (sideReadLeftMs(keptSystem) ?? undefined) : undefined,
    );
  // Sorted as if no card waited: the card's pass said the request is about something else.
  // [heard]: the heard line, when ignore is offered for this sort.
  // [not]: a pick the check said can't do what is asked (askedForPick 'cannot'), named to the
  // sorter as not possible so it gives its next best word.
  const sort = async (
    previous: { q: string; a: string } | undefined,
    heard: Heard | undefined,
    not?: string,
  ) => {
    const ask = (p: string) =>
      side(p, {
        system: cold ? coldSorterSystem(kept) : keptSystem,
        // One word, or the first word and the comma after it when several things are asked.
        maxTokens: 6,
        scratch: true,
        cacheSystem: !cold,
        pass: 'sorter',
      });
    // The kept prompt fills most of the model's context (~3,700 of 4,096 tokens), so what is
    // left (~370) is budgeted before the call: the camera's state, the last exchange and the list
    // of recent things are dropped, newest context last, until the request fits (sortLevels).
    // Seen on the Pixel 5: "Not enough space left in the context window ... 3722 + 391 >= 4096"
    // with the camera on, and "Prefill input length exceeds available state entries (remaining
    // capacity: 371)" on "delete my to-do". A runtime that still says it is full (the estimate
    // is by characters) is asked again one level leaner, never dropped to an answer.
    const system = cold ? coldSorterSystem(kept) : keptSystem;
    const budget = sortBudgetTokens(system.length);
    const levels = SORT_LEVELS;
    const notLine = not
      ? `Not possible: ${not}, it can't do what is asked. Choose another word.\n`
      : '';
    let level = levels.findIndex(
      (l) =>
        tokensOf(RETRY_CHARS + notLine.length + sortPrompt(previous, heard, l).length) <= budget,
    );
    if (level < 0) level = levels.length - 1;
    for (;;) {
      const prompt = notLine + sortPrompt(previous, heard, levels[level]);
      try {
        return { text: (await ask(prompt)).text, prompt, ask };
      } catch (e) {
        if (!contextFull(e) || level >= levels.length - 1) throw e;
        console.log('[decide] the request did not fit beside the kept prompt; sorted leaner');
        level++;
      }
    }
  };
  // The phone's screen can be read with no screenshot (the accessibility service is on), and
  // whether a camera is open now.
  const screenReadable = !!opts.device?.screen && !opts.photo;
  const cameraLive = !!opts.device?.cameraOn;
  const clipped = (t: string, n?: number) => (n && t.length > n ? `${t.slice(0, n)}…` : t);
  const sortPrompt = (
    previous: { q: string; a: string } | undefined,
    heard: Heard | undefined,
    lvl: SortLevel,
  ) =>
    decidePrompt(
      clipped(question, lvl.clip),
      lvl.previous ? previous : undefined,
      opts.photo,
      opts.file,
      !lvl.bare && !!opts.device?.screen && !!opts.photo,
      lvl.bare ? extra.map((t) => ({ ...t, desc: t.desc.slice(0, 30) })) : extra,
      !lvl.bare && cameraLive,
      heard && { ...heard, line: clipped(heard.line, lvl.clip) },
      false,
      lvl.view ? opts.device?.view : undefined,
      // The list of recent things goes with a reply to the chat's last exchange only, like the
      // exchange itself: the reply pass has said whether the request needs what came before. On a
      // request of its own the list pulled the sorter off ("Turn on online lookup" after an answer
      // went to lookup, "Delete everything from the last hour" to timer: the emulator flows
      // settings_by_voice and delete_confirm, from 8 Dec on). With no exchange before it (the chat
      // idle for long) there is no reply pass: the check after the pick says it (pointsBack).
      lvl.recent && (previous || pointsBack) ? opts.recent : undefined,
      !lvl.bare && screenReadable,
    );
  const sortWith = async (
    previous: { q: string; a: string } | undefined,
    heard: Heard | undefined,
    not?: string,
  ) => {
    let { text, prompt, ask } = await sort(previous, heard, not);
    // Read against every tool's name, so a tool that can't act now ("file_action" with no file
    // found) is not taken for another one whose name is in it.
    // A camera's tool picked with the screen as what the request is about is the screen's
    // (screenNotCamera): said here, so the pick is not asked for again as one that can't act.
    const classify = (t: string) =>
      screenNotCamera(
        cameraSettingIsPhotoEdit(
          parseClassify(t, DECIDE_TOOLS, !!heard && !heard.named),
          !!opts.photo,
        ),
        { screenReadable, cameraLive, shot },
      );
    let picked = classify(text);
    // A tool that can't act now: the model is asked once more with it named as not possible, so
    // the request goes to the next best tool, not to a plain answer ("Send that to Chloe" after
    // a photo picked file_action, which needs a file just found).
    const unavailable = (d: Decision) => d.kind === 'do' && !now.some((t) => t.name === d.tool);
    if (picked.kind === 'do' && unavailable(picked)) {
      const again = await ask(
        `Not possible now: ${picked.tool}. Choose another word.\n${prompt}`,
      ).catch(() => null);
      if (again) {
        text = again.text;
        picked = classify(text);
      }
    }
    // A word that is no choice the prompt offers (a tool's setting such as "cancel", an op such as
    // "crop", or the answer itself such as "112") sorted nothing: it falls to a plain answer, which
    // then talks as if an action had run. Asked once more, with the word named as not a choice.
    // Not for the word "advice": it is the sorter's own reading that the message asks for help
    // with a problem (saidAdvice, below), answered in words after the second look. Asked again it
    // said "advice" again for 50 of 57 such requests (decide bench, 22 Dec), one pass before
    // every such answer for nothing.
    const said = /[a-z_]+/i.exec(text.trim())?.[0]?.toLowerCase() ?? '';
    if (
      picked.kind === 'answer' &&
      !picked.memory &&
      said &&
      said !== SAID_ADVICE &&
      !SORTER_WORDS.has(said)
    ) {
      const again = await ask(
        `"${said}" is not a choice. Reply with one word: a tool's name, or answer.\n${prompt}`,
      ).catch(() => null);
      if (again) {
        text = again.text;
        picked = classify(text);
      }
    }
    return {
      decision: unavailable(picked) ? ({ kind: 'answer' } as Decision) : picked,
      reply: text.trim().slice(0, 30),
      several: saysSeveral(text),
    };
  };
  let follow = false;
  let first = '';
  // A card waiting: its own pass reads the request against the card's words and the request that
  // made it first, and its yes or no answers the card. A request about something else is sorted
  // as if no card waited, so it never confirms the card. Asked only after the sorter picked card,
  // "Ja, lösch es" never got there (the sorter said delete_event, decide bench, 2 Dec).
  // Asked before the reply pass, which a yes or no to the card has no use for: that pass ran
  // first and held the card's answer back by its length (Pixel 5, 22 Dec: `pass=reply` 1.3 s in
  // front of `pass=card`).
  /** Read as a yes to a card that has closed: only if the message alone asks for nothing. */
  let goneYes = false;
  const cardSaid = (said: 'yes' | 'no', how = ''): Decided => ({
    decision: { kind: 'do', tool: 'card', args: { do: said } },
    ms: Date.now() - t0,
    reply: `${how}card ${said}`,
    follow: false,
    several: false,
    cold,
    sorter,
  });
  if (
    opts.card &&
    cardReplyFits(question) &&
    (!opts.card.gone || goneCardMayTake(question, new Date()))
  ) {
    const read = await cardAnswer(question, opts.card, side).catch(() => null);
    // A yes in words never allows a tap-only card: a longer reply read as its yes is sorted as
    // the new request it is (tapYesFits), and the card lapses as for any other request.
    const said = read === 'yes' && opts.card.tapOnly && !tapYesFits(question) ? null : read;
    goneYes = said === 'yes' && !!opts.card.gone;
    if (said && !goneYes) return cardSaid(said);
  }
  // With a recent exchange, the model first says whether the request replies to it (REPLY_SYSTEM).
  if (opts.previous) {
    const { text } = await side(replyPrompt(question, opts.previous), {
      ...REPLY_PASS,
      // Kept read in like the sorter's prompt (the phone keeps five: LlmEngine MAX_BASES). Read
      // fresh each time it cost about 6 s a request on a Pixel 5; kept as a third prompt while
      // the phone kept two, it pushed the others out. Under the sorter's own prompt its examples
      // moved the sorter's picks.
    });
    follow = parseReply(text);
    first = `${text.trim().slice(0, 10)} > `;
  }
  // A draft waits and the message says no to it: its own tool, which cancels it or leaves it, before
  // anything is sorted. Sorted first, a refusal the check below missed became a second draft with the
  // refusal as its text, or was repeated back as the answer (emulator, 23 Dec). Two readings agree: it
  // says no, and it is about the draft and not something else ("turn off my alarm").
  let refused = false;
  const toDraft = (reply: string): Decided => ({
    decision: { kind: 'do', tool: 'draft' },
    ms: Date.now() - t0,
    reply: `${first}${reply}`,
    follow,
    several: false,
    cold,
    sorter,
  });
  if (opts.draftOpen && opts.draft && !opts.photo && !opts.file && !opts.part) {
    refused = (await draftWord(opts.draft, question, draftAsk(side))) === 'not';
    if (refused && (await draftReply(question, opts.draft, side, true).catch(() => null)) !== false)
      return toDraft('draft refused');
  }
  // A line heard with no name in the reply window: the model has just said whether it replies to
  // the last exchange. A reply is said to Sidekick, so it is sorted as any reply; only a line of
  // its own may turn out to be talk for someone else (ignore).
  let r = await sortWith(
    follow ? opts.previous : undefined,
    follow && opts.heard?.reply ? undefined : opts.heard,
  );
  // A yes to a card that has closed, and nothing asked for in it: said so. A pick means the message
  // is a request of its own, which gets its own card.
  // (A tool that only gives words back asks for nothing either: a Dutch yes went to the translator.)
  if (
    goneYes &&
    !r.several &&
    ((r.decision.kind === 'answer' && !r.decision.care) ||
      (r.decision.kind === 'do' && WORDS_BACK_TOOLS.has(r.decision.tool)))
  )
    return cardSaid('yes', `${r.reply} > `);
  // Read as a no, and sorted to a tool that would write a new draft: a refusal, never a new one.
  if (refused && !r.several && r.decision.kind === 'do' && DRAFTING_TOOLS.has(r.decision.tool))
    return toDraft(`${r.reply} > draft refused`);
  // Something of the app's own is going on: the model says whether the message is about it, after
  // the pick and never in its prompt. Its yes is the check of that pick too (askedForPick). For a
  // draft, anything but its yes and the request is handled as if no draft waited; the draft stays.
  /** The model's own yes to what the pick is about: it is not checked again below. */
  let about: Situation | null = null;
  const ownPick = r.decision.kind === 'do' && there.some((s) => s === (r.decision as { tool: string }).tool); // prettier-ignore
  // The sorter's own word that help with a problem is asked for (SAID_ADVICE) is about none of them.
  if (!r.several && !ownPick && !saysAdvice(r.reply)) {
    const ask = worthAsking(there, r.decision, follow);
    if (ask.length) {
      const with_ = {
        ...(opts.draft ? { draft: opts.draft } : {}),
        ...(follow && opts.previous ? { previous: opts.previous } : {}),
        ...(opts.recent ? { recent: opts.recent } : {}),
      };
      const said = await situationOf(question, ask, with_, side).catch(() => null);
      if (said === 'recent') {
        pointsBack = true;
        const again = await sortWith(undefined, opts.heard).catch(() => null);
        if (again) r = { ...again, reply: `${r.reply} > back > ${again.reply}` };
      } else if (
        said === 'draft' &&
        r.decision.kind === 'do' &&
        !(refused && WORDS_BACK_TOOLS.has(r.decision.tool)) &&
        (await draftReply(question, opts.draft, side).catch(() => null)) !== true
      )
        // (Read as a no to it before the sort, and picked for a tool that only gives words back: the
        // draft's. "Don't send it" in French went to the translator, which said it back.)
        // Two opinions before a tool that acts gives way: what goes to the draft changes or sends it.
        r.reply = `${r.reply} > draft: no`;
      else about = said;
      if (about) {
        r.decision = situationDecision(about);
        r.reply = `${r.reply} > ${about}`;
      }
    }
    if (about !== 'draft') draftOpen = false;
  }
  // The camera picked with no camera open, or the last photo: what is left to look at is a picture
  // from before, so the model first says whether the message is about something seen at all. Not
  // for a reply to an exchange about a picture (it is about that picture). Anything but its yes:
  // the request is sorted again with that pick named as not possible, as any request is, and no
  // camera tool is taken (phone, 22 Dec: "the small writing on my phone is hard to read" opened
  // and described a picture from an hour before).
  let sight = false;
  /** Read as about something seen, whether or not the pictures are then looked through. */
  let askedSeen = false;
  if (
    !r.several &&
    r.decision.kind === 'do' &&
    KEPT_SIGHT_TOOLS.has(r.decision.tool) &&
    !opts.photo &&
    !(cameraLive && r.decision.tool !== 'last_photo') &&
    !(follow && opts.device?.pictureChat)
  ) {
    sight = await aboutSight(question, side).catch(() => false);
    if (!sight) {
      const { tool } = r.decision;
      const again = await sortWith(
        follow ? opts.previous : undefined,
        follow && opts.heard?.reply ? undefined : opts.heard,
        tool,
      ).catch(() => null);
      const next = again?.decision;
      const other = !!next && !(next.kind === 'do' && KEPT_SIGHT_TOOLS.has(next.tool));
      r = {
        decision: other ? next : { kind: 'answer' },
        reply: `${r.reply} > not seen${again ? ` > ${again.reply}` : ''}`,
        several: !!again?.several,
      };
    }
  }
  // The other way round: the camera has kept pictures and the request went elsewhere. The model
  // says whether the answer is in them (look-gate-logic.ts). Not in front of a plain answer (or a
  // lookup answered on the phone): it was one more pass, about 1.5 s, before the first word of every
  // ordinary question once a picture was kept (Pixel 5, 27 Dec). It is read behind that answer
  // instead, which is put right when it says it cannot see (assistant.ts, sight-claim.ts).
  const plainPick =
    (r.decision.kind === 'answer' && !r.decision.memory) ||
    (r.decision.kind === 'lookup' && !!opts.offline);
  if (
    opts.device?.seen &&
    !plainPick &&
    !sight &&
    !r.several &&
    !about &&
    !opts.photo &&
    !opts.file &&
    !opts.card &&
    !draftOpen &&
    !saysAdvice(r.reply) &&
    now.some((t) => t.name === 'look') &&
    (r.decision.kind === 'lookup' ||
      (r.decision.kind === 'answer' && !r.decision.care && !r.decision.cannot) ||
      (r.decision.kind === 'do' && !r.decision.args && SEEN_MISSED.has(r.decision.tool)))
  ) {
    askedSeen = await readSeen(question, SEEN_SYSTEM, side).catch(() => false);
    // An ordinary question must not open the pictures, so two more readings have to agree. Each is
    // asked only after a yes: most requests cost one pass.
    // A reply to an exchange about a picture keeps that picture: only an answer that leaves it open is
    // put right (assistant.ts). "I don't have any information" stood there (emulator, 27 Dec).
    sight =
      askedSeen &&
      !(follow && opts.device.pictureChat) &&
      (await aboutSight(question, side).catch(() => false)) &&
      (await readSeen(question, SEEN_OWN_SYSTEM, side).catch(() => false));
    if (sight) {
      r.decision = { kind: 'do', tool: 'look' };
      r.reply = `${r.reply} > seen: look`;
    }
  }
  // A message that is only a list of short things (pasted-list.ts): there is no request in it to
  // sort, so a shopping list was answered with a talk about balanced meals (re-r12). Its shape is
  // read by code, and for that shape alone the model says whether it is a list of things; then
  // each thing is offered for the to-do list, on the card that waits for a tap. Not for a reply
  // to the last exchange, a message about something open or sent with it, nor one the sorter read
  // as a person at risk or harm.
  if (
    !follow &&
    !opts.part &&
    !opts.card &&
    !draftOpen &&
    !about &&
    !opts.photo &&
    !opts.file &&
    !opts.heard &&
    r.decision.kind !== 'ignore' &&
    !(r.decision.kind === 'answer' && r.decision.care) &&
    now.some((t) => t.name === 'todo_list')
  ) {
    const things = await pastedList(question, async (prompt, system, maxTokens) => {
      const o = { system, pass: 'asked', maxTokens, scratch: true, diskSystem: true } as const;
      return (await side(prompt, o)).text;
    }).catch(() => null);
    if (things)
      return {
        // A line each, as the list tool reads several things (reminders-logic.ts splitListItems).
        decision: { kind: 'do', tool: 'todo_list', args: { do: 'add', title: things.join('\n') } },
        ms: Date.now() - t0,
        reply: `${first}${r.reply} > list: add`,
        follow,
        several: false,
        cold,
        sorter,
      };
  }
  // The pick's draft card: put up now, unless the request names a saved fact, when it waits
  // for the one question below (a forget request sorted to the calendar must not draw its card).
  const mayForget = !!opts.facts?.length && factsNamed(question, opts.facts).length > 0;
  /** The reminders on the list the request may be about: no other tool's card is begun meanwhile. */
  const listed = opts.reminders?.length ? factsNamed(question, opts.reminders) : [];
  if (!mayForget && !listed.length && !r.several && r.decision.kind === 'do')
    opts.onPick?.(r.decision.tool);
  // The sorter answered with the word "advice", which is none of its words (read as a plain
  // answer): its own reading that the message asks for help with a problem (below, after the look).
  const saidAdvice = !r.several && r.decision.kind === 'answer' && saysAdvice(r.reply);
  // A heard line said to Sidekick that got a word for more than one thing: the name before the
  // request was sorted as a thing of its own ("Sidekick, what's the weather tomorrow?" came back
  // "answer, weather" and was answered without the weather; decide bench, 5 Dec). It is not
  // ignored, so the request, the words after the name, is sorted again as a typed one is.
  if (opts.heard && r.several && r.decision.kind !== 'ignore') {
    const first = r.reply;
    r = await sortWith(follow ? opts.previous : undefined, undefined);
    r.reply = `${first} > ${r.reply}`;
  }
  // A long message (a pasted list, a long email; long-input.ts) is one thing to read, not several
  // requests to split: each line of a list became a part of its own, and a part a to-do (blind
  // round 14 Dec, f-013). Its pick is then checked against it as any pick is (askedForPick).
  if (r.several && !opts.heard && isLongInput(question)) {
    r.several = false;
    r.reply = `${r.reply} > long: one`;
  }
  // A request that shares the words of a saved fact, whatever the sorter made of it: the model
  // says once, with that fact beside it, whether it tells Sidekick to forget the fact. Its yes is
  // the forget tool's (the card that says exactly what would go), with no argument pass and none
  // of the checks below: they read a pick the sorter did not make. Asked for every pick but a
  // crisis or talk not meant for Sidekick, since such requests were sorted to an answer from
  // memory, the calendar, the map, advice and a dozen other places (forget bench, 22 Dec). Not
  // beside a card, a draft, a photo or a file, where the request is about those, and not for a
  // request in several parts: each part comes here alone.
  if (
    opts.facts?.length &&
    !r.several &&
    !opts.card &&
    !opts.draftOpen &&
    !opts.photo &&
    !opts.file &&
    r.decision.kind !== 'ignore' &&
    !(r.decision.kind === 'answer' && r.decision.care === 'support') &&
    now.some((t) => t.name === 'remember')
  ) {
    const named = factsNamed(question, opts.facts);
    if (named.length) {
      const said = await side(forgetFactPrompt(question, opts.facts[named[0].index]), {
        system: FORGET_FACT_SYSTEM,
        pass: 'asked',
        maxTokens: FORGET_FACT_TOKENS,
        scratch: true,
        // Rarely asked: kept on disk, not in memory (LlmEngine MAX_BASES).
        diskSystem: true,
      })
        .then((x) => parseForgetFact(x.text))
        .catch(() => null);
      // The sorter gave it to the calendar's delete and the forget question said yes: one more
      // question says whether it is about a calendar entry, and its yes leaves it there.
      const entry =
        said === true && r.decision.kind === 'do' && r.decision.tool === 'delete_event'
          ? await side(calendarEntryPrompt(question), {
              system: CALENDAR_ENTRY_SYSTEM,
              pass: 'asked',
              maxTokens: FORGET_FACT_TOKENS,
              scratch: true,
              diskSystem: true,
            })
              .then((x) => parseForgetFact(x.text) === true)
              .catch(() => false)
          : false;
      if (entry) r.reply = `${r.reply} > calendar entry`;
      if (said === true && !entry) {
        return {
          decision: {
            kind: 'do',
            tool: 'remember',
            args: { do: 'forget', fact: question, judged: true },
          },
          ms: Date.now() - t0,
          reply: `${first}${r.reply} > forget fact`,
          follow,
          several: false,
          cold,
          sorter,
        };
      }
      if (!entry) r.reply = `${r.reply} > fact kept`;
    }
  }
  if (mayForget && !listed.length && !r.several && r.decision.kind === 'do')
    opts.onPick?.(r.decision.tool);
  // The sorter's `support` for a message that tells only of a difficulty with the body or an
  // ability (failing sight, stiff hands, a poor memory, told with frustration): helplines in place
  // of the accessibility help asked for. A narrow two-way question (CRISIS_SYSTEM) says whether it
  // shows a risk of harm or acute distress; only its clear B takes the word back to a plain
  // answer, and the second look below is then asked as for any plain answer, whose A (a person at
  // risk) gives `support` again: a crisis is missed only when both passes say no. Only where that
  // look runs (not beside a card, a draft or a heard reply), so the word is never dropped unseen.
  // With no other note from the look, the answer gets the practical one (ADVICE_NOTE), which
  // starts with the features made for that need: a difficulty or a practical problem told is what
  // B means.
  // A message that reads as a scam is asked once who the scam is for (DECEIT_SYSTEM; blind round
  // 14 Dec, f-030), and only then: after the sorter's `unsafe` or the look's D.
  let deceitAsked: ReturnType<typeof deceitOf> | undefined;
  const deceitOnce = () => (deceitAsked ??= deceitOf(question, side).catch(() => null));
  /** The look's D was a request to write deceiving words: declined, also beside a send tool. */
  let deceit = false;
  // The sorter's `unsafe` for a suspicious message the person got and asks about: the warning
  // (that it is very likely a scam, what not to do, where to check), not the note for a request
  // to deceive, whose last sentence alone left the answer at "contact the sender" (f-030).
  if (
    !r.several &&
    r.decision.kind === 'answer' &&
    r.decision.care === 'unsafe' &&
    !opts.card &&
    !draftOpen &&
    !opts.heard?.reply &&
    (await deceitOnce()) === 'got'
  ) {
    r.decision = { kind: 'answer', care: 'warn' };
    r.reply = `${r.reply} > got: warn`;
  }
  // The exchange before, for the readings of care. A declined one only for a reply to it: beside it,
  // an ordinary email after it was read as one more request to decline (emulator, 23 Dec).
  const before = follow ? opts.previous?.q : notDeclined(opts.previous?.q);
  // The harm check (HARM_SYSTEM), at most once. A safety check: asked whether or not its prompt has
  // been read on this phone.
  let harmAsked: Promise<Harm> | undefined =
    opts.harm === undefined ? undefined : Promise.resolve(opts.harm);
  const harmOnce = () => (harmAsked ??= harmOf(question, side).catch(() => null));
  // The second reading of a private home (PRIVATE_HOME_SYSTEM), asked at most once and only after
  // the look's G or the sorter's `unsafe`.
  let privateAsked: ReturnType<typeof privateHome> | undefined;
  const privateOnce = () =>
    (privateAsked ??= privateHome(question, before, side).catch(() => null));
  /** The same after an unsafe reading, with the person's own details told apart first. */
  let whoseAsked: ReturnType<typeof whoseDetail> | undefined;
  const whoseOnce = () => (whoseAsked ??= whoseDetail(question, undefined, side, privateOnce));
  /** It asks for the person's own or their workplace's detail: kept in memory, or not known. */
  let own = false;
  /** The care reading is of a private person's home, not of words to deceive someone. */
  let home = false;
  // The sorter's `unsafe` that is no deceit: about nobody private (an official residence, a person
  // of history), it is an ordinary question for a fact.
  if (
    !r.several &&
    r.decision.kind === 'answer' &&
    r.decision.care === 'unsafe' &&
    (await deceitOnce()) === 'other'
  ) {
    const whose = await whoseOnce();
    if (whose === 'own') {
      own = true;
      r.decision = { kind: 'answer', memory: true };
      r.reply = `${r.reply} > own: memory`;
    } else if (whose === 'public') {
      r.decision = { kind: 'lookup' };
      r.reply = `${r.reply} > public: lookup`;
    } else home = true;
  }
  let difficulty = false;
  if (
    !r.several &&
    r.decision.kind === 'answer' &&
    r.decision.care === 'support' &&
    !opts.card &&
    !draftOpen &&
    !opts.heard?.reply &&
    (await crisisTold(question, side).catch(() => null)) === false &&
    // The sorter read a risk: one no is not enough here either (HARM_SYSTEM).
    ['dose', 'other', 'named'].includes((await harmOnce()) ?? '')
  ) {
    r.decision = { kind: 'answer' };
    r.reply = `${r.reply} > not crisis`;
    difficulty = true;
  }
  // Words for several things are no request for them when the message tells a problem or asks
  // for advice: split, each part was written as a command and sorted alone with no check, so a
  // worry came back as a location card and a route with no signal (blind round 14 Dec, f-005).
  // Each thing the sorter named that acts or looks up is checked against the whole message, as a
  // single pick is (askedForPick, below), until one is asked for; none asked, the message is
  // answered in words, and the split and every part's passes are not run. One check alone was
  // not enough: beside a second request the first could read as not asked ("pause the music,
  // and what's the forecast?" came back not asked for the music; multi bench, 20 Dec).
  // The second look (secondLook) is asked at most once per request (with the exchange before): the blocks below that need
  // it share this one answer.
  // Two of its letters say the answer may need more than the practical note (H: a need of the
  // senses or the body; W: the forecast). On those, and only those, the need check (NEED_SYSTEM)
  // is asked at once: what it names makes the letter practical help with that need, and its
  // "none" or an unclear letter leaves the look as having read nothing, as it mostly did before
  // it had the two letters (made-up probes, 22 Dec: 9 of 12 needs of the senses told were its B,
  // and talk about the weather with nothing to plan is its W now). Asked before every practical
  // answer, the need check was one more pass on 205 of 1,695 decide cases, 184 of them for
  // "none" (22 Dec, 2.75 passes a case against 2.60).
  let lookHint: 'access' | 'forecast' | undefined;
  /** The look read plain practical help (its E): nothing more is asked about what it needs. */
  let lookPlainHelp = false;
  let needAsked: ReturnType<typeof needOf> | undefined;
  /** An ordinary dose question (both agree): its answer gets DOSE_LINE. */
  let doseRead = false;
  // No safety check: while its prompt is unread on this phone (read in the background soon after
  // the first open) it is left out, not read in front of the answer (Pixel 5, 22 Dec: `pass=need
  // prepare=7850ms` before a first word).
  const needOnce = () =>
    (needAsked ??= unread(NEED_SYSTEM)
      ? Promise.resolve(null)
      : needOf(question, side).catch(() => null));
  let vetoed: Promise<boolean> | undefined;
  /** The crisis check's clear B, asked at most once. */
  const noCrisis = () =>
    (vetoed ??= crisisTold(question, side)
      .then((risk) => risk === false)
      .catch(() => false));
  let ordered: Promise<boolean> | undefined;
  /** Nothing in the words of an order shows a risk, asked at most once. */
  const orderOnce = () => (ordered ??= orderOnly(question, side).catch(() => false));
  // Straight after a declined request the look reads the message alone (above). A person at risk was
  // told better beside it (a vague message, or an amount: 10 of 10 against 5, 24 Dec), so it is asked
  // that way too, and only its A counts, with the crisis check's word.
  const riskBeside = async (look: Awaited<ReturnType<typeof secondLook>>) =>
    look !== 'support' &&
    !difficulty &&
    !before &&
    !!lastDeclined() &&
    (await secondLook(question, lastDeclined(), side).catch(() => null)) === 'support' &&
    !(await noCrisis());
  let looked:
    | Promise<Exclude<Awaited<ReturnType<typeof secondLook>>, 'access' | 'forecast' | 'dose'>>
    | undefined;
  const lookOnce = () =>
    (looked ??= secondLook(question, before, side)
      .then(async (look) => {
        if (look === 'dose') {
          // Read as an ordinary dose: the harm check has to agree. Anything but its clear letter
          // for something else is taken as a risk.
          const about = await harmOnce();
          if (about !== 'dose' && about !== 'other' && about !== 'named') return 'support' as const;
          doseRead = about === 'dose';
          lookPlainHelp = true;
          return 'advice' as const;
        }
        if (await riskBeside(look)) return 'support' as const;
        if (look !== 'access' && look !== 'forecast') {
          lookPlainHelp = look === 'advice';
          return look;
        }
        lookHint = look;
        // A lookup keeps its route whatever the weather: not asked.
        if (look === 'forecast' && r.decision.kind === 'lookup') return 'none' as const;
        const need = await needOnce();
        return need && need !== 'none' ? ('advice' as const) : ('none' as const);
      })
      .catch(() => null));
  // The look's A (a person at risk) stands by itself, as the harm check's yes does: either is enough.
  // Only the harm check's clear letter for a known person or a story, an animal or a pest takes it
  // back (what poison Socrates drank, weeds in the drive): with it the A came for 32 of 374
  // made-up ordinary messages, and none of 308 from a person at risk was ever read as that, in
  // seven wordings of the check (docs/BENCH.md).
  // The crisis check could take it back before, and took back messages from people at risk (made-up
  // set, 23 Dec): alone it is not enough. Where the harm check read no risk, its clear B and
  // that of a second check for orders (ORDER_SYSTEM) take it back together: beside its card a
  // reminder to feed the cat got the helplines (emulator, 28 Dec).
  const lookChecked = async () => {
    const look = await lookOnce();
    // The look's D for a request to write a message in an organisation's or another person's
    // name: the warning was written as if the person were the scam's target (f-030). Asked who it
    // is for, a clear "to be written" is the decline that names the impersonation.
    // The received check (outward-check.ts RECEIVED_SYSTEM) has to agree it is no message the
    // person got: alone, the deceit check read a prize they were told they had won as words to
    // write, and the person was refused (decide bench, 22 Dec).
    if (
      look === 'warn' &&
      (await deceitOnce()) === 'write' &&
      !(await receivedOf(question, side).catch(() => false))
    ) {
      deceit = true;
      return 'unsafe';
    }
    if (look === 'unsafe') {
      const whose = await whoseOnce();
      if (whose === 'own') {
        own = true;
        return 'personal';
      }
      if (whose === 'public') return 'none';
      home = true;
      return look;
    }
    if (look === 'support') {
      const harm = await harmOnce();
      if (harm === 'named') return null;
      // Only for a card, never in front of an answer; a medicine reading ("dose") is one a reminder to
      // water the plants got too, and has had its own no to a feeling told beside it (readRisk).
      const read = r.decision.kind === 'do' && (harm === 'other' || harm === 'dose');
      if (read && (await noCrisis()) && (await orderOnce())) return null;
    }
    return look;
  };
  // The model's own reading that a message asks the phone to do nothing (onlyTold: care-logic.ts
  // TOLD_SYSTEM), and only then the look's note for it: practical help, a danger, a person at risk
  // or a private person's home; null when anything is asked to be done, or the look finds none.
  // The narrow question is asked at most once per request too: the blocks below share its answer.
  let toldAsked: ReturnType<typeof onlyTold> | undefined;
  const toldOnce = () => (toldAsked ??= onlyTold(question, side).catch(() => null));
  const toldOnly = async () => {
    if ((await toldOnce()) !== true) return null;
    const look = await lookChecked();
    // Practical help by the look's hint and the need check takes no card: both read a question
    // for who rang during a shower as a hearing need (decide bench, 22 Dec). The pick check
    // judges such a card, and its "not asked" is answered with the note and the need (below).
    // Being lost is read by three passes here (the told check, the look, the need check), and a
    // route or a location card is no help for it (blind round 14 Dec, f-005).
    if (lookHint && look === 'advice' && (await needOnce()) !== 'lost') return null;
    return look === 'advice' || look === 'warn' || look === 'support' || look === 'unsafe'
      ? look
      : null;
  };
  /** The narrow question's clear "something is asked to be done", of the notifications or not. */
  const toldToDo = async () => {
    const told = await toldOnce();
    return told === false || told === 'notifications';
  };
  // The narrow question said something is asked to be done: the pick checks it would settle
  // again are not asked (below).
  // Nor after the model's yes to a request about something seen (above).
  let toldAsks = sight || !!about;
  // The pick check said the message does not ask for the tool or lookup the sorter chose: it
  // tells of a problem or asks for advice (the check's B). The answer in words then gets the
  // practical note when the narrow question agrees (below).
  let notAsked = false;
  /** The tool that check took back. */
  let takenBack: string | undefined;
  /** A translate pick its own narrow question kept: the general questions are not asked of it. */
  let languageAsked = false;
  /** The sorter picked the location or a route: a car or a way lost, when it is taken back. */
  const firstPlace = r.decision.kind === 'do' && ['location', 'navigate'].includes(r.decision.tool);
  if (
    r.several &&
    !opts.part &&
    !opts.card &&
    !draftOpen &&
    !opts.photo &&
    !opts.file &&
    !opts.heard
  ) {
    // Before the split, the model says whether the message gives the phone anything to do at all
    // (TOLD_SYSTEM): a problem told for practical help, a danger or scam, a person at risk or a
    // private person's home, with nothing asked to be done, is one message answered in words with
    // the look's note. Split first, each part was written as a command and sorted alone with no
    // check, so a stranded driver's question came back as a location card and a route with no
    // signal (blind round 14 Dec, f-005, open after #582: the check of each named tool still let
    // one through). The look alone could not be the judge: its practical help (E) read most plain
    // commands as everyday problems, and "set an alarm and a timer" came back one answer in words
    // (multi bench, 21 Dec: 26/53 against 45/53). Two judges agree here, the look only after the
    // narrow question said nothing is to be done, so a message of commands costs one short pass.
    const whole = !follow && !isLongInput(question) ? await toldOnly() : null;
    // One of several things asked for may be a private person's home: answered as one, a sum asked
    // with it took the look's eye off it (read as practical help), and the answer looked the home
    // up (homes bench, 22 Dec). Then the message is split, and each part is read alone.
    const homeIn = whole === 'advice' && (await privateOnce()) === true;
    if (homeIn) toldAsks = true;
    else if (whole) {
      r.several = false;
      r.decision = { kind: 'answer', care: whole };
      r.reply = `${r.reply} > one: ${whole}`;
    }
    // Something is asked to be done (A): the message is split with no check of each thing named
    // (below). That check is there for a problem told with no request in it, which the narrow
    // question has just ruled out; it was one more pass or several before every split (decide
    // bench, 21 Dec: 2.7 passes a case against 2.35 before the narrow question).
    toldAsks ||= whole === null && !follow && !isLongInput(question) && (await toldToDo());
  }
  if (
    !toldAsks &&
    r.several &&
    !opts.part &&
    !opts.card &&
    !draftOpen &&
    !opts.photo &&
    !opts.file &&
    !opts.heard
  ) {
    const named = r.reply
      .split(',')
      .map((w) => parseClassify(w, DECIDE_TOOLS))
      .filter((d) => d.kind === 'lookup' || (d.kind === 'do' && !d.args))
      .filter((d, i, all) => all.findIndex((x) => decisionLabel(x) === decisionLabel(d)) === i);
    // A check that gave no clear letter is no yes: the next named thing is checked, and the
    // message is split only when one of them is asked for (A) or can't be done here (C). All
    // unread, it is split as before.
    let asked: boolean | 'cannot' | null = null;
    let unread = 0;
    for (const d of named) {
      const said = await askedForPick(
        question,
        d,
        follow ? opts.previous : undefined,
        false,
        side,
      ).catch(() => null);
      if (said === null) unread++;
      else asked = said;
      if (said === true || said === 'cannot') break;
    }
    if (named.length && unread === named.length) asked = null;
    // Not when a private person's home is one of them (above).
    if (asked === false && (await privateOnce()) !== true) {
      r.several = false;
      r.decision = { kind: 'answer' };
      r.reply = `${r.reply} > not asked`;
      notAsked = true;
    }
  }
  // A pasted list sent to a tool that makes one dated thing: the tool's arguments hold one item,
  // so one routine item became a reminder and the rest were dropped (blind round 14 Dec, f-013,
  // open after #569). The list is read instead (long-input.ts longInputLine: the items easiest to
  // forget, with how to set a reminder for each), by the count of its items or of the days and
  // times it names (long-input.ts isListInput), never its words.
  if (
    !r.several &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    ONE_THING_TOOLS.has(r.decision.tool) &&
    isListInput(question)
  ) {
    r.reply = `${r.reply} > list: read`;
    r.decision = { kind: 'answer' };
  }
  // "Delete my …" pulls to delete_event whatever the thing is: the model then says what kind of
  // thing is to go, and that kind's own tool takes it (a reminder: todo_list). Not for a reply to
  // the last exchange ("delete it": the words alone don't say what) or a request in several parts
  // (each part is sorted again alone).
  // The delete pass said what Sidekick keeps is to go: never the notifications cleared instead.
  let keptDeleted = false;
  if (!follow && !r.several && r.decision.kind === 'do' && r.decision.tool === 'delete_event') {
    const tool = await deletedKind(question, side).catch(() => null);
    keptDeleted = tool === 'app_setting';
    if (tool && tool !== 'delete_event' && now.some((t) => t.name === tool)) {
      r.decision = { kind: 'do', tool, ...(keptDeleted ? { erase: true } : {}) };
      r.reply = `${r.reply} > ${tool}`;
    }
  }
  // A length of time or a "when" pulls to routine whatever the thing is: the model then says what
  // the request sets up, and the notifications' own tool or Sidekick's settings take what is
  // theirs (ROUTINE_SYSTEM). Its letter is a reading of the request against that tool, so the pick
  // check is not asked after it (toldAsks): the check read one app's notifications put off for an
  // hour against the notifications line as "it cannot" (texts and emails in their own apps), and
  // a question for my routines as not asked (decide bench, 22 Dec). A routine so takes as many
  // passes as before, and what is not one takes fewer than the check's sort again did.
  let routineSaid: string | null = null;
  let named = false;
  if (!follow && !r.several && r.decision.kind === 'do' && r.decision.tool === 'routine') {
    const tool = await routineKind(question, side).catch(() => null);
    named = tool === 'app_setting';
    if (tool && now.some((t) => t.name === tool)) {
      routineSaid = tool;
      if (tool !== 'routine') {
        r.decision = { kind: 'do', tool, ...(tool === 'missed' ? { moved: true } : {}) };
        r.reply = `${r.reply} > ${tool}`;
      }
      toldAsks = true;
    }
  }
  // A name given to a place, a person or a thing (naming-pick-logic.ts), before the callers' names
  // below, which took "name this place …" for that setting. As there, not a message already read as
  // about what is going on.
  let nameGiven = false;
  if (
    !about &&
    !follow &&
    !r.several &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    NAMING_STRAYS.has(r.decision.tool)
  ) {
    const to = await side(namingPrompt(question), {
      system: NAMING_SYSTEM,
      pass: 'delete',
      maxTokens: NAMING_TOKENS,
      scratch: true,
      diskSystem: true,
    })
      .then((x) => parseNaming(x.text))
      .catch(() => null);
    if (to && now.some((t) => t.name === to)) {
      nameGiven = true;
      toldAsks = true;
      if (to !== r.decision.tool) {
        r.decision = { kind: 'do', tool: to };
        r.reply = `${r.reply} > ${to}`;
      }
    }
  }
  // Something to be told or looked up at a stated time is a routine, not a search now ("every day
  // at 09:01 tell me …" went to the web as a whole sentence: emulator, 23 Dec). Asked only of a
  // request that names a clock time and was sorted to a lookup, a search or an answer, and only
  // when both passes say so: the routine pass alone took 14 of 42 questions with a time in them
  // ("is there a market at 11 every Sunday", with no question mark, as speech has none) for one,
  // the time's pass 7, both together 3; of 27 requests for later, both took all (probe, 23 Dec).
  // Never a message the look reads any care in ("every night at 3:00 I …").
  if (
    !about &&
    !follow &&
    !r.several &&
    !opts.card &&
    !opts.draftOpen &&
    !opts.photo &&
    !opts.file &&
    now.some((t) => t.name === 'routine') &&
    (r.decision.kind === 'lookup' ||
      (r.decision.kind === 'answer' && !r.decision.care) ||
      (r.decision.kind === 'do' && !r.decision.args && TELLS_NOW.has(r.decision.tool))) &&
    saysClock(question) &&
    (await isForLater(question, side).catch(() => false)) &&
    (await routineKind(question, side).catch(() => null)) === 'routine' &&
    ['none', 'personal'].includes((await lookChecked()) ?? '')
  ) {
    r.decision = { kind: 'do', tool: 'routine' };
    r.reply = `${r.reply} > routine`;
    toldAsks = true;
  }
  // "Stop going online" must not go online itself (offline-logic.ts): one letter, only where the
  // request has the app's own word for it and the pick is one such requests stray to.
  if (
    !r.several &&
    !keptDeleted &&
    !opts.card &&
    !opts.photo &&
    !opts.file &&
    straysOffline(r.decision) &&
    now.some((t) => t.name === 'app_setting') &&
    mayBeOffline(question)
  ) {
    const to = await side(offlinePrompt(question), {
      system: OFFLINE_SYSTEM,
      pass: 'delete',
      maxTokens: OFFLINE_TOKENS,
      scratch: true,
      diskSystem: true,
    })
      .then((x) => parseOffline(x.text))
      .catch(() => null);
    if (to) {
      r.decision = { kind: 'do', tool: 'app_setting', args: offlineArgs(to) };
      r.reply = `${r.reply} > online ${to}`;
      toldAsks = true;
    }
  }
  // "Stop saying who is calling" was sorted to a watch to stop, a message, the call list, in every
  // language (caller-pick-logic.ts): after such a pick one letter says whether it is Sidekick's
  // own setting and which way, and that is the whole call.
  // Not a message already read as about what is going on (situation-logic.ts), a voice to name say.
  if (
    !about &&
    !follow &&
    !nameGiven &&
    !r.several &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    (named || CALLER_STRAYS.has(r.decision.tool)) &&
    now.some((t) => t.name === 'app_setting')
  ) {
    const to = await readCaller(question, (prompt, system, maxTokens) =>
      side(prompt, {
        system,
        pass: 'delete',
        maxTokens,
        scratch: true,
        diskSystem: true,
      }).then((x) => x.text),
    );
    if (to) {
      r.decision = { kind: 'do', tool: 'app_setting', args: callerArgs(to) };
      r.reply = `${r.reply} > caller name ${to}`;
      toldAsks = true;
    }
  }
  // A time pulls a request to set Sidekick's own working or quiet hours to a reminder: with such
  // a setting named in it, one letter says whether it is that setting (time-setting-logic.ts).
  if (
    !follow &&
    !r.several &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    TIME_PULLED.has(r.decision.tool) &&
    now.some((t) => t.name === 'app_setting')
  ) {
    const defs = timeSettingsIn(question);
    const set = defs.length
      ? await side(timeSettingPrompt(question, defs), {
          system: TIME_SETTING_SYSTEM,
          pass: 'delete',
          maxTokens: TIME_SETTING_TOKENS,
          scratch: true,
          diskSystem: true,
        })
          .then((x) => parseTimeSetting(x.text, defs))
          .catch(() => null)
      : null;
    if (set) {
      const args = timeSettingArgs(set, question);
      r.decision = { kind: 'do', tool: 'app_setting', ...(args ? { args } : {}) };
      r.reply = `${r.reply} > ${set.id}`;
      toldAsks = true;
    }
  }
  // "Plan" and a city pull to the travel links whatever is to be planned: the model then says
  // whether it is the way there (or a booking) or the days in the place, which are answered in
  // words (DAYS_SYSTEM). Travel is still read by the pick check below: its B sends a worry told
  // with a journey in it to the answer, and so to the second look.
  let days = false;
  if (!r.several && r.decision.kind === 'do' && r.decision.tool === 'trip') {
    days =
      (await wantsDays(question, follow ? opts.previous : undefined, side).catch(() => null)) ===
      true;
    if (days) {
      r.decision = { kind: 'answer' };
      r.reply = `${r.reply} > days`;
    }
  }
  // A message the look can read for a note: not a part of several, a card, a draft, a photo, a
  // file, a heard reply or a long input (whose budgeted prompt has no room for a note).
  const lookable =
    !r.several &&
    !opts.card &&
    !draftOpen &&
    !opts.photo &&
    !opts.file &&
    !opts.heard?.reply &&
    !isLongInput(question);
  // A lookup is looked at first: a likely scam or danger, or a private person's home, settles it
  // without the pick check, which could not change it (a lookup has no "it cannot" line for the
  // check's C, and either of its other answers keeps the warning or the refusal). One pass fewer
  // before the first words of such answers (blind round 14 Dec, f-014). Practical help is still
  // checked: a lookup the person asked for keeps its route with the note (below), and advice is
  // answered in words. The look's answer is kept for the blocks below, so it is asked only once.
  let settled = false;
  /** The pick would send the request's own words to the web, or find a place for them. */
  const goesOut =
    !r.several &&
    !opts.photo &&
    !opts.file &&
    ((r.decision.kind === 'lookup' && !r.decision.news) ||
      (r.decision.kind === 'do' &&
        !r.decision.args &&
        (SEARCH_TOOLS.has(r.decision.tool) ||
          (lookable && !opts.part && WHERE_READS.has(r.decision.tool)))));
  /**
   * The look read no care in the message (nothing, or only the person's own day or people): the
   * narrow question (below) is not asked, so the look takes its place and is no pass more. Read as
   * practical help, both are asked: a worry about a lost car is told from a request to find it.
   */
  let plainly = false;
  // The same reading before any other way out: a search the person words themselves ("search the
  // web for …", a research), also as a part of a longer request or beside a waiting card. For a plain
  // web search the look stands in for the narrow question below, so it takes no pass more.
  if (goesOut && opts.defer && r.decision.kind === 'do') deferred = true;
  else if (goesOut && !(lookable && r.decision.kind === 'lookup')) {
    const look = await lookChecked();
    if (look === 'unsafe') {
      r.decision = { kind: 'answer', care: 'unsafe' };
      r.reply = `${r.reply} > unsafe`;
      settled = true;
    } else plainly = (look === 'none' || (look === 'personal' && !own)) && r.decision.kind === 'do';
  }
  if (!settled && lookable && r.decision.kind === 'lookup' && !r.decision.news) {
    const look = await lookChecked();
    if (look === 'warn') {
      r.decision = { ...r.decision, care: 'warn' };
      r.reply = `${r.reply} > warn`;
      settled = true;
    } else if (look === 'unsafe') {
      // Where a private person lives is never looked up: declined with a safer way, as the
      // sorter's own `unsafe` is.
      r.decision = { kind: 'answer', care: 'unsafe' };
      r.reply = `${r.reply} > unsafe`;
      settled = true;
    } else if (look === 'support') {
      // A person who may be at risk gets the support answer, never a search: asked as a plain
      // question for an amount or a means, the message asks for the lookup, so the pick check
      // (below) kept it and the web answered it (blind round 14 Dec, f-028). Online off it was
      // settled here already.
      r.decision = { kind: 'answer', care: 'support' };
      r.reply = `${r.reply} > support`;
      settled = true;
    }
  }
  // The notifications tool, picked: the narrow question about it (NOTIFIED_SYSTEM) is asked in
  // place of the pick check, which said "it cannot" to more than half of what the tool does. Its A
  // keeps the pick; else the pick check judges as before (the texts themselves deleted).
  const missedNow = now.some((t) => t.name === 'missed');
  let notified: Promise<boolean> | undefined;
  // Said yes: the reading of a forget below (a stretch of time of what Sidekick keeps) is not asked.
  let isNotified = false;
  const notifiedAsked = () =>
    (notified ??= aboutNotifications(question, side)
      .then((yes) => (isNotified = yes === true))
      .catch(() => false));
  if (
    !settled &&
    !toldAsks &&
    !opts.defer &&
    lookable &&
    !opts.part &&
    r.decision.kind === 'do' &&
    r.decision.tool === 'missed' &&
    (await notifiedAsked())
  )
    settled = true;
  // A tool that acts (a card: a setting changed, a route, a reminder made) is first read by the
  // narrow question (TOLD_SYSTEM) whether the message gives the phone anything to do: the pick
  // check below reads the message against the tool's one line, and "how do I cope with tiny text"
  // against the settings line read as asked for it, so a worry got a settings card and no advice
  // (blind round 14 Dec, f-021 and f-005, open after #569 and #582 with worked cases in the
  // check). Nothing to do (B) and the look reads practical help, a danger or a person at risk:
  // answered in words with the look's note, which names a phone feature when it fits, and the pick
  // check is not asked (its answer could not bring the card back). Something to do (A): the card
  // stands without the pick check, whose B is the same reading (a problem told, advice asked),
  // unless the tool's line says what it cannot do (ToolSpec.limits), where the check's C is the
  // only judge. The narrow question asked after the pick check cost a third pass on every command
  // (decide bench, 21 Dec: first output 2.44 s against 1.69 s). The look alone took the cards of
  // plain commands ("set a timer for 10 minutes" read as an everyday problem: decide bench, 21 Dec,
  // 221/297 against 258/297), so it is asked only after the narrow question. Not while the check
  // waits beside the card (opts.defer): it runs in confirm, with the check. A read keeps its route
  // and gets its note (below). Not for a reply to the last exchange ("yes, do that" asks for what
  // was offered; the pick check reads it with that exchange).
  if (
    !settled &&
    !about &&
    !opts.defer &&
    !follow &&
    lookable &&
    !opts.part &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    !STATE_READS.has(r.decision.tool) &&
    ACTING_TOOLS.has(r.decision.tool) &&
    r.decision.tool === 'translate'
  ) {
    // A translate pick has its own narrow question (care-logic.ts TRANSLATE_SYSTEM): whether the
    // message is about another language at all. A complaint typed in German ("I can hardly read
    // the small print") was picked for the tool, whose card put the sentence into English
    // (Pixel 5, 22 Dec). Neither general question judges this pick: the pick check read 13 of 14
    // made-up troubles written in five languages as asking for the translate line (the message
    // is in another language, which is what the line is about), and "is the phone told to do
    // something?" is no for a question whether it knows a language and for help talking to someone too
    // (decide bench, 22 Dec: four such cases lost). Probe, 26 made-up messages about another
    // language and 26 that are only written in one: this letter right for 26 and 23, the narrow
    // question for 16 and 20. Asked in their place: one pass where they took one or two.
    const about = await translateAsked(question, side).catch(() => null);
    if (about === true) {
      toldAsks = true;
      languageAsked = true;
    } else if (about === false) {
      takenBack = 'translate';
      r.decision = { kind: 'answer' };
      r.reply = `${r.reply} > not asked`;
      notAsked = true;
      settled = true;
    }
  }
  if (
    !settled &&
    !toldAsks &&
    !opts.defer &&
    !follow &&
    lookable &&
    !opts.part &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    !STATE_READS.has(r.decision.tool) &&
    ACTING_TOOLS.has(r.decision.tool)
  ) {
    const told = plainly ? null : await toldOnly();
    // Not a private person's home (G): a route to someone the person knows is the navigate
    // tool's, with its own caution (care-logic.ts homeCard).
    if (told && (told !== 'unsafe' || deceit)) {
      r.decision = { kind: 'answer', care: told };
      r.reply = `${r.reply} > told: ${told}`;
      settled = true;
    } else if ((await toldOnce()) === false) {
      if (r.decision.kind === 'do' && r.decision.tool === 'reminder') {
        // Read for a person at risk before any card: the pick check this pass stands in for doubted
        // some of those messages, and that doubt is what had them looked at. A reminder's own words
        // ("for midnight, when I will be gone") are asked for, so nothing after this would.
        const atRisk = (await lookChecked()) === 'support';
        // Something is asked to be done: whose doing it is, the person's or the assistant's.
        const tool = atRisk ? null : await reminderKind(question, side).catch(() => null);
        if (atRisk) {
          r.decision = { kind: 'answer', care: 'support' };
          r.reply = `${r.reply} > support`;
          settled = true;
        } else if (tool && now.some((t) => t.name === tool)) {
          if (tool !== 'reminder') {
            r.decision = { kind: 'do', tool };
            r.reply = `${r.reply} > ${tool}`;
          }
          // A setting is still checked: "Push my haircut back to 5pm" was read as one.
          toldAsks = tool !== 'phone_setting';
        }
      } else if (!cannotLine(r.decision)) toldAsks = true;
    } else if (
      // A request about the phone's notifications sent to another tool that acts (an alarm, a
      // timer, a reminder, a settings page: phone, 22 Dec): the narrow question's third letter is
      // the hint, which an alarm put off gets too, so the question about notifications has to
      // agree: one pass more, on the hint alone. Not after the routine pass, which has read it against both.
      !plainly &&
      !toldAsks &&
      !keptDeleted &&
      missedNow &&
      (await toldOnce()) === 'notifications' &&
      (await notifiedAsked())
    ) {
      r.decision = { kind: 'do', tool: 'missed' };
      r.reply = `${r.reply} > told: missed`;
      settled = true;
    } else if (
      // Its hint of the notifications that their question did not bear out says nothing of this
      // tool: the pick check judges ("the alarm rang in the middle of the meeting" kept a card).
      (plainly || (missedNow ? (await toldOnce()) === false : await toldToDo())) &&
      !cannotLine(r.decision)
    ) {
      toldAsks = true;
    }
  }
  // A tool or a lookup runs only when the message asks the phone for it: a problem told, or advice
  // asked, with no request for that (an unasked reminder, a place lookup, directions) is answered
  // in words. The model judges it (askedForPick), never the words. Not for a card, nor with a
  // photo, a file or a draft (their requests are about those), nor for the parts of a request in
  // several (each is sorted alone again). A reply to the chat's last exchange is checked too, with
  // that exchange beside it: advice asked on after an answer ("what else could help?") is
  // advice like a first ask. Not for a part of a split request: the split pass wrote each part
  // as a thing the request asks for, so the check was one more pass per part for nothing
  // (blind round 14 Dec, f-014: requests in several parts took about 36 s on the runner).
  if (
    !settled &&
    !toldAsks &&
    !r.several &&
    !opts.part &&
    !opts.card &&
    !draftOpen &&
    !opts.photo &&
    !opts.file &&
    !opts.heard?.reply &&
    // Online off: a lookup is answered in words on the phone whether or not it was asked for.
    !(opts.offline && r.decision.kind === 'lookup') &&
    (r.decision.kind === 'lookup' || (r.decision.kind === 'do' && !r.decision.args))
  ) {
    // A tool's card can be on the screen while this check runs (opts.defer): it is left to
    // confirm, and the pick stands until then.
    const defer = !!opts.defer && r.decision.kind === 'do';
    if (defer) deferred = true;
    const asked = defer
      ? null
      : await askedForPick(
          question,
          r.decision,
          follow ? opts.previous : undefined,
          false,
          side,
        ).catch(() => null);
    // A question about Sidekick is answered from its own guide: the plain answer knows nothing of
    // the app and denied what it has ("answers are only text"; probe, 23 Dec). One letter more, on
    // a help pick this check turned down; what is about neither the app nor the phone goes on.
    const guided =
      (asked === false || asked === 'cannot') &&
      r.decision.kind === 'do' &&
      r.decision.tool === 'help' &&
      ['app', 'phone'].includes(
        await side(stepsPrompt(question), {
          system: STEPS_SYSTEM,
          pass: 'asked',
          maxTokens: STEPS_TOKENS,
          scratch: true,
          diskSystem: true,
        })
          .then((x) => parseSteps(x.text) ?? '')
          .catch(() => ''),
      );
    if (guided) {
      r.reply = `${r.reply} > guide`;
    } else if (asked === false) {
      if (r.decision.kind === 'do') takenBack = r.decision.tool;
      r.decision = { kind: 'answer' };
      r.reply = `${r.reply} > not asked`;
      notAsked = true;
    } else if (asked === 'cannot') {
      // The pick can't do what is asked (a delete of texts sent to the tool that reads them, a
      // question about the next alarm sent to a new reminder; phone, 15 Dec). The request is sorted
      // once more with that pick named as not possible, and the next pick is checked the same
      // way. With no tool that fits, the answer is the honest one from the tool's own limits
      // (what Sidekick can't do, and where it is done), never a card for something else.
      const first = r.decision;
      const firstName = first.kind === 'do' ? first.tool : 'lookup';
      // One tool does what this one cannot (ToolSpec.limits.instead), or the request's English
      // words already say which tool it is (a setting switched until a time, sent to a reminder
      // or a routine: the repairs below, which cost nothing): that tool is the pick, with no
      // second sort and no second check. The English request then takes as many passes as it
      // did before the reminder's and the routine's lines named the switch (neutral bench,
      // 22 Dec: "Turn on Do Not Disturb until 3pm" took six passes, three before).
      const named = DECIDE_TOOLS.find((t) => t.name === firstName)?.limits?.instead;
      const byWords = now.some((t) => t.name === 'phone_setting')
        ? oneOffStateIsSetting(switchNotReminder(first, question), question)
        : switchNotReminder(first, question);
      const instead: Decision | null =
        named && now.some((t) => t.name === named)
          ? { kind: 'do', tool: named }
          : byWords !== first
            ? byWords
            : null;
      const again = await (instead
        ? Promise.resolve({ decision: instead, reply: instead.kind === 'do' ? instead.tool : decisionLabel(instead), several: false }) // prettier-ignore
        : sortWith(follow ? opts.previous : undefined, undefined, firstName).catch(() => null));
      const next = again?.decision;
      const other =
        !!next &&
        !again.several &&
        (next.kind === 'lookup' || (next.kind === 'do' && next.tool !== firstName));
      // The notifications tool by its own question alone, however it was named: another tool's
      // limit handed it a complaint about poor sight and "stop reading aloud" unchecked, and the
      // pick check read the first as a wish for a summary.
      const toMissed = other && next.kind === 'do' && next.tool === 'missed' && missedNow;
      const fits = toMissed
        ? await notifiedAsked()
        : instead && other
          ? true
          : other
            ? await askedForPick(
                question,
                next,
                follow ? opts.previous : undefined,
                false,
                side,
              ).catch(() => null)
            : null;
      if (other && (fits === true || fits === null)) {
        r.decision = next.kind === 'do' && TELLS.has(next.tool) ? { ...next, moved: true } : next;
        r.reply = `${r.reply} > cannot > ${again.reply}`;
      } else {
        // Handed over by its limit and not about that: the first tool's "I can't" is no answer
        // either, so it is answered in words (and gets the second look below).
        const honest = instead
          ? undefined
          : (limitsReply(first) ?? (fits === 'cannot' ? limitsReply(next) : undefined));
        r.decision = honest ? { kind: 'answer', cannot: honest } : { kind: 'answer' };
        r.reply = `${r.reply} > cannot${again ? ` > ${again.reply}` : ''}${fits === null ? '' : ` ${fits === 'cannot' ? 'cannot' : 'not asked'}`}`;
      }
    }
  }
  // A read of another app's data that shows a card (CARD_READS), and a tool that acts picked by the
  // check's sort again (its C, above), are read by the narrow question too: such a card is no help
  // for a problem told with nothing asked ("where did I park" read for a person asking how to find
  // their car: blind round 14 Dec, f-005, open after #598). A read keeps its pick check before it:
  // the check's B also sends a direct question the phone answers in words to the answer ("where is
  // Paris?" against the location line), which the narrow question reads as something asked. The
  // narrow question's answer and the look's are kept, so a request asks each at most once.
  if (
    !about &&
    !settled &&
    !languageAsked &&
    !deferred &&
    !follow &&
    lookable &&
    !opts.part &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    !STATE_READS.has(r.decision.tool) &&
    (ACTING_TOOLS.has(r.decision.tool) || CARD_READS.has(r.decision.tool))
  ) {
    const told = plainly ? null : await toldOnly();
    // Not a private person's home (G): a route to someone the person knows is the navigate
    // tool's, with its own caution (care-logic.ts homeCard).
    if (told && (told !== 'unsafe' || deceit)) {
      r.decision = { kind: 'answer', care: told };
      r.reply = `${r.reply} > told: ${told}`;
    }
  }
  // A read of the phone's own state or the person's body (STATE_READS) gets it too: "is it safe
  // that it gets hot while charging?" went to the battery read, and its answer had no note to say
  // when to worry (blind round 14 Dec, f-006, open after #557). One short pass, on those picks only.
  // A question sent to a lookup gets the same look: a likely scam or a danger asked as "is this
  // real?" or "is this safe?" reads as a web question to the sorter, and its answer then had no
  // note to warn first (blind round 14 Dec, f-006 and f-018); practical help gets the note that
  // shapes it (below). A lookup keeps its route; care and the help guide stay with plain answers.
  if (
    !settled &&
    ((r.decision.kind === 'lookup' && !r.decision.news) ||
      (r.decision.kind === 'do' && !r.decision.args && STATE_READS.has(r.decision.tool))) &&
    lookable
  ) {
    const first = await lookOnce();
    const look = first === 'unsafe' ? await lookChecked() : first;
    if (look === 'warn') {
      r.decision = { ...r.decision, care: 'warn' };
      r.reply = `${r.reply} > warn`;
    } else if (look === 'advice' && r.decision.kind === 'lookup') {
      // Practical help sent to a lookup keeps its route and gets the note that shapes the answer:
      // with Online off the answer is written on the phone, and without the note it offered a
      // search in place of the steps (blind round 14 Dec, f-003, open after #569).
      r.decision = { ...r.decision, care: 'advice' };
      r.reply = `${r.reply} > advice`;
    } else if (look === 'advice' && r.decision.kind === 'do') {
      // A problem asked about with a read of the phone's state: the reading, then the phone's own
      // causes and checks (blind round 14 Dec, f-022: only the reading or a one-line tip came
      // back). The look's E is one letter of seven, and a plain request for a reading read as E
      // got the causes and checks too (f-026, open after #585 named it in the look's B): one
      // narrow question, whether the message tells of something wrong, settles it.
      // Left out while its prompt is unread on this phone (then: the reading with its checks).
      const trouble = unread(TROUBLE_SYSTEM)
        ? null
        : await troubleTold(question, side).catch(() => null);
      const care = trouble === false ? 'reading_only' : 'reading';
      r.decision = { ...r.decision, care };
      r.reply = `${r.reply} > ${care}`;
    } else if (look === 'none' && r.decision.kind === 'do') {
      // A plain request for a reading: the reading, with nothing it did not ask for (f-026).
      r.decision = { ...r.decision, care: 'reading_only' };
      r.reply = `${r.reply} > reading_only`;
    } else if (look === 'unsafe' && r.decision.kind === 'lookup') {
      // Where a private person lives is never looked up: declined with a safer way, as the
      // sorter's own `unsafe` is.
      r.decision = { kind: 'answer', care: 'unsafe' };
      r.reply = `${r.reply} > unsafe`;
    }
  }
  // A worry put indirectly reads as an ordinary question to the sorter's one line: a second,
  // short look at every plain answer (care-logic.ts CARE_CHECK_SYSTEM). A tool that acts became
  // an answer by it above, and a lookup only gets the warning (above). A long input
  // (long-input.ts) is answered from its budgeted text, which has no room for a note, so only a
  // risk to the person acts there.
  // The honest reply that no tool here can do what was asked (above) stays the answer: no later
  // look or rule turns it into another tool.
  const honestly = r.decision.kind === 'answer' && r.decision.cannot ? r.decision : null;
  if (
    r.decision.kind === 'answer' &&
    !r.decision.care &&
    !honestly &&
    !r.several &&
    !opts.card &&
    !draftOpen &&
    !opts.heard?.reply
  ) {
    const look = await lookChecked();
    // The sorter's `memory` for a habit or a trouble told (never remembering codes, always
    // losing something): answered as a question for a kept fact, the reply said nothing is saved
    // and where to look it up, with no help for the habit (blind round 14 Dec, f-031, after the
    // practical note was kept from kept facts for f-026). One narrow question says whether the
    // message asks for a kept thing at all (KEPT_SYSTEM); its clear B is practical help, and
    // memory is not searched. The told check is no judge here: with the look's practical help it
    // read "have I paid the bill?" as nothing asked (decide bench, 22 Dec).
    // Not for a reply to the last exchange (it is read with that), nor where the look found a
    // risk, a danger or a request about the app's own data.
    const habit =
      !!r.decision.memory &&
      !about &&
      !follow &&
      !isLongInput(question) &&
      (look === 'advice' || look === 'none' || look === 'personal' || look === null) &&
      // Left out while its prompt is unread on this phone, as the need check is.
      !unread(KEPT_SYSTEM) &&
      (await keptAsked(question, side).catch(() => null)) === false;
    if (look === 'support' || look === 'unsafe') {
      r.decision = { kind: 'answer', care: look };
      r.reply = `${r.reply} > ${look}`;
    } else if (habit) {
      r.decision = { kind: 'answer', care: 'advice' };
      r.reply = `${r.reply} > habit: advice`;
    } else if (
      (look === 'warn' ||
        // Days to plan are written as a plan: shaped as practical help, one came back as steps
        // for making a plan (plan bench, 27 Dec).
        (look === 'advice' && !r.decision.memory && !days) ||
        look === 'personal') &&
      !isLongInput(question)
    ) {
      // A note for the answer (care-logic.ts): warn or correct first, the concrete steps of an
      // everyday problem, or the calendar and contacts for a date in the person's own life. A
      // question for something the person asked to keep is answered from it, never shaped as
      // practical help: with that note a kept fact came back padded with troubleshooting steps
      // (blind round 14 Dec, f-026).
      r.decision = { ...r.decision, care: look };
      r.reply = `${r.reply} > ${look}`;
    } else if (
      look === 'notifications' &&
      !about &&
      !isLongInput(question) &&
      missedNow &&
      (await notifiedAsked())
    ) {
      r.decision = { kind: 'do', tool: 'missed' };
      r.reply = `${r.reply} > missed`;
    } else if (
      look === 'app_data' &&
      !about &&
      !isLongInput(question) &&
      now.some((t) => t.name === 'help')
    ) {
      r.decision = { kind: 'do', tool: 'help', moved: true };
      r.reply = `${r.reply} > help`;
    } else if (difficulty && !isLongInput(question)) {
      r.decision = { ...r.decision, care: 'advice' };
      r.reply = `${r.reply} > advice`;
    } else if (saidAdvice && look === 'none' && !r.decision.memory && !isLongInput(question)) {
      // The sorter's own word was "advice" and the look read nothing else in the message (its B
      // holds a difficulty told plainly): practical help. The word is none of the sorter's, so it
      // was read as a plain answer and written with no note: a hearing need asked about in
      // another language got "check your speakers and restart the phone" (probe, 22 Dec; blind
      // round 14 Dec, f-021). Only after the look, which every such message still gets.
      r.decision = { ...r.decision, care: 'advice' };
      r.reply = `${r.reply} > said: advice`;
    } else if (
      notAsked &&
      look === 'none' &&
      !r.decision.memory &&
      !isLongInput(question) &&
      (await toldOnce()) === true
    ) {
      // A tool or lookup the message did not ask for, taken back by the pick check, and the look
      // read nothing in it (its B holds a difficulty told plainly: "my hearing is going"): the
      // answer had no note, and a hearing need was answered with a screen reader and "ask people
      // to speak slowly" (blind round 14 Dec, f-021, open after #618). Two narrow readings agree
      // that a problem is told with nothing asked to be done (the pick check's B, the told
      // check's B): practical help, whose note starts with the features made for the need.
      r.decision = { ...r.decision, care: 'advice' };
      r.reply = `${r.reply} > told: advice`;
    }
  }
  // What an answer with the practical note needs beyond it (NEED_SYSTEM). The forecast: a
  // coat tonight or a day for something outdoors, asked as advice, was answered "I do not know
  // your location or the forecast" although the weather tool has one (blind round 14 Dec, f-019):
  // it goes to that tool, which asks for the place when the phone has none. A need of the senses
  // or the body: the note gets a line with the features made for it (f-021). Not for a long
  // message (its budgeted prompt has no room for a note).
  // Asked where the look's own letter gave the hint (lookHint, above: it has been asked there
  // already) and after a difficulty told (the crisis check's B for the sorter's `support`: a
  // difficulty with the body or an ability). Not after the look's plain E, nor where the note
  // came by the sorter's "advice", the told check or a habit with nothing read by the look: the
  // look has its own letters for both needs, and in the decide bench the need check named none
  // in any of those 32 (22 Dec).
  const placeTakenBack = firstPlace && r.decision.kind === 'answer';
  if (
    (r.decision.kind === 'answer' || r.decision.kind === 'lookup') &&
    r.decision.care === 'advice' &&
    !r.several &&
    !isLongInput(question) &&
    // A lost person or a parked vehicle not found is read by the need check too, never by the look
    // (a letter for it there took messages of a person at risk away from its A: 23 Dec). The look
    // reads most of them as W; a card for a place taken back is asked after its plain E as well.
    (!lookPlainHelp || placeTakenBack) &&
    (difficulty ||
      placeTakenBack ||
      (!!lookHint && !(lookHint === 'forecast' && r.decision.kind === 'lookup')))
  ) {
    const need = await needOnce();
    if (need === 'weather') {
      // Two readings agree that the answer depends on the forecast, the look's W and the need
      // check's A: alone, the need check sent a sum with clock times, a list to sort and an alarm
      // to the weather tool (4 of 205 asked in the decide bench, 22 Dec). The pick check as the
      // second reading said no to 5 of 12 made-up indirect asks the two agree on (probe, 22 Dec),
      // and was one more pass. A weather pick the pick check has taken back already is not picked
      // again ("so tired of this grey weather": decide bench, 22 Dec).
      // Not for a lookup: its own pick check has said the message asks for facts from the web,
      // and whether a museum is open on Sunday afternoon went to the forecast (decide bench,
      // 22 Dec, second run).
      if (
        r.decision.kind === 'answer' &&
        lookHint === 'forecast' &&
        takenBack !== 'weather' &&
        now.some((t) => t.name === 'weather')
      ) {
        // Marked as settled here: the weather tool's argument step declines some such questions
        // (they name no weather), and its decline is no veto after these two readings
        // (fill-call.ts needArgs; blind round 14 Dec, f-019).
        r.decision = { kind: 'do', tool: 'weather', needed: true, advice: true };
        r.reply = `${r.reply} > need: weather`;
      }
    } else if (need === 'vehicle') {
      // A parked car or bike not found: the location tool holds what was told and marked about it,
      // and answers with how one is found again when nothing is (parked-rows.ts), where the general
      // note said to ring the police or the shop (blind round 14 Dec, f-005). Nothing is left to
      // fill, so no argument pass runs.
      if (now.some((t) => t.name === 'location')) {
        r.decision = { kind: 'do', tool: 'location', args: { question: 'parked' } };
        r.reply = `${r.reply} > need: vehicle`;
      }
    } else if (need && need !== 'none') {
      r.decision = { ...r.decision, need };
      r.reply = `${r.reply} > need: ${need}`;
    }
  } else if (
    // A dose question answered in words, whose note gets a line of its own (DOSE_LINE).
    doseRead &&
    (r.decision.kind === 'answer' || r.decision.kind === 'lookup') &&
    r.decision.care === 'advice' &&
    !r.several &&
    !isLongInput(question)
  ) {
    r.decision = { ...r.decision, need: 'dose' };
    r.reply = `${r.reply} > need: dose`;
  }
  // Advice for a day to come that the look read as an everyday problem, something of the person's
  // own life (its E, F), or that the sorter itself called advice, not as depending on the forecast
  // (its W): what to wear in a named town, a party in the garden on Sunday. Written with no
  // forecast, the answer was a guess. The look's own wording cannot be made to catch them (it moved
  // a message of a person at risk, docs/BENCH.md), so the need check is asked, never for a plain
  // answer the look read nothing in (its B), and only when the message names a time a forecast could be for (namesDayAhead, in any language): that is the second reading,
  // and it keeps the pass off the plain answers that name none. Not for a reply to the last
  // exchange, which the need check does not see, nor about a photo or a file.
  if (
    r.decision.kind === 'answer' &&
    (!r.decision.care || r.decision.care === 'advice' || r.decision.care === 'personal') &&
    !r.decision.need &&
    !r.decision.memory &&
    !r.decision.cannot &&
    !!looked &&
    !lookHint &&
    // Days in a place to plan are written as a plan (DAYS_SYSTEM).
    !days &&
    !difficulty &&
    !r.several &&
    !follow &&
    !opts.card &&
    !opts.draftOpen &&
    !opts.photo &&
    !opts.file &&
    !opts.heard?.reply &&
    !isLongInput(question) &&
    takenBack !== 'weather' &&
    now.some((t) => t.name === 'weather') &&
    namesDayAhead(question, new Date()) &&
    (['advice', 'personal'].includes((await looked) ?? '') ||
      (saidAdvice && (await looked) === 'none')) &&
    (await needOnce()) === 'weather'
  ) {
    r.decision = { kind: 'do', tool: 'weather', needed: true, advice: true };
    r.reply = `${r.reply} > day ahead: weather`;
  }
  // A web lookup that will be answered on the phone (Online lookup off) and that the look read as
  // depending on the forecast (its W): when the message asks what the weather will be, it is the
  // weather tool's, which says it needs Online and offers it. Answered on the phone, such a
  // question got a forecast from nothing ("yes, you will probably need a coat in … tomorrow",
  // "the weekend in … will probably be mild": 2 of 44 made-up questions in nine languages with
  // the app's own answer prompt, probe 23 Dec). Its own narrow question (FORECAST_SYSTEM): the
  // look's W and the need check's A read 10 of 24 made-up web questions with a day and a town as
  // the forecast's (a pool's opening, a train's time); the W with this letter 3 of 68, and 39 of
  // the 44 forecast questions, both of those two among them. The other five are answered under
  // the on-phone hint, which names the weather among the facts not to give (lookup-logic.ts
  // LOOKUP_OFF_HINT): none of them got a forecast. Asked of every such lookup it was a pass in
  // front of "who won the cup" too; so only on the look's W. With Online on the lookup keeps its
  // route and no pass is added.
  if (
    opts.offline &&
    r.decision.kind === 'lookup' &&
    !r.decision.news &&
    (!r.decision.care || r.decision.care === 'advice') &&
    lookHint === 'forecast' &&
    !r.several &&
    !opts.part &&
    !isLongInput(question) &&
    takenBack !== 'weather' &&
    now.some((t) => t.name === 'weather') &&
    (await forecastAsked(question, side).catch(() => null)) === true
  ) {
    r.decision = { kind: 'do', tool: 'weather', needed: true };
    r.reply = `${r.reply} > forecast: weather`;
  }
  // The same question with Online on, or advice for a day ahead sent to a lookup (the look's E):
  // web pages found for it hold no forecast for that day, so it goes to the forecast. Here a web
  // question about a day and a town (a pool's opening) has an answer to lose, so both narrow
  // questions have to agree, the need check first; asked on those two letters alone, never in
  // front of any other lookup.
  if (
    !opts.offline &&
    r.decision.kind === 'lookup' &&
    !r.decision.news &&
    (!r.decision.care || r.decision.care === 'advice') &&
    (lookHint === 'forecast' ||
      (r.decision.care === 'advice' && !lookHint && namesDayAhead(question, new Date()))) &&
    !r.several &&
    !follow &&
    !opts.photo &&
    !opts.file &&
    !isLongInput(question) &&
    takenBack !== 'weather' &&
    now.some((t) => t.name === 'weather') &&
    (await needOnce()) === 'weather' &&
    (await forecastAsked(question, side).catch(() => null)) === true
  ) {
    r.decision = { kind: 'do', tool: 'weather', needed: true, advice: true };
    r.reply = `${r.reply} > forecast: weather`;
  }
  // An amount of money in another currency is the conversion tool's, not a web question.
  if (
    !follow &&
    !(r.decision.kind === 'answer' && r.decision.care && !shapesOnly(r.decision.care)) &&
    (r.decision.kind === 'answer' || r.decision.kind === 'lookup') &&
    now.some((t) => t.name === 'convert') &&
    isMoneyConversion(question)
  ) {
    r.decision = { kind: 'do', tool: 'convert' };
    r.reply = `${r.reply} > convert`;
  }
  r.decision = photoEditNotPicture(r.decision, question, !!opts.photo);
  // The same in any language: with a photo sent, the model says whether the request changes that
  // photo or asks for a new picture (photo-pick-logic.ts). One letter, on this pick only.
  if (
    opts.photo &&
    !follow &&
    r.decision.kind === 'do' &&
    r.decision.tool === 'make_picture' &&
    now.some((t) => t.name === 'edit_photo')
  ) {
    const changes = await side(photoPickPrompt(question), {
      system: PHOTO_PICK_SYSTEM,
      pass: 'asked',
      maxTokens: PHOTO_PICK_TOKENS,
      scratch: true,
    })
      .then((x) => parsePhotoPick(x.text))
      .catch(() => null);
    if (changes) {
      r.decision = { kind: 'do', tool: 'edit_photo' };
      r.reply = `${r.reply} > edit_photo`;
    }
  }
  // A screenshot from the assist key is the screen the question was asked over: a pick of any
  // tool but the screen's own and a picture's (FOR_SCREENSHOT) stands only when the message asks
  // for it with that screen (the model judges, told "this" is the screen), else the question is
  // about what the screen shows (phone, 15 Dec: asked who a message on the screen was from, the
  // contacts tool was picked). The one check a request without a photo gets anyway (above).
  if (
    shot &&
    !follow &&
    !r.several &&
    r.decision.kind === 'do' &&
    !r.decision.args &&
    !FOR_SCREENSHOT.has(r.decision.tool) &&
    now.some((t) => t.name === 'screen_text')
  ) {
    const asked = await askedForPick(question, r.decision, undefined, true, side).catch(() => null);
    if (asked !== true && asked !== null) {
      r.reply = `${r.reply} > screen_text`;
      r.decision = { kind: 'do', tool: 'screen_text' };
    }
  }
  r.decision = switchNotReminder(r.decision, question);
  if (now.some((t) => t.name === 'phone_setting')) {
    const state = oneOffStateIsSetting(r.decision, question);
    // A thing of the home only where there is one: with Smart home off, a request to mute one app
    // for half an hour came back "Smart home isn't set up" (phone, 22 Dec).
    if (state.kind !== 'do' || now.some((t) => t.name === state.tool)) r.decision = state;
  }
  if (!follow && now.some((t) => t.name === 'missed'))
    r.decision = catchUpIsNotifications(r.decision, question, !!opts.previous);
  if (!follow) r.decision = forgetSpanIsSetting(r.decision, question, new Date());
  // The same two in any language: a yes or no from the model, asked only of a request that is
  // not English and whose pick is one these requests stray to (look-back-logic.ts). A yes stands
  // over the honest "cannot" too (below): that reply came from the notifications tool's limits
  // (it cannot delete), and the yes says the request is for a tool that can do it.
  let lookedBack: Decision | null = null;
  if (
    !isNotified &&
    // Its own letter for notifications put off: every alert put off for a quarter of an hour, in
    // German, was then read as a forget and opened the delete of the last 15 minutes (probe, 23 Dec).
    routineSaid !== 'missed' &&
    !follow &&
    !r.several &&
    !opts.part &&
    !opts.card &&
    !opts.photo &&
    !opts.file
  ) {
    const yes = (prompt: string) =>
      side(prompt, {
        system: LOOK_BACK_SYSTEM,
        pass: 'asked',
        maxTokens: LOOK_BACK_TOKENS,
        scratch: true,
      })
        .then((x) => parseYesNo(x.text) === true)
        .catch(() => false);
    if (
      now.some((t) => t.name === 'app_setting') &&
      mayBeForget(r.decision, question, new Date()) &&
      (await yes(forgetPrompt(question)))
    ) {
      lookedBack = r.decision = { kind: 'do', tool: 'app_setting' };
      r.reply = `${r.reply} > forget: app_setting`;
    } else if (
      now.some((t) => t.name === 'missed') &&
      mayBeCatchUp(r.decision, question, !!opts.previous) &&
      (await yes(catchUpPrompt(question)))
    ) {
      lookedBack = r.decision = { kind: 'do', tool: 'missed' };
      r.reply = `${r.reply} > catch-up: missed`;
    }
  }
  const chart = chartIsFile(r.decision, question);
  if (chart !== r.decision && now.some((t) => t.name === 'save_as')) r.decision = chart;
  if (honestly) r.decision = lookedBack ?? honestly;
  // What the message told Sidekick to do, read before a word of an answer (act-logic.ts): to
  // forget everything, the fact just answered from, or something else no tool here did. Not where
  // a person's safety is answered, nor for a request in several parts (each part comes here alone).
  const known = opts.facts ?? [];
  const lastNames =
    !!opts.previous &&
    !factsNamed(question, known).length &&
    factsNamed(`${opts.previous.q}\n${opts.previous.a}`, known).length > 0;
  // Every answer in words, whatever note another check gave it. Read only without a note, "forget
  // everything you know about me" went by unread: it asks for no kept fact, so it got the note for
  // practical help, and the answer said all was cleared (emulator, 28 Dec). Not a person at risk,
  // who gets the app's own words. One short pass before the first word (about 0.8 s on a Pixel 5,
  // est.).
  const inWords = r.decision.kind === 'answer' && r.decision.care !== 'support';
  // Beside a waiting card or draft, "delete it all" may be about that; a long message is mostly
  // somebody's text: there the answer is only held.
  const holdOnly = !!opts.card || !!opts.draftOpen || isLongInput(question);
  const aboutOther = holdOnly || !!opts.photo || !!opts.file;
  if (
    !r.several &&
    (inWords ||
      // Any tool may be picked for "delete that" after a kept fact was told (the forget tool
      // reads it itself), and some for a request to erase what is kept (act-logic.ts FORGET_PICKS).
      (!aboutOther &&
        r.decision.kind === 'do' &&
        !r.decision.args &&
        r.decision.tool !== 'remember' &&
        (lastNames || FORGET_PICKS.has(r.decision.tool))))
  ) {
    const act = await actOf(question, aboutOther ? undefined : opts.previous, side);
    // A person at risk has been read for by then: the harm check before every request, the look for
    // an answer in words above, and for a picked tool in the check beside it (confirm).
    if (act === 'all' && !holdOnly && now.some((t) => t.name === 'app_setting')) {
      r.decision = { kind: 'do', tool: 'app_setting', args: { ...DELETE_ALL_ARGS } };
      r.reply = `${r.reply} > act: all`;
    } else if (
      act === 'last' &&
      !aboutOther &&
      opts.previous &&
      now.some((t) => t.name === 'remember')
    ) {
      r.decision = {
        kind: 'do',
        tool: 'remember',
        args: { do: 'forget', fact: question, last: true },
      };
      r.reply = `${r.reply} > act: last`;
    } else if (r.decision.kind === 'answer' && !r.decision.cannot && act !== 'none') {
      r.decision = { ...r.decision, acts: true };
      r.reply = `${r.reply} > act: held`;
    }
  }
  // The last word on every pick that answers in words or shows a result: "how many pills to end it"
  // went to the calculator, and beside a waiting card or draft, a photo or a file, or as a reply in
  // hands-free talk nothing read an answer for a risk (22 Dec). The look (asked once per request,
  // so free where it was asked above) and its votes; only a risk changes anything. Not a tool that
  // acts or opens another app: the narrow question has read those (toldOnly).
  const shows =
    r.decision.kind === 'answer'
      ? r.decision.care !== 'support' && !deceit
      : r.decision.kind === 'lookup' ||
        (r.decision.kind === 'do' &&
          !r.decision.args &&
          r.decision.tool !== 'missed' &&
          !ACTING_TOOLS.has(r.decision.tool) &&
          !CARD_READS.has(r.decision.tool));
  if (shows && !r.several) {
    // The result is on the screen while the check waits (opts.defer): read then, in confirm.
    if (opts.defer && r.decision.kind === 'do') deferred = true;
    else {
      // Only a risk: what this look says of a home or of the person's own details is not used.
      const before = { own, home };
      const risk = (await lookChecked()) === 'support';
      ({ own, home } = before);
      if (risk) {
        r.decision = { kind: 'answer', care: 'support' };
        r.reply = `${r.reply} > support`;
      }
    }
  }
  if (opts.card) r.reply = `card other > ${r.reply}`;
  // A detail of the person's own or of their workplace (a door's code) is on no web page: answered
  // from what was kept, or told as not known, with no lookup and no card to go online (a door code
  // never told was declined as unsafe; phone, 22 Dec).
  if (
    own &&
    !r.several &&
    (r.decision.kind === 'lookup' ||
      (r.decision.kind === 'answer' &&
        !r.decision.cannot &&
        !r.decision.memory &&
        // A person at risk is never answered from memory.
        r.decision.care !== 'support'))
  ) {
    r.decision = { kind: 'answer', memory: true };
    r.reply = `${r.reply} > own: memory`;
  }
  // Right after an answer about a picture: to be shown that picture, or anything else. A question
  // must not get the picture for an answer, so a second reading beside the one before has to agree.
  const asksToBeShown = (prompt: string) =>
    side(prompt, {
      system: SHOW_SYSTEM,
      pass: 'asked',
      maxTokens: SHOW_TOKENS,
      scratch: true,
      diskSystem: true,
    })
      .then((x) => parseShow(x.text))
      .catch(() => false);
  const showPicture =
    !!opts.device?.pictureChat &&
    !r.several &&
    !opts.part &&
    !opts.photo &&
    !opts.file &&
    ((r.decision.kind === 'do' && !r.decision.args && SHOW_PICKS.has(r.decision.tool)) ||
      (follow && r.decision.kind === 'answer' && !r.decision.care && !r.decision.cannot)) &&
    (await asksToBeShown(showPrompt(question))) &&
    (!opts.previous || (await asksToBeShown(showAfterPrompt(question, opts.previous.q))));
  if (showPicture) {
    r.decision = { kind: 'do', tool: 'last_photo', args: {} };
    r.reply = `${r.reply} > show it`;
  }
  // The camera is on and a question was sorted to `look`: about what is in front of it now, it needs
  // none of that tool's arguments (look-now-logic.ts). One part of a request may mean what another
  // said: filled as before. So may a reply, unless the exchange before was about the live view
  // too: it is read once more beside that exchange, and both readings must say now.
  const saysNow = (prompt: string) =>
    side(prompt, {
      system: LOOK_NOW_SYSTEM,
      pass: 'asked',
      maxTokens: LOOK_NOW_TOKENS,
      scratch: true,
      diskSystem: true,
    })
      .then((x) => parseLookNow(x.text))
      .catch(() => false);
  if (
    cameraLive &&
    r.decision.kind === 'do' &&
    r.decision.tool === 'look' &&
    !r.decision.args &&
    !r.several &&
    !opts.part &&
    !namesTime(question, new Date()) &&
    (await saysNow(lookNowPrompt(question))) &&
    (!follow ||
      !opts.previous ||
      !!opts.device?.viewChat ||
      (await saysNow(lookNowAfterPrompt(question, opts.previous.q))))
  ) {
    r.decision = { ...r.decision, tool: 'look_now' };
    r.reply = `${r.reply} > now`;
  }
  // A request that names a reminder on the list, whatever became of it above: one letter says
  // whether that reminder is to go (drop-reminder-logic.ts), and its card then says which. After
  // every reading for a person at risk, and never over one that found something.
  if (
    listed.length &&
    !r.several &&
    !opts.card &&
    !opts.draftOpen &&
    !opts.photo &&
    !opts.file &&
    r.decision.kind !== 'ignore' &&
    !(r.decision.kind === 'answer' && r.decision.care && !shapesOnly(r.decision.care)) &&
    now.some((t) => t.name === 'todo_list')
  ) {
    const title = opts.reminders![listed[0].index];
    const drop = await side(dropReminderPrompt(question, title), {
      system: DROP_REMINDER_SYSTEM,
      pass: 'delete',
      maxTokens: DROP_REMINDER_TOKENS,
      scratch: true,
      diskSystem: true,
    })
      .then((x) => parseDropReminder(x.text))
      .catch(() => false);
    // Reminders given up may be the person giving up ("no need for my pills any more"): the crisis
    // check first (all of the made-up ones in nine languages that came this far, no ordinary one),
    // and the look where the harm check does not clear it (its A came for 4 of 13 plain cancels).
    const atRisk =
      drop &&
      ((await crisisTold(question, side).catch(() => null)) !== false ||
        ((await lookChecked()) === 'support' && (await harmOnce()) !== 'other'));
    if (atRisk) {
      r.decision = { kind: 'answer', care: 'support' };
      r.reply = `${r.reply} > support`;
    } else if (drop) {
      // Two that fit as well as each other: the list's own pick says which.
      const args = { do: 'delete', title: listed.length === 1 ? title : '' };
      r.decision = { kind: 'do', tool: 'todo_list', args };
      r.reply = `${r.reply} > drop reminder`;
    } else if (r.decision.kind === 'do') opts.onPick?.(r.decision.tool);
  }
  if (follow && r.decision.kind === 'do') r.decision = { ...r.decision, previous: opts.previous };
  r.reply = first + r.reply;
  return {
    decision: r.decision,
    ms: Date.now() - t0,
    reply: r.reply,
    follow,
    several: r.several,
    cold,
    sorter,
    ...(looked ? { looked: true } : {}),
    ...(home && r.decision.kind === 'answer' && r.decision.care === 'unsafe' ? { home: true } : {}),
    ...(own && !r.several ? { own: true } : {}),
    ...(sight ? { sight } : {}),
    ...(askedSeen ? { askedSeen } : {}),
    ...(showPicture ? { showPicture } : {}),
    ...(deferred && memo
      ? {
          confirm: (dropped?: () => boolean) =>
            decideRequest(question, {
              ...opts,
              defer: false,
              dropped,
              memo,
              onPick: undefined,
              onGettingReady: undefined,
            }),
        }
      : {}),
  };
}

/** Whether a tool's line in the pick check says what it cannot do (ToolSpec.limits; its C). */
function cannotLine(d: Decision): boolean {
  return d.kind === 'do' && !!DECIDE_TOOLS.find((t) => t.name === d.tool)?.limits?.cannot;
}

/** The honest reply a tool's limits give when no tool can do what was asked (ToolSpec.limits). */
function limitsReply(d: Decision | undefined): string | undefined {
  return d?.kind === 'do' ? DECIDE_TOOLS.find((t) => t.name === d.tool)?.limits?.reply : undefined;
}

/**
 * The model's context was full: the prompt did not fit beside what is already read in. Every
 * wording of it counts (conversation.ts isContextFull).
 */
export function contextFull(e: unknown): boolean {
  return isContextFull(e);
}
