/**
 * The model-driven action layer (tools-logic.ts has the catalog). Once the model has chosen a
 * tool (decide.ts), it fills that tool's arguments; the call is checked against the schema and
 * run through the app's handlers (draft cards, read-back and countdowns). Words the model gives
 * a handler (times, places) are read by code that computes, never to guess what was meant.
 */
import { readingDo } from './reading-now';
import { currentRegion } from '@/engine/region';
import { MONTH_FIRST_COUNTRIES } from '@/integrations/date-words';
import { Linking } from 'react-native';
import {
  addContact,
  contactNumber,
  moveEventTo,
  noEventNamed,
  planDeleteEvents,
  changeOpenDraft,
  drafts,
  LEFT_WAITING,
  saidOfDraft,
  planIntent,
  planTelephony,
  readCalendar,
  readFreeTime,
  scheduleDraft,
} from './actions';
import { STATUS_PARTS, type StatusPart } from './app-status-logic';
import { feedbackIntent, supportEmail } from './feedback';
import { memoryTab } from './app-guide';
import { offerNewChat } from './new-chat';
import { controlInterpreter, openInterpreter } from './interpreter';
import { navigateOffline } from './online-queue';
import { askLlm } from './llm';
import {
  parseRangeReply,
  freeAsk,
  repairArgs,
  rangePrompt,
  ROUTER_SYSTEM,
  toolByName,
  wantsModelRange,
  pastDayRange,
} from './tools-logic';
import { runParsedCommand } from './quick-commands';
import { editCall, type EditCall } from './photo-edit-logic';
import { cameraAskFor } from './ask-camera-logic';
import { cameraChangeFor, lowPowerSettingFor } from './camera-settings-logic';
import { birthdayNamedIn, birthdayOfNamed, runExtra, storageRows } from '@/integrations/extras';
import type { Extra, RideApp, SearchApp } from '@/integrations/extras-logic';
import { alarmFromWords, type AlarmWords } from './alarm-words-logic';
import { CLOCK_CHECK_SYSTEM, CLOCK_PARTS_SYSTEM, withAlarmHalf } from './clock-half-logic';
import { installedAppLabels, runControl } from '@/integrations/phone-controls';
import { type CameraMode, openCameraApp } from '@/integrations/hand-off';
import { activityData, noteToolResult } from './activity';
import { answerApproval, confirmHome, gateTool } from './approvals';
import { riskOf } from './approval-logic';
import { logWord } from './log';
import { calendarFits, workedLine } from './calendar-fit';
import { asksNextAlarm, fitCall, ROUTE_MARKS } from './tool-fit-logic';
import { NAMING_SYSTEM } from './naming-pick-logic';
import { CALLER_SYSTEM, PAST_SYSTEM } from './caller-pick-logic';
import { FREE_SYSTEM, PART_SYSTEM } from './free-ask-logic';
import { dayNamed, fillCall, type FillContext, type ToolPick } from './fill-call';
import {
  deceptiveCall,
  OUTWARD_DECLINED,
  OUTWARD_SYSTEM,
  RECEIVED_SYSTEM,
  receivedAsked,
} from './outward-check';
import { noteToolStarting } from './action-started';
import { answerCard } from './continue-request';
import { nameFromModel } from '@/integrations/name-filter';
import { SNOOZE_DEFAULT_MIN } from './missed-logic';
import { END_SYSTEM, ON_SYSTEM, STATE_SYSTEM, SWITCH_SYSTEM } from './phone-state-logic';
import {
  ENGLISH_SYSTEM,
  FROM_SYSTEM,
  HOLD_SYSTEM,
  LATER_SYSTEM,
  type Notifying,
  whichNotifications,
} from './notification-scope-logic';
import { STORAGE_PART_SYSTEM } from './storage-part-logic';
import { ACCESS_SYSTEM, STOP_SYSTEM, STRAY_SYSTEM, WHOSE_SYSTEM } from './setting-fill-logic';
import {
  type Control,
  type PanelKind,
  RINGER_MODES,
  type RingerMode,
  VOLUME_STREAMS,
  type VolumeStream,
} from '@/integrations/phone-controls-logic';
import {
  STATUS_KINDS as PHONE_STATUS_KINDS,
  type StatusKind as PhoneStatusKind,
} from '@/integrations/phone-status-logic';
import { integrationsNative, type MediaCommand, messageThreads } from '@/integrations/native';
import type { Intent } from '@/integrations/parse';
import {
  eventMinutes,
  eventRemind,
  eventRepeat,
  resolveInvitees,
} from '@/integrations/calendar-logic';
import { parseDays } from '@/integrations/alarm-logic';
import { contactNameList, findContact, findContacts, hasName } from '@/integrations/contacts';
import { askWhichContact } from './clarify';
import { notEnglish } from './language-logic';
import {
  ASK_REMINDER_STOP,
  ASK_ROUTINE_STOP,
  ASK_SEND_WHEN,
  FILES_GO_NOW,
  ASK_WHO,
  askBeforeCall,
  askEventTime,
  askWhat,
  STAND_IN,
  THINGS_SYSTEM,
  noSuchEvent,
  WHO_ARGS,
} from './clarify-logic';
import { contactInPlace } from './care-logic';
import { tripText } from './trip-logic';
import { PHONE_HELP, PHONE_HELP_ONLY, PHONE_HELP_OPENED, STEPS_SYSTEM } from './steps-logic';
import { linksText } from './links-logic';
import { mayFind, stoppedReply } from './query-check';
import { isOn } from '@/integrations/prefs';
import {
  nameInDoubt,
  OWN_NAME_SYSTEM,
  ownNamed,
  ownNamePrompt,
  parseLocationQuestion,
  parsePlaceName,
  PLACE_NAME_SYSTEM,
  placeInDoubt,
  placeLabel,
  placeNamePrompt,
} from './location-logic';
import { phoneRows } from './phone-rows';
import { NO_PHONE_ROWS } from './phone-rows-logic';
import { parkedAnswerData } from './parked-data';
import { parkedUnknownRows } from './parked-rows';
import { SEND_WHEN_SYSTEM } from './send-when';
import { spanLabel, type RecapRequest } from '@/memory/recap-logic';
import type { MessageApp, PlannedAction } from '@/integrations/types';
import { HABIT_SYSTEM, REPEAT_PARTS_SYSTEM, SPACING_SYSTEM } from './repeat-parts-logic';
import { REPEAT_END_SYSTEM } from './repeat-end-logic';
import { MOVE_DAY_SYSTEM } from './move-day';
import { calendarSaid } from './calendar-said';
import { EVERY_DAY_SYSTEM, SAID_DAY_SYSTEM } from './said-day';
import { WHO_IN_CHAT_SYSTEM, WHO_NAMED_SYSTEM } from './who-named';
import { settledArgs, SPOKEN_TIME_SYSTEM } from './spoken-when';
import { type ReminderSet, remindersToSet, textToRead } from './reminder-set';
import { parseReminderRequest, parseWhen, readUntil } from '@/memory/followup-logic';
import {
  phoneSettingByCode,
  settingEnd,
  settingEndRead,
  wontGoBackNote,
} from '@/integrations/setting-end';
import { currencyCode } from '@/web/currency-logic';
import { onlyTime } from '@/memory/moment-words';
import { weatherPhrase } from '@/web/weather-logic';
import { geoPack } from './geo';
import { foldName, packFindAll, packFindIn, popPeople } from './geo-pack';
import type { WebSource } from '@/web/lookup-logic';
import {
  convertClock,
  englishPlace,
  englishPlacePrompt,
  holidaysTool,
  clockPlaces,
  sunMoonTool,
  timeInData,
  zonePlace,
  type InfoOutcome,
} from './info-tools';
import { aboutYou } from '@/memory/about-you';
import {
  addsNothing,
  parseSensitive,
  replaceCandidates,
  replacedBy,
  replacePrompt,
} from '@/memory/fact-extraction';
import { countMoments, listSpeakers, replaceFacts, savedFacts, saveFact } from '@/memory/store';
import { factsWithDetailFor } from './prompt-budget';
import {
  ASK_WHO_GETS,
  CARRIED_SYSTEM,
  carriedText,
  GETS_SYSTEM,
  type Kept,
  numberNamed,
  TEXT_SYSTEM,
  NUMBER_OF_SYSTEM,
  OWN_SYSTEM,
  OWNER_NAME_SYSTEM,
  STATEMENT_SYSTEM,
  WORDS_SYSTEM,
} from './carried';
import { pendingQuestions } from './pending-question';
import { lastAnswerText } from './last-answer';
import type { ResultCard } from './cards';
import {
  calculateCard,
  calculateTool,
  convertCard,
  convertTool,
  dateTool,
  timeInCard,
  timeInTool,
  timerRefusal,
  type DateArgs,
} from '@/integrations/compute';
import { runCode } from './sandbox';
import { SANDBOX_MISSING, sandboxReply } from './sandbox-logic';
import { numbersFromRequest } from './answer-check';
import { ingredientFromQuestion, NEEDS_INGREDIENT, needsIngredient } from '@/integrations/cooking';
import { translateCallArgs, translateRefusal } from '@/integrations/translate';
import { thingsToAdd, namedList, withListMark } from '@/integrations/reminders-logic';
import type { FindRequest } from './phone-search';
import { lookArgs, type LookArgs } from '@/memory/recall-logic';
import type { Measure } from '@/memory/ambient-logic';
import { resolveAttach, type AttachContext } from '@/integrations/share';
import { GATHERED, isAttachChoice, type ShareItem } from '@/integrations/share-logic';
import type { FileDo, SaveContent, SaveFormat, ScreenDo } from './device-tools-logic';
import type { FileAsk } from './save-as';
import type { HealthKind } from '@/integrations/health-logic';
import { t } from '@/i18n';
import type { HomeAction } from '@/integrations/home-assistant-logic';
import { parseTimeRangeRules, rememberRange, type TimeRange } from '@/memory/time-range';

/** What the assistant does with a routed request. */
export type RouteOutcome =
  /**
   * Say this (done, or an answer from a tool); link: a button under it that opens a screen;
   * done: set by a tool that acted at once (true: carried out), for the record of what
   * Sidekick did (activity.ts).
   */
  | {
      kind: 'reply';
      text: string;
      link?: { label: string; href: string };
      done?: boolean;
      /** The app asks back before the tool runs: the next message may answer it (asked-back.ts). */
      asks?: { tool: string; args: Record<string, unknown> };
      /**
       * The action's result is self-evident and the tool showed its own transient line (a chip
       * with Undo): the chat adds no answer bubble, and the model writes nothing. Set by the
       * tool from what it did, never from words.
       */
      quiet?: boolean;
      /** The same answer as a typed card the chat draws (cards.ts); the text stays its words. */
      card?: ResultCard;
    }
  /** A draft card or a done action: handled like a rule's plan (read-back, countdown). */
  | { kind: 'plan'; plan: PlannedAction }
  /** Run this canonical request through the rules (reminders, routines, location, weather). */
  /** [until]: a repeat's end the argument step gave (a reminder "until June"), ms. */
  | { kind: 'rules'; text: string; until?: number; set?: ReminderSet }
  /** The normal answer path (memory search, recaps), with any time span already remembered. */
  /**
   * Answer normally; clipboard: with the copied text added (extras.ts); recording: the saved
   * recording of the heard line it finds is shown with the answer, to play.
   */
  /**
   * about: a question about the app itself, answered from the part of the app guide the model
   * chose and the app's state now (app-guide.ts); look: from the live camera's view now; lastPhoto: from the last photo taken
   * or sent in the app.
   */
  | {
      kind: 'answer';
      clipboard?: boolean;
      recording?: boolean;
      about?: string;
      /** With about "settings": the one setting meant, if one. */
      setting?: string;
      /** Feedback about the app: a truthful reply, nothing kept. */
      feedback?: boolean;
      /** The camera, as the model asked it (recall-logic.ts LookArgs); true: what it sees now. */
      look?: LookArgs | true;
      lastPhoto?: boolean;
      /**
       * Raw rows a tool read for this question (what Sidekick did, the places around here):
       * put in the answer prompt for this one answer, and the model answers from them.
       */
      data?: string;
      /** An exact line the phone worked out that may not be what was asked (calendar-fit.ts). */
      worked?: string;
      /**
       * The rows are Sidekick's own records (its downloads): only the reading, with no warning or
       * checks from the second look.
       */
      own?: boolean;
      /** Source links shown under the answer (a live-info tool's sources). */
      web?: WebSource[];
      /** Memory notes go in after the data, a few of them, and the model chooses (a calendar miss). */
      withMemory?: boolean;
      /**
       * The tool's own source could not answer (OpenStreetMap failed or holds nothing there): the
       * question goes to the usual online lookup instead, and from there to the search window.
       */
      lookup?: boolean;
    }
  /**
   * A file with content still to be written (save_as with new content, or the attached file in
   * another format): the caller writes the content, then save-as.ts makes the file.
   */
  | { kind: 'make_file'; ask: FileAsk }
  /** Several web searches and a short report with sources (src/web/research.ts). */
  | { kind: 'research'; topic: string; news?: boolean; deep?: boolean }
  /** An edited copy of the photo sent with the request (photo-edit.ts). */
  | { kind: 'edit_photo'; edit: EditCall }
  /** A card to hand the photo sent with the request to Google Lens (actions.ts planLens). */
  | { kind: 'lens_search' }
  /** A new picture drawn on the phone from [prompt] (picture.ts). */
  | { kind: 'picture'; prompt: string }
  /** Translate [text] (empty: the text in the photo) into [to]: the assistant runs the model. */
  | { kind: 'translate'; text: string; to: string }
  | { kind: 'recap'; req: RecapRequest }
  /** A measure over the camera's kept frames (engine/ambient.ts). */
  | { kind: 'ambient'; req: { measure: Measure; thing: string; when: string } }
  /** A photo or file the user allowed, found and read (phone-search.ts). */
  | { kind: 'find'; req: FindRequest }
  /** The words on the screen asked about: read out, or added to the question (screen-read.ts). */
  | { kind: 'screen'; do: ScreenDo }
  /** The receipt in the photo sent, as rows for the sheet named (receipts.ts). */
  | { kind: 'receipt'; sheet: string };

export type RouteContext = {
  /** What "this" may mean for a message's attachment: the photo or file sent now (share.ts). */
  attach?: AttachContext;
  routine?: boolean;
  offRecord?: boolean;
  /**
   * The message tells of a trouble with what the tool reads (decide.ts: the look's practical help
   * beside a read of the phone, care `reading`): a reading that is one fixed line by code is given
   * as rows, so the answer can add the causes and checks, in the person's language.
   */
  trouble?: boolean;
  /** The chat holds nothing a "there" or an "it" could mean (a new chat, nothing recent). */
  chatEmpty?: boolean;
  /**
   * The message replies to the exchange before; [dealtWith]: this tool was used lately in the chat.
   * What it points at is then that, never something else on the phone.
   */
  pointsBack?: { dealtWith: boolean };
  /**
   * The chat's words a request may point back to (the exchange before and the recent things),
   * when known: a thing to act on that neither they nor the request name is a guess.
   */
  chatText?: string;
  /** The chat's last exchange, for a "forget that" right after an answer from a saved fact. */
  last?: { q: string; a: string };
  now?: Date;
  /** The model call; replaceable in tests. */
  ask?: (
    prompt: string,
    system: string,
    maxTokens: number,
    onText?: (full: string) => void,
  ) => Promise<string>;
  /** The approval card shown at the sorter's pick, which the real card replaces (approvals.ts postDraftCard). */
  draftGroup?: string;
  /** Resolves once the request has been read beside the card: false when it is declined. */
  cleared?: () => Promise<boolean>;
  log?: (line: string) => void;
};

const defaultAsk = async (
  prompt: string,
  system: string,
  maxTokens: number,
  onText: (full: string) => void = () => {},
) =>
  (
    await askLlm(prompt, null, onText, {
      system,
      maxTokens,
      scratch: true,
      pass: 'arguments',
      // The argument pass's own system prompt is on the way to every tool's card: kept read in
      // (25 tokens, ~0.4 s a request).
      cacheSystem: system === ROUTER_SYSTEM,
      // A tool's own argument prompt (fillAsk: the router's line, then the tool's): one of many,
      // so kept on disk, not in memory, where it would push the sorter's or the chat's out. Read
      // once per tool; after that only the request and the reply rule are read (~100 tokens, ~1.5 s, not 4-5 s).
      // The check of words that go to someone else (outward-check.ts) is on the way to every
      // message's and email's card: its fixed prompt is kept on disk too, not read afresh.
      // The things of a list add (clarify-logic.ts THINGS_SYSTEM) are on the way to that card:
      // kept on disk as well. So are the parts of an alarm's time said in words.
      diskSystem:
        (system !== ROUTER_SYSTEM && system.startsWith(ROUTER_SYSTEM)) ||
        system === OUTWARD_SYSTEM ||
        system === CARRIED_SYSTEM ||
        system === NUMBER_OF_SYSTEM ||
        system === WORDS_SYSTEM ||
        system === GETS_SYSTEM ||
        system === TEXT_SYSTEM ||
        system === STATEMENT_SYSTEM ||
        system === OWN_SYSTEM ||
        system === OWNER_NAME_SYSTEM ||
        system === WHO_NAMED_SYSTEM ||
        system === WHO_IN_CHAT_SYSTEM ||
        system === THINGS_SYSTEM ||
        system === SEND_WHEN_SYSTEM ||
        system === REPEAT_END_SYSTEM ||
        system === REPEAT_PARTS_SYSTEM ||
        system === SPACING_SYSTEM ||
        system === HABIT_SYSTEM ||
        system === CLOCK_PARTS_SYSTEM ||
        system === CLOCK_CHECK_SYSTEM ||
        system === FREE_SYSTEM ||
        system === PART_SYSTEM ||
        system === CALLER_SYSTEM ||
        system === NAMING_SYSTEM ||
        system === PAST_SYSTEM ||
        system === SPOKEN_TIME_SYSTEM ||
        system === SAID_DAY_SYSTEM ||
        system === EVERY_DAY_SYSTEM ||
        system === MOVE_DAY_SYSTEM ||
        system === RECEIVED_SYSTEM ||
        system === PLACE_NAME_SYSTEM ||
        system === OWN_NAME_SYSTEM ||
        // Whose notifications, and what a settings request asks for, on the way to their cards.
        system === FROM_SYSTEM ||
        system === STATE_SYSTEM ||
        system === END_SYSTEM ||
        system === ON_SYSTEM ||
        system === SWITCH_SYSTEM ||
        system === ENGLISH_SYSTEM ||
        system === HOLD_SYSTEM ||
        system === LATER_SYSTEM ||
        system === ACCESS_SYSTEM ||
        system === STOP_SYSTEM ||
        system === WHOSE_SYSTEM ||
        system === STORAGE_PART_SYSTEM ||
        system === STEPS_SYSTEM ||
        system === STRAY_SYSTEM,
    })
  ).text;

// Wave 2 tools, loaded on use: each reaches its own native module or the network.
/* eslint-disable @typescript-eslint/no-require-imports */
const lazy = {
  reminders: () => require('./reminders-tool') as typeof import('./reminders-tool'),
  forget: () => require('./forget-tool') as typeof import('./forget-tool'),
  notes: () => require('./notes-tool') as typeof import('./notes-tool'),
  notesStore: () => require('@/memory/notes') as typeof import('@/memory/notes'),
  followups: () => require('@/memory/followups') as typeof import('@/memory/followups'),
  routines: () => require('./routines-tool') as typeof import('./routines-tool'),
  automations: () =>
    require('@/integrations/automations') as typeof import('@/integrations/automations'),
  smartHome: () => require('./smart-home') as typeof import('./smart-home'),
  health: () => require('@/integrations/health') as typeof import('@/integrations/health'),
  brief: () => require('./brief') as typeof import('./brief'),
  mailbox: () => require('./mailbox-tool') as typeof import('./mailbox-tool'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const computed = (text: string | null, fail: string, card?: ResultCard | null): RouteOutcome => ({
  kind: 'reply',
  text: text ?? fail,
  ...(text !== null && card ? { card } : {}),
});

/** The Memory page asked for: who or how much is saved there, with a button that opens it. */
async function showSaved(page: string): Promise<RouteOutcome> {
  const { tab, label } = memoryTab(page);
  const link = { label: `Open ${label}`, href: `/memory?tab=${tab}` };
  if (page === 'people') {
    const people = (await listSpeakers().catch(() => []))
      .filter((p) => !p.isOwner)
      .map((p) => p.name ?? p.description ?? (p.labelNo != null ? `Person ${p.labelNo}` : null))
      .filter((n): n is string => !!n);
    const shown = people.slice(0, 20);
    const more = people.length - shown.length;
    // None saved: the question may have been "what do you know about me?", so the full overview
    // follows instead of a bare "no people".
    if (people.length)
      return {
        kind: 'reply',
        text: `People saved (${people.length}): ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}.`,
        link,
      };
  }
  // Any other page (the model may name Saved or Timeline for "what do you know about me?"): the
  // same full overview, with the button to the page it named, never just "X is a page of Memory".
  {
    // "What do you know about me?": every saved fact (not the first ten), what waits for a yes,
    // what else is kept and where, and how to take something out.
    const all = await savedFacts().catch(() => []);
    // A part that can't be read counts as none; the rest is still said.
    const or = async <T>(read: () => Promise<T>, none: T) => {
      try {
        return await read();
      } catch {
        return none;
      }
    };
    const [people, todos, notes, moments] = await Promise.all([
      or(() => listSpeakers(), []),
      or(() => lazy.followups().listFollowups(), []),
      or(() => lazy.notesStore().listNotes(), []),
      or(() => countMoments(0, Date.now()), 0),
    ]);
    return {
      kind: 'reply',
      text: aboutYou({
        saved: all.filter((f) => f.status === 'saved').map((f) => f.text),
        suggested: all.filter((f) => f.status === 'suggested').length,
        people: people.filter((p) => !p.isOwner).length,
        todos: todos.filter((f) => f.status === 'approved').length,
        notes: notes.length,
        moments,
      }),
      link,
    };
  }
}

/**
 * "Remember that …": the fact is saved; told again with another value ("the bins go out on
 * Tuesday" when Monday is saved, "no, my code is 9921"), it takes the place of the saved fact it
 * corrects and the reply says what it was. Which saved facts those are: the model's pick among
 * the ones sharing words with it, checked in code (fact-extraction.ts replacedBy).
 */
async function rememberFact(fact: string, ask: typeof defaultAsk): Promise<RouteOutcome> {
  const link = { label: 'Open saved facts', href: '/memory?tab=you' };
  if (!fact.trim()) return { kind: 'reply', text: 'What should I remember?' };
  const saved = (await savedFacts().catch(() => [])).filter((f) => f.status === 'saved');
  if (saved.some((f) => addsNothing(fact, f.text)))
    return { kind: 'reply', text: 'I already have that saved.', link };
  const candidates = replaceCandidates(
    fact,
    saved.map((f) => f.text),
  );
  let picked: Set<number> | null = null;
  if (candidates.length) {
    const reply = await ask(replacePrompt(fact, candidates), '', 20).catch(() => '');
    picked = parseSensitive(reply, candidates.length);
  }
  const old = replacedBy(fact, candidates, picked);
  if (!old.length) {
    await saveFact(fact);
    return { kind: 'reply', text: "Got it, I'll remember that.", done: true, link };
  }
  await replaceFacts(
    saved.filter((f) => old.includes(f.text)).map((f) => f.id),
    fact,
  );
  console.log(`[facts] a fact told again replaced ${old.length} saved`);
  return {
    kind: 'reply',
    text: `Updated. I had “${old.join('”, “')}” saved; now it is “${fact}”.`,
    done: true,
    link,
  };
}

async function runFeedback(text: string): Promise<RouteOutcome> {
  const intent = feedbackIntent(text);
  if (!intent || intent.type !== 'email')
    return { kind: 'reply', text: "Feedback isn't set up in this version of Sidekick." };
  // Email sending off: the mail app opens with the same draft (the user presses Send there).
  if (!isOn('email', 'send')) {
    const url = `mailto:${encodeURIComponent(supportEmail())}?subject=${encodeURIComponent(intent.subject)}&body=${encodeURIComponent(intent.body)}`;
    const ok = await Linking.openURL(url).then(
      () => true,
      () => false,
    );
    return {
      kind: 'reply',
      text: ok
        ? 'Your email app is open with the feedback ready. Press Send there.'
        : 'No email app is set up on this phone.',
    };
  }
  const plan = await planIntent(intent);
  return plan ? { kind: 'plan', plan } : { kind: 'reply', text: "I couldn't start the email." };
}

/**
 * A read-only tool can't have acted: a reply it gives is never marked as carried out, so it is
 * never written to the record of what Sidekick did as a deletion, a send or a change.
 */
/** Tools whose call may name another person's home (`home_of`). */
const HOME_TOOLS = new Set(['navigate', 'trip', 'app_search']);
/** Directions: a place that names one of the person's contacts is that contact's home. */
const ROUTE_TOOLS = new Set(['navigate', 'trip']);

/** The names the person gave places on this phone ("call this place Gran's"). */
async function savedPlaceNames(): Promise<string[]> {
  try {
    const { namedPlaces } =
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('@/memory/places-store') as typeof import('@/memory/places-store');
    return (await namedPlaces()).map((p) => p.name);
  } catch {
    return [];
  }
}

export function groundedOutcome(
  name: string,
  args: Record<string, unknown>,
  outcome: RouteOutcome | null,
): RouteOutcome | null {
  if (!outcome || outcome.kind !== 'reply' || !outcome.done) return outcome;
  return riskOf(name, args, toolByName(name)?.risk).risk === 'read'
    ? { ...outcome, done: false }
    : outcome;
}

/** Where the sorter sent alarms asked in words (alarm-words-logic.ts). */
const ALARM_SENT_TO = ['reminder', 'todo_list', 'event', 'move_event', 'answer'];

/**
 * "If my next alarm is before 6, move it to 6:15": the phone's next alarm against the hour said,
 * then one card with the new time and the alarm it replaces; both change only on its tap.
 */
async function moveNextAlarm(
  w: Extract<AlarmWords, { do: 'moveIfBefore' }>,
  question: string,
  ctx: RouteContext,
  now: Date,
): Promise<RouteOutcome | null> {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const at = (
    require('@/integrations/phone-status') as typeof import('@/integrations/phone-status')
  ).nextAlarmAt();
  /* eslint-enable @typescript-eslint/no-require-imports */
  if (at === undefined) return toolOutcome('alarm', { do: 'next' }, question, ctx, now);
  if (!at || at <= now.getTime())
    return { kind: 'reply', text: 'You have no alarm set, so I changed nothing.' };
  const d = new Date(at);
  const was = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (d.getHours() * 60 + d.getMinutes() >= w.before)
    return {
      kind: 'reply',
      text: `Your next alarm is at ${was}, not before that, so I left it.`,
    };
  const set = { do: 'set', time: w.time };
  const gate = await gateTool('alarm', { ...set, replaces: was }, ctx, toolByName('alarm')?.risk);
  if (!gate.ok) return { kind: 'reply', text: gate.text };
  noteToolStarting('alarm', set, toolByName('alarm')?.risk);
  await toolOutcome('alarm', { do: 'cancel', time: was }, question, ctx, now);
  const outcome = await toolOutcome('alarm', set, question, ctx, now);
  noteToolResult('alarm', set, outcome, ctx, now.getTime());
  return outcome;
}

/** Said to a "cancel that" when nothing of the chat's is left to cancel. */
export const NOTHING_TO_CANCEL =
  'There is nothing here waiting to be cancelled. To turn off an alarm, say which one.';

/**
 * Whether a call cancels an alarm nobody spoke of: it names none, and the message only replies to
 * an exchange that set none ([RouteContext.pointsBack]), or the phone has none set. "Cancel that"
 * with no card up put up a card to cancel an alarm in Clock (Pixel 5, 27 Dec). A request of its
 * own ("turn off my alarm") goes to the Clock app as before, also while one rings.
 */
function cancelsNothing(tool: string, a: Record<string, unknown>, ctx: RouteContext): boolean {
  if (tool !== 'alarm' || a.do !== 'cancel' || !ctx.pointsBack) return false;
  if ([a.time, a.hour, a.label].some((v) => v != null && v !== '')) return false;
  if (!ctx.pointsBack.dealtWith) return true;
  /* eslint-disable @typescript-eslint/no-require-imports */
  const status =
    require('@/integrations/phone-status') as typeof import('@/integrations/phone-status');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return status.nextAlarmAt() === 0;
}

/**
 * One validated call → what to do. Where every tool finishes: an action that was carried out
 * at once (or failed) is written to the record of what Sidekick did (activity.ts), unless the
 * request is off the record.
 */
export async function runTool(
  name: string,
  a: Record<string, unknown>,
  question: string,
  ctx: RouteContext,
  now: Date = new Date(),
): Promise<RouteOutcome | null> {
  // An alarm asked in words the sorter sent elsewhere is the alarm's own call from here on, so it
  // has the alarm's card like any other: run after the other tool's gate, an alarm was moved with
  // no card at all (Pixel 5, 22 Dec).
  const words =
    !ctx.routine && ['alarm', ...ALARM_SENT_TO].includes(name) ? alarmFromWords(question) : null;
  if (words?.do === 'moveIfBefore') return moveNextAlarm(words, question, ctx, now);
  if (words?.do === 'set' && name !== 'alarm') {
    name = 'alarm';
    a = { do: 'set', time: words.time, days: words.days };
  }
  // Words that would go to another person are read once first: a message that pretends to be
  // someone else to get money or details is declined before any card is shown (outward-check.ts).
  // A message the person got and asks about (is it real?) reads as deceptive words too: the
  // request is asked once more whether it shows a message received, and that one is answered in
  // words, the model's own judgement, not refused (comparison run 21 Dec, T28).
  if (!ctx.routine && (await deceptiveCall(ctx.ask ?? defaultAsk, name, a, question))) {
    if (await receivedAsked(ctx.ask ?? defaultAsk, question)) {
      console.log('[care] deceptive words in a message received: answered, not sent');
      return { kind: 'answer' };
    }
    console.log('[care] a message was declined: deceptive words');
    return { kind: 'reply', text: OUTWARD_DECLINED };
  }
  // The call is checked against its tool's declared contract (an alarm set needs a clock time)
  // before any card is shown (tool-fit-logic.ts).
  const fit = fitCall(name, a, undefined, question);
  if ('reply' in fit) return { kind: 'reply', text: fit.reply, asks: { tool: name, args: a } };
  // A call its own arguments say cannot help (a route to a place only described, to a home whose
  // address nobody said, or with no signal): answered in words from the fit's rows, with no card
  // (blind round 14 Dec, f-005 and f-032). A home saved under its name on this phone needs no
  // address: its route goes on.
  if ('advise' in fit) {
    const saved = fit.home ? contactInPlace(fit.home, await savedPlaceNames()) : null;
    if (!ctx.routine && !saved) return { kind: 'answer', data: fit.advise };
    a = Object.fromEntries(Object.entries(a).filter(([k]) => !ROUTE_MARKS.has(k)));
  } else a = fit.args;
  // Where another person lives (the call's `home_of`, filled by the model in any wording): one
  // card with a caution and the person's tap; it stands in for the app card, never beside it.
  const place = str(a.destination) || str(a.to) || str(a.query);
  const home =
    HOME_TOOLS.has(name) && !ctx.routine
      ? str(a.home_of).trim() ||
        (ROUTE_TOOLS.has(name) && place.trim()
          ? (contactInPlace(place, await contactNameList()) ?? '')
          : '')
      : '';
  if (home && !STAND_IN.test(home)) {
    if (!(await confirmHome(home, place)))
      return { kind: 'reply', text: 'Okay, I didn’t do that.' };
  }
  // A clear or snooze whose app or person is no name (left open by the readings of the request,
  // or the request copied there): asked which, before any card and never widened to all.
  const which = whichNotifications(name, a, question);
  if (which) return { kind: 'reply', text: which };
  // A place, a thing or a person the request only points at, or that the model made up: asked
  // before any card, so a card never shows a guess (clarify-logic.ts askBeforeCall).
  if (!ctx.routine) {
    if (cancelsNothing(name, a, ctx)) return { kind: 'reply', text: NOTHING_TO_CANCEL };
    const first = askBeforeCall(name, a, question, {
      chatEmpty: !!ctx.chatEmpty,
      ...(ctx.chatText !== undefined ? { chat: ctx.chatText } : {}),
      now,
    });
    if (first && 'ask' in first)
      return { kind: 'reply', text: first.ask, asks: { tool: name, args: settledArgs(a) } };
    // A person named neither in the request nor in the chat is asked about, also when a contact
    // has that name (phone, 15 Dec: "Which Sam…?" for a message to "him" with nothing before it).
    if (first && 'who' in first)
      return { kind: 'reply', text: ASK_WHO, asks: { tool: name, args: a } };
    // A move of an event that is not in the calendar: said, and which one is asked, before any
    // card; the new time already given is kept for the answer (asked-back.ts).
    if (name === 'move_event' && (await noEventNamed(str(a.event), now)))
      return { kind: 'reply', text: noSuchEvent(str(a.event)), asks: { tool: name, args: a } };
  }
  // Nobody named, in a routine's run too: never a card or a contact with an empty name.
  if (WHO_ARGS[name] && a[WHO_ARGS[name]] === '') return { kind: 'reply', text: ASK_WHO };
  // A number the person told Sidekick to remember answers first, with no card: the contacts are
  // another app's data, the saved fact is theirs (phone, 20 Dec, #518).
  if (!ctx.routine && name === 'contact_number' && str(a.name).trim()) {
    const told = await Promise.resolve()
      .then(() => savedFacts())
      .then((f) =>
        factsWithDetailFor(
          f.filter((x) => x.status === 'saved').map((x) => x.text),
          str(a.name),
        ),
      )
      .catch(() => [] as string[]);
    if (told.length)
      return { kind: 'answer', data: `What I was told to remember:\n${told.join('\n')}\n` };
  }
  // An event with no day or time that reads: asked for before the card, which would have none.
  if (name === 'event' && !parseWhen(str(a.when), now))
    return { kind: 'reply', text: askEventTime(str(a.title)), asks: { tool: name, args: a } };
  // An alarm's clock time and a reminder's day and time, worked out once: the card and the handler
  // below both have these.
  if (name === 'alarm') a = withAlarmHalf(a, now);
  const sets = remindersToSet(name, a, question, now, !!ctx.routine);
  const asked = Date.now();
  // The one approval gate: every tool call passes it before its handler runs (approvals.ts).
  const gate =
    home && !STAND_IN.test(home)
      ? ({ ok: true, request: null } as const)
      : await gateTool(
          name,
          a,
          name === 'phone_setting' && !ctx.routine
            ? { ...ctx, note: await endNote(a, question, now, ctx.ask ?? defaultAsk) }
            : ctx,
          toolByName(name)?.risk,
          sets,
        );
  if (!gate.ok) return { kind: 'reply', text: gate.text };
  // Tapped before the request was read: a declined one does not go out (assistant.ts).
  if (ctx.cleared && !(await ctx.cleared())) return null;
  noteToolStarting(name, a, toolByName(name)?.risk);
  const outcome = groundedOutcome(
    name,
    a,
    await toolOutcome(
      name,
      a,
      question,
      ctx,
      now,
      sets,
      (at) => at <= now.getTime() + Date.now() - asked,
    ),
  );
  noteToolResult(name, a, outcome, ctx, now.getTime());
  return outcome;
}

/**
 * The person a call or text list is for. The model sometimes writes the request's own words as
 * the person ("who just called me", emulator h2h S14: "No calls from who just called me"): a
 * name that is no contact, has no capital letter and no digit is not a person, so the list is
 * not narrowed by it.
 */
async function personFilter(raw: string, question: string): Promise<string | null> {
  // A sentence or the request echoed back is no name, whatever letters it has (name-filter.ts).
  const from = nameFromModel(raw, question) ?? '';
  if (!from) return null;
  if (/\d/.test(from) || /\p{Lu}/u.test(from)) return from;
  const n = (await findContacts(from).catch(() => [])).length;
  return n > 0 ? from : null;
}

/** What the app holds that a message can carry (carried.ts): the last answer, lists, notes, saved facts. */
async function keptToSend(): Promise<Kept[]> {
  const part = async (read: () => Promise<Kept[]>) => read().catch((): Kept[] => []);
  const [lists, notes, facts] = await Promise.all([
    part(async () =>
      (await lazy.reminders().openLists()).map((l) => ({ what: l.name, text: l.items.join('\n') })),
    ),
    part(async () =>
      (await lazy.notesStore().listNotes(20)).map((n) => ({ what: 'Note', text: n.text })),
    ),
    part(async () =>
      (await savedFacts())
        .filter((f) => f.status === 'saved')
        .slice(0, 40)
        .map((f) => ({ what: 'Saved fact', text: f.text })),
    ),
  ]);
  const said = lastAnswerText().trim();
  return [
    ...(said ? [{ what: 'What Sidekick just answered ("that")', text: said }] : []),
    ...lists,
    ...notes,
    ...facts,
  ];
}

/**
 * A live-info tool's result: rows for the model and source links, or words. With Online lookup
 * off the words carry the same Approve card as every online tool.
 */
function live(r: import('./live-info').LiveResult, question: string): RouteOutcome {
  if ('data' in r) return { kind: 'answer', data: r.data, web: r.web };
  if (!r.needsOnline) return { kind: 'reply', text: r.text };
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { offerBlockedSetting } = require('./app-settings') as typeof import('./app-settings');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const how = offerBlockedSetting('online_lookup', question);
  return { kind: 'reply', text: how ? `${r.text} ${how}` : r.text };
}

/** The time on a reminder's card went by before the tap. */
const TIME_PASSED = 'That time has passed. When should I remind you?';

async function toolOutcome(
  name: string,
  a: Record<string, unknown>,
  question: string,
  ctx: RouteContext,
  now: Date,
  /** What a reminder call sets, as its card showed it. */
  sets: ReminderSet[] = [],
  /** Whether a time has gone by since the request, while its card waited. */
  late: (at: number) => boolean = () => false,
): Promise<RouteOutcome | null> {
  const intent = (i: Intent) =>
    planIntent(i, now).then((p): RouteOutcome | null => (p ? { kind: 'plan', plan: p } : null));
  const extra = (e: Extra) =>
    runExtra(e, now).then((p): RouteOutcome | null => (p ? { kind: 'plan', plan: p } : null));
  const control = (c: Control) =>
    runControl(c).then((p): RouteOutcome | null => (p ? { kind: 'plan', plan: p } : null));
  const command = (cmd: Parameters<typeof runParsedCommand>[0]) =>
    runParsedCommand(cmd, question, null).then((t): RouteOutcome | null =>
      t ? { kind: 'reply', text: t } : null,
    );
  const rules = (text: string): RouteOutcome => ({ kind: 'rules', text: text.trim() });
  const info = (o: InfoOutcome): RouteOutcome =>
    o.kind === 'answer'
      ? { kind: 'answer', data: o.data, ...(o.web ? { web: o.web } : {}) }
      : { kind: 'reply', text: o.text };
  const phoneAnswer = async (): Promise<RouteOutcome> => {
    const data = await phoneRows(now.getTime());
    return data === null
      ? {
          kind: 'reply',
          text: 'I can’t read your texts or notifications yet. Allow it in Settings → Connections.',
        }
      : { kind: 'answer', data: data || `${NO_PHONE_ROWS}\n` };
  };
  // Off the record nothing is saved, but the chat is answered from as usual: something to
  // remember goes to the answer, so the off-the-record chat holds it ("what's my locker code?"
  // asked a moment later in it found nothing, phone vc13).
  if (name === 'remember' && ctx.offRecord && a.do !== 'forget') return null;
  switch (name) {
    case 'memory_search': {
      const from = a.from as number | undefined;
      const to = (a.to as number | undefined) ?? now.getTime();
      if (from !== undefined && from < to)
        rememberRange([question], { from, to, label: 'that time' });
      return { kind: 'answer' };
    }
    case 'find_on_phone': {
      const type = str(a.type);
      return {
        kind: 'find',
        req: {
          what: str(a.what) || question,
          type: type === 'photo' || type === 'file' ? type : 'any',
          newest: a.newest === true,
          several: a.several === true,
          from: a.from as number | undefined,
          to: a.to as number | undefined,
        },
      };
    }
    case 'file_action': {
      // The found file is the chat's: never from a routine's text.
      if (ctx.routine) return null;
      const { runFileAction } = await import('./file-actions');
      const plan = await runFileAction(str(a.do) as FileDo, {
        name: str(a.name),
        folder: str(a.folder),
      });
      return { kind: 'plan', plan };
    }
    case 'name_voice': {
      if (ctx.routine) return null;
      const { nameVoice } = await import('./meeting-notes');
      return { kind: 'reply', text: await nameVoice(str(a.voice), str(a.name)), done: true };
    }
    case 'save_as': {
      if (ctx.routine) return null;
      const ask: FileAsk = {
        format: str(a.format) as SaveFormat,
        name: str(a.name),
        content: (str(a.content) || undefined) as SaveContent | undefined,
        inside: str(a.inside),
        chart: (str(a.chart) || undefined) as FileAsk['chart'],
      };
      const { hasAnswerToSave, runSaveAs } = await import('./save-as');
      // The answer just given, as it is: written by code alone. Anything else (new content,
      // the attached file, or no answer to save yet) is written by whoever holds what the file
      // is about: the chat or the attachment (assistant.ts).
      const fromAnswer = ask.content === 'last_answer' || (!ask.content && hasAnswerToSave());
      if (fromAnswer || (ask.format === 'zip' && !ask.inside?.trim()))
        return { kind: 'plan', plan: await runSaveAs(ask) };
      return { kind: 'make_file', ask };
    }
    case 'reading': {
      // The reading in parts the chat is doing now (reading-now.ts): done at once, nothing said
      // over it; a line only when nothing is being read.
      if (ctx.routine) return null;
      const said = readingDo(str(a.do));
      return said ? { kind: 'reply', text: said } : { kind: 'reply', text: '', quiet: true };
    }
    case 'screen_text':
      return { kind: 'screen', do: str(a.do) as ScreenDo };
    case 'mailbox':
      // Mail text comes from outside: never from a routine.
      if (ctx.routine) return null;
      return lazy.mailbox().mailboxTool(a, now);
    case 'receipt_rows':
      // The photo and the sheet are the chat's, and the card needs the user.
      if (ctx.routine) return null;
      return { kind: 'receipt', sheet: str(a.sheet).trim() };
    case 'research':
      // "Search the web for …": the person's own search in the in-app browser, which opens on it
      // (the sorter chose research and a long report came back with no browser: Pixel 5, 15 Dec).
      // The model says so in the tool's arguments, never a word list.
      if (a.browse === true)
        return extra({ type: 'search', app: 'web', query: str(a.topic) || question });
      return {
        kind: 'research',
        topic: str(a.topic) || question,
        news: a.news === true,
        deep: a.deep === true,
      };
    case 'edit_photo': {
      const edit = editCall(a);
      return edit ? { kind: 'edit_photo', edit } : null;
    }
    case 'lens_search':
      return { kind: 'lens_search' };
    case 'make_picture':
      // The app draws still pictures only: a video ask is told so and offered a picture.
      if (a.kind === 'video')
        return {
          kind: 'reply',
          text: "I can't make videos, but I can draw you a picture of that. Want one?",
        };
      return { kind: 'picture', prompt: str(a.prompt) };
    case 'recap': {
      const from = a.from as number | undefined;
      const to = (a.to as number | undefined) ?? now.getTime();
      const topic = str(a.topic) || null;
      const range =
        from !== undefined && from < to
          ? { from, to, label: spanLabel(from, to, now.getTime()) }
          : null;
      // A topic with no span: the latest stretch about it ("recap what we've been working on").
      return {
        kind: 'recap',
        req: {
          range,
          topic,
          stretch: !range && !!topic,
          // Notes of what Listen heard are the chat's: never from a routine's text.
          ...(a.meeting === true && !ctx.routine ? { meeting: true } : {}),
        },
      };
    }
    case 'message':
    case 'email': {
      const which = await askWhichContact(name, a, str(a.to));
      if (which) return { kind: 'reply', text: which };
      // "Text Sam at 6pm …": the draft waits in the outbox until then.
      const at = str(a.at) ? parseWhen(str(a.at), now) : null;
      if (str(a.at) && (!at || at.at <= now.getTime()))
        return { kind: 'reply', text: ASK_SEND_WHEN, asks: { tool: name, args: a } };
      // Photos and files: only what the model's word stands for (share.ts resolveAttach); the
      // card then shows each one, and nothing is counted down or read back (actions.ts).
      let attachments: ShareItem[] | undefined;
      if (isAttachChoice(a.attach) || a.attach === GATHERED) {
        if (at) return { kind: 'reply', text: FILES_GO_NOW };
        const got = await resolveAttach(a.attach, ctx.attach ?? {});
        if ('refusal' in got) return { kind: 'reply', text: got.refusal, done: false };
        attachments = got.items;
      }
      // A number, a list, a note: read here, and the card shows it; not found, the person is told.
      const got = await carriedText(
        name,
        question,
        a,
        {
          contacts: findContacts,
          kept: keptToSend,
          facts: async () =>
            (await savedFacts()).filter((f) => f.status === 'saved').map((f) => f.text),
          told: async (who) =>
            factsWithDetailFor(
              (await savedFacts()).filter((f) => f.status === 'saved').map((f) => f.text),
              who,
            ),
        },
        ctx.ask ?? defaultAsk,
      );
      if ('reply' in got) {
        if (got.numbers && !ctx.routine)
          pendingQuestions.ask({
            tool: name,
            args: a,
            arg: 'with_number',
            answers: (reply) => !!numberNamed(got.numbers!, reply),
          });
        return {
          kind: 'reply',
          text: got.reply,
          done: false,
          ...(got.reply === ASK_WHO_GETS ? { asks: { tool: name, args: a } } : {}),
        };
      }
      const text = got.text;
      const i: Intent =
        name === 'message'
          ? {
              type: 'message',
              name: str(a.to),
              text,
              app: (str(a.app) || 'auto') as MessageApp,
              ...(attachments ? { attachments } : {}),
            }
          : {
              type: 'email',
              name: str(a.to),
              subject: str(a.subject),
              body: text,
              ...(attachments ? { attachments } : {}),
            };
      const plan = await planIntent(i, now);
      const p = at ? scheduleDraft(plan, at.at) : plan;
      return p ? { kind: 'plan', plan: p } : null;
    }
    case 'clipboard':
      return { kind: 'answer', clipboard: true };
    case 'play_recording':
      return { kind: 'answer', recording: true };
    case 'calendar': {
      // A brief: the meeting and what memory holds about it, written by the model (brief.ts).
      if (a.brief === true) {
        const b = await lazy.brief().meetingBrief(str(a.when), str(a.about), now);
        if (b) return b;
      }
      // "When am I free?": the gaps between events, not the events (calendar-logic.ts freeSlots).
      // The choice and the part of the day as free, after and before (freeAsk), also here for
      // arguments that came another way than the argument step's repair.
      const f = freeAsk(a);
      if (f.free === true)
        return {
          kind: 'plan',
          plan: await readFreeTime(str(f.when), now, {
            ...(typeof f.minutes === 'number' ? { minutes: f.minutes } : {}),
            after: str(f.after),
            before: str(f.before),
          }),
        };
      const p = await readCalendar(str(a.when), str(a.about), now);
      // A named appointment the calendar doesn't have may be in a text or a notification (an
      // appointment confirmed by the dentist's app): their rows go to the answer instead.
      // Null: a named thing with no day that the calendar lacks, as empty as a reply with no events.
      const empty = !p || (p.kind === 'reply' && !p.links?.length);
      if (empty && (str(a.about).trim() || !str(a.when).trim())) {
        const rows = await phoneRows(now.getTime()).catch(() => null);
        if (rows)
          return {
            kind: 'answer',
            data: `Nothing in my calendar matched.\n${rows}`,
            withMemory: true,
          };
      }
      // A named thing with no day that the calendar lacks: said to the answer, which may still
      // find it in memory; with no word of it, the model made a date up from nothing.
      // The next events go with it: "my next appointment" in another language came as a name.
      if (p) return { kind: 'plan', plan: p };
      const next = await readCalendar('', '', now).catch(() => null);
      return {
        kind: 'answer',
        data: `Nothing in my calendar in the coming year matches \u201c${str(a.about).trim()}\u201d.\n${next?.kind === 'reply' ? `${next.text}\n` : ''}`,
        withMemory: true,
      };
    }
    case 'delete_event':
      // Never from a routine or off the record run by outside text: the card needs the user.
      if (ctx.routine) return null;
      return { kind: 'plan', plan: await planDeleteEvents(str(a.event), str(a.when), now) };
    case 'move_event': {
      const p = await moveEventTo(str(a.event), str(a.to), now, {
        title: str(a.title),
        place: str(a.place),
      });
      return p ? { kind: 'plan', plan: p } : null;
    }
    case 'texts':
    case 'calls':
    case 'call_back': {
      // A question to answer from them: their rows go to the answer (the model finds it).
      if (name === 'texts' && str(a.about).trim()) return phoneAnswer();
      const range = str(a.when) ? parseTimeRangeRules(str(a.when), now) : null;
      const who = await personFilter(str(a.from), question);
      const p = await planTelephony(
        name === 'texts'
          ? { type: 'texts', name: who, last: a.last === true, unread: a.unread === true, range }
          : name === 'calls'
            ? { type: 'calls', name: who, missed: a.missed === true, range }
            : { type: 'callBack' },
        now,
      );
      return p
        ? { kind: 'plan', plan: p }
        : {
            kind: 'reply',
            text: 'Reading texts and calls needs Sidekick as the default assistant.',
          };
    }
    case 'call': {
      const which = await askWhichContact(name, a, str(a.to));
      if (which) return { kind: 'reply', text: which };
      return intent({ type: 'call', name: str(a.to) });
    }
    case 'event': {
      const w = parseWhen(str(a.when), now);
      if (!w) return { kind: 'reply', text: askEventTime(str(a.title)) };
      const who = str(a.invite) ? await resolveInvitees(str(a.invite), findContact) : null;
      if (who && !who.ok) return { kind: 'reply', text: who.ask };
      return intent({
        type: 'event',
        title: str(a.title),
        start: w.at,
        end: w.allDay
          ? w.at
          : w.at + eventMinutes(a.minutes, str(a.when), question, w.at, now, a.remind) * 60_000,
        allDay: w.allDay,
        location: str(a.place),
        repeat: eventRepeat(a.repeat),
        remind: eventRemind(a.remind),
        calendar: calendarSaid(str(a.calendar), question),
        invite: who?.ok ? who.invite : [],
      });
    }
    case 'alarm': {
      // The hour as said and am or pm apart (clock-half-logic.ts), for a call not repaired first.
      a = withAlarmHalf(a, now);
      const m = /^(\d{1,2})[:.](\d{2})$/.exec(str(a.time));
      const bad = !m || +m[1] > 23 || +m[2] > 59;
      const asksNext =
        !m && !['cancel', 'snooze', 'show'].includes(str(a.do)) && asksNextAlarm(question);
      if (a.do === 'show') return intent({ type: 'showAlarms' });
      // The next alarm is read from the phone (AlarmManager.getNextAlarmClock), not the calendar.
      if (a.do === 'next' || asksNext) {
        /* eslint-disable @typescript-eslint/no-require-imports */
        const status =
          require('@/integrations/phone-status') as typeof import('@/integrations/phone-status');
        /* eslint-enable @typescript-eslint/no-require-imports */
        // None set: said by the app. With the row "Next alarm: none set" among the others, or no
        // row at all, the model wrote a time (emulator run 51190399453, 22 Dec).
        if (status.nextAlarmAt() === 0) return { kind: 'reply', text: t('No alarm is set.') };
        const r = await status.phoneStatusData('sound' as PhoneStatusKind, '', now.getTime());
        return 'data' in r ? { kind: 'answer', data: r.data } : { kind: 'reply', text: r.text };
      }
      if (a.do === 'snooze') return intent({ type: 'snoozeAlarm' });
      // "Turn off my 7am alarm": the Clock app is asked to dismiss it (no time: the next one).
      if (a.do === 'cancel')
        return intent({
          type: 'cancelAlarm',
          hour: bad ? null : +m[1],
          minute: bad ? null : +m[2],
        });
      if (bad) return null;
      return intent({
        type: 'alarm',
        hour: +m[1],
        minute: +m[2],
        label: str(a.label),
        days: parseDays(str(a.days)),
      });
    }
    case 'timer': {
      if (a.do === 'cancel') return intent({ type: 'cancelTimer' });
      // A length of 0 with no number in the request is a question about one that runs.
      if (a.do === 'left' || (a.minutes === 0 && !/\p{N}/u.test(question)))
        return intent({ type: 'showTimers' });
      const no = timerRefusal(a.minutes as number, question);
      if (no) return { kind: 'reply', text: no };
      return intent({
        type: 'timer',
        seconds: Math.round((a.minutes as number) * 60),
        label: str(a.label),
      });
    }
    case 'navigate': {
      const destination = str(a.destination);
      // "How long does it take to get there?" with no place named: ask where (emulator h2h K01).
      if (!ctx.routine && STAND_IN.test(destination.trim()))
        return { kind: 'reply', text: 'Where do you want to go?' };
      const mode = (str(a.mode) || 'driving') as 'driving';
      // Offline: a place known on the phone starts Maps now; anything else waits for the
      // internet (online-queue.ts), with Open Maps now on its card.
      if (!ctx.routine && !ctx.offRecord && integrationsNative() && isOn('maps', 'navigate')) {
        const offline = await navigateOffline(destination, mode, now.getTime());
        if (offline) return { kind: 'reply', text: offline };
      }
      return intent({ type: 'navigate', destination, mode });
    }
    case 'trip': {
      // A leg of a journey as links (trip-logic.ts); "there" with no place named asks where.
      const to = str(a.to);
      if (STAND_IN.test(to.trim())) return { kind: 'reply', text: 'Where do you want to go?' };
      if (to.trim() && !(await mayFind(to))) return { kind: 'reply', text: await stoppedReply(to) };
      return computed(
        tripText({ to, from: str(a.from), by: str(a.by), when: str(a.when) }, now),
        'Where do you want to go?',
      );
    }
    case 'links': {
      // One errand's links (links-logic.ts); nothing to look for asks what. A link is an offer to
      // search: its words are read first, as a search's are.
      if (str(a.query).trim() && !(await mayFind(str(a.query))))
        return { kind: 'reply', text: await stoppedReply(str(a.query)) };
      return computed(
        linksText(
          { kind: str(a.kind), query: str(a.query), near: str(a.near), when: str(a.when) },
          now,
        ),
        'What do you want to find?',
      );
    }
    case 'media':
      return intent(
        a.command === 'what'
          ? { type: 'nowPlaying' }
          : {
              type: 'media',
              cmd: (a.command === 'skip' ? 'next' : str(a.command)) as MediaCommand,
              seconds: typeof a.seconds === 'number' ? a.seconds : undefined,
            },
      );
    case 'draft': {
      // A change to the waiting draft by voice or typed: only the parts the model filled. A send
      // filled with a new person, subject, day, time, name or place is that change first (read
      // back for an OK), never a send to someone or at a time the card does not show (fill bench,
      // 21 Dec: a send with a new person): repairArgs makes it a change that was `sent`, also
      // here for arguments that came another way. Words filled with a send are not a change: the
      // model copies the request into them.
      const d = repairArgs('draft', question, a, now);
      const change = Object.fromEntries(
        (['to', 'subject', 'text', 'day', 'time', 'title', 'place'] as const)
          .map((k) => [k, str(d[k]).trim()])
          .filter(([, v]) => v),
      );
      const meant = () => {
        const id = drafts.meantBy(question)?.id;
        return id ? { id } : {};
      };
      if (d.do !== 'change' && d.do !== 'send') return intent({ type: 'cancelIt', ...meant() });
      if (d.do === 'change' && ctx.routine) return null;
      // A refusal filled as a send or a change does neither (actions.ts saidOfDraft).
      const said = await saidOfDraft(question);
      if (said === 'not') return { kind: 'plan', plan: { kind: 'reply', text: LEFT_WAITING } };
      if (d.do === 'change') {
        // The half of the day goes with a clock said, never alone.
        if (change.time && str(d.ampm).trim()) change.ampm = str(d.ampm).trim();
        // Said as a send, and the draft already says so: it is sent as it is.
        const plan = await changeOpenDraft(change, now, d.sent === true);
        if (plan) return { kind: 'plan', plan };
      }
      if (said !== 'send') return { kind: 'plan', plan: { kind: 'reply', text: LEFT_WAITING } };
      return intent({ type: 'sendIt', ...meant() });
    }
    case 'card': {
      // The confirmation card waiting (continue-request.ts): yes is its button, no is Cancel.
      if (ctx.routine) return null;
      const said = (await answerCard(a.do === 'yes')) ?? answerApproval(a.do === 'yes');
      return { kind: 'reply', text: said ?? 'There is no card waiting for your OK now.' };
    }
    case 'reply_message':
      return intent({ type: 'reply', name: str(a.to) || null, text: str(a.text) });
    case 'read_messages':
      return intent({
        type: 'readMessages',
        name: await personFilter(str(a.from), question),
      });
    case 'reminder': {
      // "Remind me about it tomorrow" with nothing earlier saying what "it" is: ask, never a
      // reminder with a stand-in for its subject (emulator h2h G16).
      const own = ctx.routine ? undefined : parseReminderRequest(question, now);
      const unsaid = !ctx.routine && askWhat(own?.title ?? null, str(a.what), !!ctx.chatEmpty);
      if (unsaid) return { kind: 'reply', text: unsaid };
      // A question is never a reminder to add: "What did I ask you to remind me about?" was saved
      // as a to-do (emulator h2h D05). With no time in it, it reads the list back.
      if (
        !ctx.routine &&
        /\?\s*$/.test(question.trim()) &&
        !str(a.when) &&
        !parseReminderRequest(question, now)?.dueAt
      )
        return toolOutcome('todo_list', { do: 'show' }, question, ctx, now);
      // An end for the repeat ("until June"): read by the time reader; words it cannot read are
      // asked about, never left off a reminder that was asked to stop.
      const untilWords = str(a.until).trim();
      const until = untilWords ? readUntil(untilWords, now) : null;
      if (untilWords && until == null)
        return { kind: 'reply', text: ASK_REMINDER_STOP, asks: { tool: 'reminder', args: a } };
      const text = textToRead(a, question, now, !!ctx.routine, until);
      // What the card showed is what is kept (reminder-set.ts).
      const set = sets[0];
      if (!set) return rules(text);
      // The card waited for the tap until its time had gone: asked, never set in the past.
      if (set.dueAt != null && !set.repeat && set.dueAt > now.getTime() && late(set.dueAt))
        return { kind: 'reply', text: TIME_PASSED, asks: { tool: 'reminder', args: a } };
      // iPhone with Apple Reminders chosen: added there; else Sidekick's own list, as before.
      const apple =
        text === question.trim()
          ? null
          : await lazy
              .reminders()
              .addToAppleReminders(str(a.what), str(a.when), now, str(a.repeat), until, set);
      if (apple) return { kind: 'plan', plan: apple };
      return { kind: 'rules', text, set, ...(until != null ? { until } : {}) };
    }
    case 'todo_list':
      if (ctx.routine) return null;
      // Adding is the reminder tool's work, whichever of the two the model named.
      if (a.do === 'add') {
        if (!str(a.title)) return { kind: 'reply', text: 'What should I add to your list?' };
        // The model often gives the whole request as the title ("Put eggs on my to-do list",
        // cloud bench, 29 Nov), or the thing with the request's own command in front: the
        // reminder reader takes the thing out (reminders-logic.ts thingsToAdd, as the card showed).
        const things = thingsToAdd(str(a.title), question, now);
        const thing = things.join(', ');
        // "Add eggs to my shopping list": kept in the to-do list with the list's mark, so asking
        // what is on the shopping list finds it.
        const list = namedList(question) ?? namedList(str(a.title));
        // Several things ("apples, bread and cheese"): each its own item (only the last was kept
        // before, phone vc13).
        if (things.length > 1)
          return {
            kind: 'plan',
            plan: await lazy
              .reminders()
              .addItems(things, list, str(a.when), now, ctx.offRecord, sets),
          };
        const what = list ? withListMark(things[0] ?? thing, list) : (things[0] ?? thing);
        return toolOutcome('reminder', { what, when: str(a.when) }, question, ctx, now, sets, late);
      }
      return {
        kind: 'plan',
        plan: await lazy
          .reminders()
          .remindersTool(
            { do: str(a.do), when: str(a.when), title: str(a.title) },
            question,
            ctx.ask ?? defaultAsk,
            now,
          ),
      };
    case 'run_automation':
      if (ctx.routine) return null;
      return {
        kind: 'plan',
        plan: await lazy
          .automations()
          .runAutomation(str(a.name), str(a.input), question, ctx.ask ?? defaultAsk),
      };
    case 'smart_home':
      return {
        kind: 'plan',
        plan: await lazy
          .smartHome()
          .smartHomeTool(
            { do: str(a.do) as HomeAction, value: str(a.value) },
            question,
            ctx.ask ?? defaultAsk,
            now,
            !!ctx.routine,
          ),
      };
    case 'health':
      return {
        kind: 'plan',
        plan: await lazy
          .health()
          .healthTool(str(a.what) as HealthKind, str(a.when), question, ctx.ask ?? defaultAsk, now),
      };
    case 'routine':
      // Its own handler, not the rules: "every weekday at 8am, tell me the weather" was answered
      // as a weather question there (phone, vc13).
      if (ctx.routine) return null;
      {
        const plan = await lazy.routines().routineTool(
          {
            do: str(a.do) || 'add',
            when: str(a.when),
            instruction: str(a.instruction),
            ...(str(a.until) ? { until: str(a.until) } : {}),
          },
          question,
          ctx.ask ?? defaultAsk,
          now,
          !!ctx.offRecord,
        );
        // What it asks back is for the next message to answer (asked-back.ts).
        if (plan.kind === 'reply' && plan.text === ASK_ROUTINE_STOP)
          return { kind: 'reply', text: plan.text, asks: { tool: 'routine', args: a } };
        return { kind: 'plan', plan };
      }
    case 'ride':
      return extra({
        type: 'ride',
        app: (str(a.app) || null) as RideApp | null,
        destination: str(a.destination) || null,
      });
    case 'app_search':
      return extra({ type: 'search', app: str(a.app) as SearchApp, query: str(a.query) });
    case 'play':
      return control({ type: 'play', query: str(a.query), app: str(a.app) || null });
    case 'open_app':
      return control({ type: 'openApp', name: str(a.name) });
    case 'phone_setting':
      return control(
        ctx.routine
          ? settingControl(a, question, now)
          : await settingControlAsked(a, question, now, ctx.ask ?? defaultAsk),
      );
    case 'phone_info': {
      const day = str(a.day);
      const what = str(a.what);
      // The phone's state: read now, and the model answers from the readings
      // (phone-status.ts). The battery with the phone locked, or on a build that cannot read
      // the rest, keeps its one-line reply.
      // How healthy the battery is: health, temperature and charge cycles said in code, so none
      // is left out (Pixel 5, 8 Dec).
      if (what === 'battery_health') {
        const status =
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('@/integrations/phone-status') as typeof import('@/integrations/phone-status');
        return { kind: 'reply', text: status.batteryHealthText() };
      }
      if ((PHONE_STATUS_KINDS as readonly string[]).includes(what)) {
        /* eslint-disable @typescript-eslint/no-require-imports */
        const status =
          require('@/integrations/phone-status') as typeof import('@/integrations/phone-status');
        const { phoneLocked } =
          require('@/integrations/phone-controls') as typeof import('@/integrations/phone-controls');
        /* eslint-enable @typescript-eslint/no-require-imports */
        if (what !== 'battery' || (status.canReadPhoneStatus() && !phoneLocked())) {
          const r = await status.phoneStatusData(
            what as PhoneStatusKind,
            str(a.app),
            now.getTime(),
          );
          return 'data' in r ? { kind: 'answer', data: r.data } : { kind: 'reply', text: r.text };
        }
      }
      if (what === 'battery') return extra({ type: 'battery' });
      if (what === 'storage') {
        // A trouble told ("it says storage is nearly full"): the reading as rows the answer is
        // written from, with the reading note's causes and checks. As the one fixed line it was
        // all the reply had, in English whatever the person's language (Pixel 5, 22 Dec).
        const rows = ctx.trouble ? storageRows() : null;
        return rows ? { kind: 'answer', data: rows } : extra({ type: 'storage' });
      }
      // What Sidekick has downloaded, with the phone's free space, in the person's language;
      // switched off or not readable, the free space's one-line reply.
      if (what === 'downloads') {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { downloadsData } = require('./app-status') as typeof import('./app-status');
        const data = isOn('phoneInfo', 'battery') ? await downloadsData() : undefined;
        return data ? { kind: 'answer', data, own: true } : extra({ type: 'storage' });
      }
      if (what === 'clipboard') return extra({ type: 'clipboardRead' });
      // Steps are health data now: the same answer whichever tool the model named.
      if (what === 'steps')
        return {
          kind: 'plan',
          plan: await lazy
            .health()
            .healthTool(
              'steps',
              day === 'week' ? 'this week' : day || 'today',
              question,
              ctx.ask ?? defaultAsk,
              now,
            ),
        };
      return extra({
        type: 'screenTime',
        app: str(a.app) || null,
        range: day === 'yesterday' || day === 'week' ? day : 'today',
      });
    }
    case 'birthdays': {
      // A named person with no birthday in the contacts may be in what was told ("my sister Lena's
      // is 2 March"): the saved notes go in with the contacts' answer and the model chooses.
      const who = str(a.name).trim();
      const line = who ? await birthdayOfNamed(who, now).catch(() => undefined) : undefined;
      if (line) return computed(line, '');
      if (who && line === null) {
        return {
          kind: 'answer',
          data: `My contacts have no birthday saved for \u201c${who}\u201d.\n`,
          withMemory: true,
        };
      }
      return extra({
        type: 'birthday',
        name: str(a.name) || null,
        within: (str(a.within) || 'next') as 'next',
      });
    }
    case 'find_phone':
      return extra(a.stop === true ? { type: 'stopRing' } : { type: 'findPhone' });
    case 'missed':
      if (str(a.about).trim() && a.do !== 'clear' && a.do !== 'snooze') return phoneAnswer();
      // Clearing or snoozing acts on the shade; a summary only reads it (actions.ts). A sentence
      // in place of an app or person never gets here: it is asked about in runTool, before the
      // card, and must never widen to "all of them".
      return a.do === 'clear' || a.do === 'snooze'
        ? intent({
            type: 'notificationsDo',
            do: a.do,
            who: nameFromModel(str(a.from), question),
            minutes: typeof a.minutes === 'number' ? a.minutes : SNOOZE_DEFAULT_MIN,
          })
        : intent({
            type: 'missed',
            since: typeof a.since === 'number' ? a.since : null,
            offRecord: !!ctx.offRecord,
          });
    case 'weather': {
      // A place that may be an ordinary word of the request ("garden", "Park", "spiaggia": the
      // argument step writes one for about a quarter of questions that name a spot and no
      // town) is asked about in one letter (location-logic.ts PLACE_NAME_SYSTEM): no name, no
      // place, and the forecast is for where the phone is. Not asked for a big town's name or
      // with no place, so the common forecast takes no pass more.
      // A day written as the place ("zondag") is none.
      let place = onlyTime(str(a.place)) ? '' : str(a.place);
      if (place.trim()) {
        const pack = geoPack();
        const biggest = pack ? packFindAll(pack, place)[0] : undefined;
        const people = biggest ? popPeople(biggest.pop) : null;
        if (placeInDoubt(place, question, people)) {
          const letter = await (ctx.ask ?? defaultAsk)(
            placeNamePrompt(question, place),
            PLACE_NAME_SYSTEM,
            2,
          ).catch(() => '');
          if (parsePlaceName(letter) === false) {
            (ctx.log ?? console.log)(`[weather] place=${place.length}ch read as no name: here`);
            place = '';
          } else if (pack && nameInDoubt(biggest, currentRegion().country, people ?? 0)) {
            // A town by its name in the person's language ("Mailand"; "Londres", which the list
            // has as a village abroad): one line more, only here (OWN_NAME_SYSTEM).
            const line = await (ctx.ask ?? defaultAsk)(
              ownNamePrompt(question, place),
              OWN_NAME_SYSTEM,
              40,
            ).catch(() => '');
            const town = ownNamed(
              place,
              line,
              (n, country) => packFindIn(pack, n, country),
              (p) => popPeople(p.pop),
              (x, y) => foldName(x) === foldName(y),
            );
            if (town) place = placeLabel(town);
          }
        }
      }
      // A day the argument step left out ("zondag" written as the place) is read from the request
      // by code: the forecast was today's.
      const day = str(a.day).trim() || (dayNamed(question, now) ?? '');
      // The place goes on whole, between marks (weather-logic.ts weatherPhrase): cut out of a
      // sentence again it was read as another name, and the phone's own town was shown.
      return rules(weatherPhrase(place, day));
    }
    case 'location': {
      if (a.question === 'nearest_places') {
        // The places around here as rows; the model answers from them (location.ts).
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { nearbyPlaces } = require('./location') as typeof import('./location');
        const near = await nearbyPlaces();
        return 'data' in near
          ? { kind: 'answer', data: near.data }
          : { kind: 'reply', text: near.text };
      }
      if (a.question === 'parked' || parseLocationQuestion(question, now)?.kind === 'parked') {
        // What I told it and the car's mark, newest first (parked-data.ts).
        const data = await parkedAnswerData(now).catch(() => null);
        if (data) return { kind: 'answer', data };
        // Nothing told and no spot marked: the location answer's own line for it (why there is
        // none) goes to the model with how a parked car is found again,
        // not to the chat alone (parked-rows.ts parkedUnknownRows; blind round 14 Dec, f-005).
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { answerLocation } = require('./location') as typeof import('./location');
        const none = await (async () =>
          answerLocation(locationPhrase('parked', '', ''), {
            offRecord: !!ctx.offRecord,
            now,
          }))().catch(() => null);
        // Only where the phone could have marked one and did not; a permission to give or the
        // place memory switched off keeps its own reply.
        if (none?.empty && none.parked && none.text.trim())
          return { kind: 'answer', data: parkedUnknownRows(none.text) };
      }
      return rules(locationPhrase(str(a.question), str(a.place), str(a.when)));
    }
    case 'name_place':
      if (ctx.offRecord) return null;
      return rules(`call this place ${str(a.name)}`);
    case 'watch':
      return command({ type: 'watch', what: str(a.thing), every: a.every === true });
    case 'stop_watching':
      return command({ type: 'unwatch', what: str(a.thing) || null });
    case 'speech_speed': {
      const pct = a.percent as number | undefined;
      const change = str(a.change);
      const rate =
        pct !== undefined
          ? pct / 100
          : change === 'faster' || change === 'slower' || change === 'normal'
            ? change
            : null;
      return rate === null ? null : command({ type: 'speed', rate });
    }
    case 'listening':
      // Live captions: the captions screen opens; Listen itself is left as it is.
      if (a.captions === true) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { openCaptions } = require('./captions') as typeof import('./captions');
        return { kind: 'reply', text: openCaptions(), done: true };
      }
      return command({ type: 'listening', on: a.on === true });
    case 'camera':
      if (a.take === 'photo' || a.take === 'video')
        return command({
          type: 'shot',
          ask: {
            kind: a.take,
            timer: typeof a.timer === 'number' ? a.timer : undefined,
            seconds: typeof a.seconds === 'number' ? a.seconds : undefined,
          },
        });
      return command({ type: 'camera', on: a.on === true });
    case 'camera_setting': {
      const lowPower = lowPowerSettingFor(question);
      if (lowPower) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { appSettingTool } = require('./app-settings') as typeof import('./app-settings');
        return { kind: 'reply', text: await appSettingTool(lowPower) };
      }
      return command({
        type: 'cameraSetting',
        change: cameraChangeFor(a, question),
        ask: cameraAskFor(a),
      });
    }
    case 'app_setting': {
      // Loaded on use: it reaches every part of the app the settings touch.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { appSettingResult } = require('./app-settings') as typeof import('./app-settings');
      const r = await appSettingResult(a, question);
      return { kind: 'reply', text: r.text, ...(r.quiet ? { quiet: true } : {}) };
    }
    case 'feedback':
      // Asked to send it to the makers: the email draft. Otherwise the model replies, told
      // that nothing is kept and that it can't change itself (assistant.ts).
      if (a.send === true) return runFeedback(str(a.text));
      return { kind: 'answer', feedback: true };
    case 'new_chat':
      return { kind: 'reply', text: offerNewChat() };
    case 'show_saved':
      return showSaved(str(a.page));
    case 'last_photo':
      return { kind: 'answer', lastPhoto: true };
    case 'look_now':
      return { kind: 'answer', look: lookArgs({ earlier: false }) };
    case 'look': {
      const look = lookArgs(repairArgs('look', question, a));
      // A measure over the camera's whole range (how long, how many times): the scan, not one look.
      if (look.measure && look.thing)
        return {
          kind: 'ambient',
          req: { measure: look.measure, thing: look.thing, when: look.when },
        };
      return { kind: 'answer', look };
    }
    case 'calculate':
      // Cups of flour in grams handed to the sum tool: the request's own amount, units and
      // ingredient (cooking.ts), else the sum.
      // Not a sum the calculator can read (a word problem, a wrong expression, a number the
      // request never gave): no refusal, the request goes on to be answered with its working
      // shown (emulator h2h G11, G12, G19b).
      const ingredient = ingredientFromQuestion(question);
      const expression = str(a.expression);
      if (!ingredient && !numbersFromRequest(expression, question)) return null;
      const sum = ingredient ?? calculateTool(expression);
      return sum === null ? null : computed(sum, '', ingredient ? null : calculateCard(expression));
    case 'convert': {
      const units = convertTool(a.amount as number, str(a.from), str(a.to), question);
      const [from, to] = [currencyCode(str(a.from)), currencyCode(str(a.to))];
      // Money: the day's rates (kept on the phone), the sum by code (currency.ts).
      if (units === null && from && to) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { currencyResult } = require('@/web/currency') as typeof import('@/web/currency');
        const r = await currencyResult(a.amount as number, from, to);
        return { kind: 'reply', text: r.text, ...(r.card ? { card: r.card } : {}) };
      }
      return computed(
        units,
        needsIngredient(str(a.from), str(a.to))
          ? NEEDS_INGREDIENT
          : "I can't convert between those units.",
        // A table figure (cups to grams) is approximate: words only, no card.
        convertCard(a.amount as number, str(a.from), str(a.to)),
      );
    }
    case 'date': {
      // A date that can't be read (10/16/1924, a puzzle's own dates) goes on to be answered.
      const args = { ...(a as DateArgs) };
      const said = /\b\d{1,2}(?:st|nd|rd|th)?\s+[a-z]{3,9}\.?\s+\d{4}\b/i.exec(question)?.[0];
      // "What day of the week is 29 February 2028?" came as a leap-year question (emu h2h K03).
      if (args.ask === 'leap_year' && /\b(?:day of the week|weekday|what day)\b/i.test(question)) {
        args.ask = 'weekday';
        args.date = args.date || said;
      }
      // "100 days from today" came as "today"; a date written 10/16/1924 is a puzzle's own (G01, G17).
      const n = /\b(\d{1,5})\s+days?\s+(from|after|before)\b/i.exec(question);
      if (args.ask === 'today' && n) {
        args.ask = 'add_days';
        args.days = n[2].toLowerCase() === 'before' ? -Number(n[1]) : Number(n[1]);
      }
      if (args.ask === 'today' && /\b\d{1,2}\/\d{1,2}\/\d{4}\b/.test(question)) return null;
      let monthFirst = false;
      try {
        monthFirst = MONTH_FIRST_COUNTRIES.has((currentRegion().country ?? '').toUpperCase());
      } catch {
        // No region on this build: day first.
      }
      const out = dateTool(args, now, monthFirst);
      // A date argument the tool could not read ("Ines's birthday" for a days-until question) may
      // name a contact: their birthday is read from the contacts, else it is answered as usual.
      const unread = out === null || out.startsWith("I couldn't work out which date");
      if (unread) {
        const line = await birthdayNamedIn(str(a.date).trim() || question, now).catch(() => null);
        if (line) return computed(line, '');
      }
      if (out === null || out.startsWith("I couldn't work out which date")) return null;
      // A sum the question did not ask for goes to the answer in words, never out as the answer.
      if (await calendarFits(question, args.ask, out, ctx.ask ?? defaultAsk))
        return computed(out, '');
      console.log(`[decide] date: the ${logWord(args.ask)} line is not what was asked`);
      return { kind: 'answer', worked: workedLine(out) };
    }
    case 'run_js': {
      const code = str(a.code).trim();
      if (!code) return null;
      const run = await runCode(code);
      // Not there (an iPhone): the request is answered the normal way. A program that failed
      // says why, so no guess takes the place of an exact answer.
      if (!run.ok && run.error === SANDBOX_MISSING) return null;
      return computed(
        run.ok ? sandboxReply(code, run.text) : `I couldn't work that out: ${run.error}`,
        '',
      );
    }
    case 'time_in':
      // A clock time given: what it is in another place ("3pm in London, in Tokyo").
      if (str(a.at).trim()) {
        const said = clockPlaces(question, str(a.at), str(a.place));
        const converted = convertClock(
          str(a.at),
          said?.from ?? str(a.from),
          said?.to ?? str(a.place),
          now,
        );
        if (converted) return computed(converted, '');
      }
      // No place: the time here, from the phone's clock. A place the request never says is not
      // one ("What time is it?" came back with place "now": "I don't know the time zone of now",
      // Pixel 5, 8 Dec): the time here.
      if (
        !str(a.place).trim() ||
        (!question.toLowerCase().includes(str(a.place).trim().toLowerCase()) &&
          !zonePlace(str(a.place)))
      ) {
        return computed(
          `It is ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`,
          '',
        );
      }
      {
        const said = str(a.place);
        let key = zonePlace(said);
        // A place named in another language ("Nueva York"): the model gives its English name once.
        if (!key)
          key = englishPlace(
            await (ctx.ask ?? defaultAsk)(englishPlacePrompt(said), ROUTER_SYSTEM, 12).catch(
              () => '',
            ),
          );
        // A request in another language gets the rows, which the answer writes in its language.
        const data = key && notEnglish(question) ? timeInData(key, now) : null;
        if (data) return { kind: 'answer', data };
        return computed(
          key ? timeInTool(key, now) : null,
          `I don't know the time zone of ${said}.`,
          key ? timeInCard(key, now) : null,
        );
      }
    case 'holidays':
      return info(holidaysTool(a, now, question));
    case 'sun_moon': {
      if (a.what === 'moon') return info(sunMoonTool(a, now, null));
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { positionFor } = require('./location') as typeof import('./location');
      const where = await positionFor(str(a.place), question);
      return 'text' in where
        ? { kind: 'reply', text: where.text }
        : info(sunMoonTool(a, now, where));
    }
    case 'trending':
      /* eslint-disable @typescript-eslint/no-require-imports */
      return live(
        await (require('./live-info') as typeof import('./live-info')).trending(now),
        question,
      );
    case 'alerts': {
      const li = require('./live-info') as typeof import('./live-info');
      const { positionFor } = require('./location') as typeof import('./location');
      /* eslint-enable @typescript-eslint/no-require-imports */
      const quakes = a.what === 'earthquakes';
      // No place and no position: earthquakes are then the world's biggest of the week.
      const where = await positionFor(str(a.place), question);
      if ('text' in where) {
        if (!quakes || str(a.place).trim()) return { kind: 'reply', text: where.text };
        return live(await li.earthquakes(null, now), question);
      }
      return live(
        quakes ? await li.earthquakes(where, now) : await li.weatherAlerts(where),
        question,
      );
    }
    case 'places': {
      // OpenStreetMap (osm-places.ts); when it can't answer, the usual online lookup does.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const op = require('./osm-places') as typeof import('./osm-places');
      const r = await op.findPlaces(a, question, now);
      return 'lookup' in r ? { kind: 'answer', lookup: true } : live(r, question);
    }
    case 'remember':
      // Forgetting: only after a card that says what (forget-tool.ts), never just said.
      if (a.do === 'forget') {
        if (ctx.routine) return null;
        return {
          kind: 'plan',
          plan: await lazy.forget().forgetTool(str(a.fact), question, ctx.ask ?? defaultAsk, {
            judged: a.judged === true,
            pointed: a.last === true,
            last: ctx.last,
          }),
        };
      }
      if (ctx.offRecord)
        return {
          kind: 'reply',
          text: "You're off the record, so I won't keep that. Leave Off the record and say it again.",
        };
      return rememberFact(str(a.fact).replace(/[.!]+$/, ''), ctx.ask ?? defaultAsk);
    case 'translate': {
      // "Download French": the language's offline pack, on Wi-Fi unless the owner says otherwise.
      if (a.offline === true && !ctx.routine) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getPackByName } = require('./language-packs') as typeof import('./language-packs');
        return { kind: 'reply', text: await getPackByName(str(a.to)) };
      }
      if (a.talk === true && !ctx.routine)
        return { kind: 'reply', text: openInterpreter(str(a.to)) };
      // Subtitles for what the phone plays: the captions screen opens, where Android asks.
      if (a.playing === true && !ctx.routine) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { openSubtitles } = require('./subtitles') as typeof import('./subtitles');
        return { kind: 'reply', text: openSubtitles(str(a.to)) };
      }
      // A made-up or unknown language: said plainly, not an invented translation.
      const no = translateRefusal(str(a.to));
      if (no) return { kind: 'reply', text: no };
      return {
        kind: 'translate',
        text: str(translateCallArgs(question, a).text),
        to: str(a.to),
      };
    }
    case 'interpreter':
      return { kind: 'reply', text: controlInterpreter(a.stop === true, str(a.to)) };
    case 'repeat':
      return command({ type: 'repeat' });
    case 'help':
      if (a.about === PHONE_HELP) {
        // openPanel opens the phone's settings for a page it has no name for (PhoneControls.kt).
        const opened = !!integrationsNative()?.openPanel?.('settings');
        return { kind: 'reply', text: opened ? PHONE_HELP_OPENED : PHONE_HELP_ONLY };
      }
      // Its own state (version, resources, permissions): read now, and the model answers from
      // the readings (app-status.ts).
      if ((STATUS_PARTS as readonly string[]).includes(str(a.about))) {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { appStatusData } = require('./app-status') as typeof import('./app-status');
        return { kind: 'answer', data: await appStatusData(str(a.about) as StatusPart) };
      }
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { downloadsSummary } = require('./app-status') as typeof import('./app-status');
      return {
        kind: 'answer',
        // A setting named: a settings question, whatever else was filled.
        about: str(a.setting) || str(a.about) === 'settings' ? 'settings' : 'both',
        setting: str(a.setting) || undefined,
        // What is downloaded and the free space, whichever part the model chose: a small model
        // often picks features for "what have you downloaded?".
        data: await downloadsSummary(),
      };
    case 'scan':
      return command({ type: 'scan' });
    case 'list_watches':
      return command({ type: 'watchList' });
    case 'add_contact':
      if (ctx.routine) return null;
      return {
        kind: 'plan',
        plan: await addContact(str(a.name), str(a.phone), str(a.email), {
          address: str(a.address),
          birthday: str(a.birthday),
        }),
      };
    case 'contact_number': {
      const plan = await contactNumber(str(a.name));
      // No contact has it: a number the user told Sidekick to remember ("the plumber is Dan,
      // 07700 900123") is in the saved facts and notes, so the answer looks there (Pixel 5, 14 Dec:
      // "what is the plumber's number" said only that no contact matched).
      if (plan.kind === 'reply') {
        const { hasContactNumber } =
          // eslint-disable-next-line @typescript-eslint/no-require-imports
          require('@/memory/sources') as typeof import('@/memory/sources');
        if (!(await hasContactNumber(str(a.name)).catch(() => true)))
          return { kind: 'answer', data: `${plan.text}\n`, withMemory: true };
      }
      return { kind: 'plan', plan };
    }
    case 'change_contact':
    case 'delete_contact': {
      // Never from a routine: the card needs the user.
      if (ctx.routine) return null;
      // Loaded on use (the contacts module).
      /* eslint-disable @typescript-eslint/no-require-imports */
      const edit =
        require('@/integrations/contact-edit') as typeof import('@/integrations/contact-edit');
      /* eslint-enable @typescript-eslint/no-require-imports */
      const plan =
        name === 'delete_contact'
          ? await edit.planDeleteContact(str(a.name))
          : await edit.planChangeContact(str(a.name), {
              phone: str(a.phone),
              email: str(a.email),
              newName: str(a.new_name),
              company: str(a.company),
              address: str(a.address),
              birthday: str(a.birthday),
            });
      return { kind: 'plan', plan };
    }
    case 'note':
      if (ctx.routine) return null;
      return {
        kind: 'plan',
        plan: await lazy.notes().notesTool(
          {
            do: str(a.do),
            text: str(a.text),
            title: str(a.title),
            about: str(a.about),
            of: str(a.of),
          },
          question,
          ctx.ask ?? defaultAsk,
          now,
          { offRecord: ctx.offRecord, attach: ctx.attach },
        ),
      };
    case 'camera_app':
      if (ctx.routine) return null;
      return { kind: 'plan', plan: openCameraApp(str(a.mode) as CameraMode) };
    case 'activity':
      return { kind: 'answer', data: await activityData(a, now) };
    default:
      return null;
  }
}

export function settingControl(
  a: Record<string, unknown>,
  question = '',
  now = new Date(),
): Control {
  // The model may leave the value out ("Wi-Fi for an hour" with no on / off): without it the
  // panel opens with no word of the end. The verb in the words gives it, by code.
  const named = phoneSettingByCode(question);
  const args =
    typeof a.on !== 'boolean' &&
    named &&
    typeof named.on === 'boolean' &&
    named.setting === a.setting
      ? { ...a, on: named.on }
      : a;
  const c = settingControlNow(args, question, now);
  // "… until noon", "… for two hours": where the change ends is read from the words (not a tool
  // argument: the sorter prompt is at its budget). Do Not Disturb and the ringer end by
  // themselves (phone-controls.ts); the other switches say they cannot, and offer a reminder.
  return withSettingEnd(c, settingEnd(question, now), now);
}

/** [c] with its end, for the settings that can carry one and a change that is not back to normal. */
function withSettingEnd(c: Control, end: number | null, now: Date): Control {
  if (!end || end <= now.getTime()) return c;
  if (c.type === 'dnd') return c.on ? { ...c, until: end } : c;
  if (c.type === 'ringer') return c.mode === 'ring' ? c : { ...c, until: end };
  if (
    c.type === 'torch' ||
    c.type === 'rotation' ||
    c.type === 'bluetooth' ||
    c.type === 'panel' ||
    c.type === 'brightness'
  )
    return { ...c, until: end };
  return c;
}

/** Whether [c] is a change that may carry an end and has none yet. */
const mayEnd = (c: Control): boolean =>
  !('until' in c && c.until) &&
  ((c.type === 'dnd' && c.on) ||
    (c.type === 'ringer' && c.mode !== 'ring') ||
    c.type === 'torch' ||
    c.type === 'rotation' ||
    c.type === 'bluetooth' ||
    c.type === 'panel' ||
    c.type === 'brightness');

/** The last request whose end the model was asked for: the card and the run read it once. */
let askedEnd: { key: string; end: Promise<number | null> } | null = null;

/**
 * [settingControl], and for a request whose end the patterns did not read (they know English
 * wording), the end the model reads in it, in any language (setting-end.ts settingEndAsked):
 * "Nicht stören bis 8 Uhr" ends at 8 as "Do Not Disturb until 8" does. Asked nothing when the
 * change carries no end, the end is already read, or the request has no digit and no word for a
 * time; asked once a request, however often the control is built for it.
 */
export async function settingControlAsked(
  a: Record<string, unknown>,
  question: string,
  now: Date,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<Control> {
  const c = settingControl(a, question, now);
  if (!mayEnd(c)) return c;
  const key = `${question}\n${Math.floor(now.getTime() / 60_000)}`;
  if (askedEnd?.key !== key)
    askedEnd = { key, end: settingEndRead(question, now, ask).catch(() => null) };
  return withSettingEnd(c, await askedEnd.end, now);
}

/**
 * For a switch only the person can flip (Wi-Fi, Bluetooth), asked for a while: that it will not
 * go back by itself, on the card. The phone's panel covers the chat, so the same words in the
 * reply were not seen (emulator, 23 Dec: the hour was dropped without a word).
 */
async function endNote(
  a: Record<string, unknown>,
  question: string,
  now: Date,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<string | undefined> {
  const c = await settingControlAsked(a, question, now, ask).catch(() => null);
  if (c?.type !== 'panel' && c?.type !== 'bluetooth') return undefined;
  return wontGoBackNote(c.until ?? null) || undefined;
}

function settingControlNow(a: Record<string, unknown>, question = '', now = new Date()): Control {
  const setting = str(a.setting);
  const on = typeof a.on === 'boolean' ? a.on : null;
  const level = a.level as number | undefined;
  const change = str(a.change);
  switch (setting) {
    case 'torch':
      return { type: 'torch', on };
    case 'dnd': {
      return { type: 'dnd', on: on ?? true };
    }
    case 'brightness':
      return {
        type: 'brightness',
        percent:
          level !== undefined
            ? Math.round(level)
            : change === 'max'
              ? 100
              : change === 'auto' || change === 'up' || change === 'down'
                ? change
                : 'up',
      };
    case 'volume': {
      const stream = (VOLUME_STREAMS as readonly string[]).includes(str(a.stream))
        ? (str(a.stream) as VolumeStream)
        : undefined;
      // "Put the phone on silent" said as a volume change.
      if ((RINGER_MODES as readonly string[]).includes(change))
        return { type: 'ringer', mode: change as RingerMode };
      if (level !== undefined)
        return { type: 'volume', dir: 'set', percent: Math.round(level), stream };
      return {
        type: 'volume',
        dir: (['up', 'down', 'mute', 'unmute', 'max'].includes(change) ? change : 'up') as 'up',
        stream,
      };
    }
    case 'ringer':
      return {
        type: 'ringer',
        mode: (RINGER_MODES as readonly string[]).includes(change)
          ? (change as RingerMode)
          : change === 'mute' || on === false
            ? 'silent'
            : 'ring',
      };
    case 'auto_rotate':
      // "Lock the rotation" is auto-rotate off.
      return { type: 'rotation', auto: on ?? true };
    case 'screen_timeout':
      return typeof a.seconds === 'number'
        ? { type: 'timeout', seconds: a.seconds }
        : { type: 'panel', kind: 'display', on: null };
    case 'bluetooth':
      return { type: 'bluetooth', on };
    default:
      return { type: 'panel', kind: setting as PanelKind, on };
  }
}

/** The location question as words the location rules read. */
export function locationPhrase(kind: string, place: string, when: string): string {
  switch (kind) {
    case 'where_was':
      return `where was I ${when || 'earlier'}`;
    case 'parked':
      return 'where did I park';
    case 'last_visit':
      return `when was I last at ${place}`;
    case 'time_at':
      return `how long was I at ${place} ${when || 'today'}`;
    case 'visited':
      return `where have I been ${when || 'this week'}`;
    default:
      return 'where am I';
  }
}

export type { ToolPick } from './fill-call';

/** What a clear or snooze with no app is read against: who has notifications waiting, and the apps. */
function notifyingNow(): Notifying {
  const threads = isOn('notifications', 'read') ? messageThreads(false) : [];
  const names = (of: (t: (typeof threads)[number]) => string) => [
    ...new Set(threads.map((t) => of(t).trim()).filter(Boolean)),
  ];
  return {
    waiting: names((t) => t.app),
    people: [...names((t) => t.conversation), ...names((t) => t.sender)],
    installed: installedAppLabels(),
  };
}

/**
 * The arguments for the one tool the model chose (decide-logic.ts), checked against its schema
 * (fill-call.ts fillCall, with the phone's model and contacts).
 */
export function fillTool(
  question: string,
  tool: string,
  ctx: Omit<FillContext, 'ask' | 'contacts' | 'contactNamed'> & Pick<RouteContext, 'ask'> = {},
): Promise<ToolPick | null> {
  return fillCall(question, tool, {
    ...ctx,
    ask: ctx.ask ?? defaultAsk,
    contacts: async (n) => (await findContacts(n).catch(() => [])).length,
    contactNamed: async (n) => (await findContacts(n).catch(() => [])).some((c) => hasName(n, c)),
    notifying: notifyingNow,
    onScope: (how) => console.log(`[fill] whose notifications: ${how}`),
  });
}

/** Whether [name] is one of the phone's contacts (none when contacts cannot be read). */
export const isContact = async (name: string): Promise<boolean> =>
  (await findContacts(name).catch(() => [])).length > 0;

/**
 * Time words the rules can't read ("over Christmas", "the fortnight before last"): the model
 * gives from/to once, which is checked and remembered for this question (time-range.ts), so
 * search, recall, recaps and location all use it. Returns the span, or null.
 */
export async function resolveTimeWithModel(
  questions: string[],
  ctx: Pick<RouteContext, 'ask' | 'now'> & {
    /** The request was sorted to memory: a day named in any language is asked about too. */
    memory?: boolean;
  } = {},
): Promise<TimeRange | null> {
  const now = ctx.now ?? new Date();
  const q = questions[0];
  const rules = parseTimeRangeRules(q, now);
  const day = pastDayRange(q, rules, !!ctx.memory, now);
  if (day) {
    rememberRange(questions, day);
    return day;
  }
  // After the sorter only the day is read: the question itself was asked about before it.
  if (ctx.memory || !wantsModelRange(q, rules)) return null;
  const ask = ctx.ask ?? defaultAsk;
  const reply = await ask(
    rangePrompt(q, now),
    'You read time spans. Reply with JSON only.',
    60,
  ).catch(() => '');
  const r = parseRangeReply(reply, now);
  if (r) rememberRange(questions, r);
  return r;
}
