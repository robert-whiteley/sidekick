/**
 * The tool catalog: every capability Sidekick has, described once with a small argument schema.
 * The model picks one for a request in any wording (decide.ts), fills its arguments, and they are
 * checked here before tools.ts runs it. No word lists choose a tool.
 *
 * Pure (prompts, parsing, validation); the handlers live in tools.ts. Tested in
 * __tests__/tools-router-test.ts.
 *
 * Format: strict JSON in a throwaway chat, not LiteRT-LM's native tool calling. The native API
 * runs Kotlin-annotated tools inside the engine; ours are JS handlers behind draft cards and
 * read-back, and the same prompt works on every backend and on the iPhone.
 */

import { ATTACH_CHOICES } from '@/integrations/share-logic';
import { isWholeInstruction, WHOLE_TEXT_ERROR } from '@/integrations/translate';
import {
  isStandInSubject,
  STAND_IN_ERROR,
  timeUnread,
  UNTIL_ERROR,
  untilUnread,
  WHEN_ERROR,
  withoutUnsaidRepeat,
} from './clarify-logic';
import { parseRepeat } from '@/memory/repeat-logic';
import { statedDate } from '@/memory/stated-date';
import { thingsToAdd } from '@/integrations/reminders-logic';
import {
  namesSeveralDays,
  parseReminderRequest,
  clockedDay,
  parseWhen,
  splitWhen,
  timeRuns,
} from '@/memory/followup-logic';
import { parseTimeRangeRules } from '@/memory/time-range';
import { HEALTH_KINDS } from '@/integrations/health-logic';
import { RINGER_MODES, VOLUME_STREAMS } from '@/integrations/phone-controls-logic';
import { STATUS_KINDS as PHONE_STATUS_KINDS } from '@/integrations/phone-status-logic';
import { HOME_ACTIONS } from '@/integrations/home-assistant-logic';
import { PLACE_KINDS } from '@/web/places-logic';

import { MEASURES } from '@/memory/ambient-logic';
import { defaultEarlier } from '@/memory/recall-logic';
import { ACTIVITY_KINDS } from './activity-logic';
import { detectLanguage } from './language-logic';
import type { ToolRisk } from './approval-logic';
import { STATUS_PARTS } from './app-status-logic';
import { DEVICE_TOOLS } from './device-tools-logic';
import { budgetText, FILL_BUDGET_CHARS, isLongInput } from './long-input';
import { alarmTimeParts, HALVES, withAlarmHalf } from './clock-half-logic';
import { DRAFT_DAY_FORM, draftClock, draftDay } from './readback-logic';
import {
  plainWords,
  SETTING_GROUPS,
  SETTING_IDS,
  SETTING_OPS,
  settingById,
  settingsNamedIn,
} from './settings-registry';
import {
  marksIn,
  pastDaysNamed,
  pastSpanRange,
  pastSpansIn,
  plainText,
  type PastSpan,
} from '@/memory/moment-words';
import { namesInEveryLanguage } from '@/i18n/names';

export type ArgType = 'string' | 'number' | 'boolean' | 'datetime';

export type ArgSpec = {
  type: ArgType;
  /** A few words for the model. */
  desc?: string;
  required?: boolean;
  /**
   * Shown to the model as required and in the example, but a call without it stands: a mark of the
   * model's own reading that code uses when it is there, never worth asking for again.
   */
  soft?: boolean;
  /** Allowed values (strings only). */
  values?: string[];
  min?: number;
  max?: number;
};

/**
 * info: returns text that answers or feeds the next step of a chain. action: does something
 * through the usual paths (draft card, read-back, countdown). answer: the normal answer path.
 */
export type ToolKind = 'info' | 'action' | 'answer';

export type ToolSpec = {
  name: string;
  desc: string;
  kind: ToolKind;
  args: Record<string, ArgSpec>;
  /**
   * The tool's declared risk (approval-logic.ts), for a tool that is not in TOOL_RISK there. A
   * test fails for a catalog tool with neither.
   */
  risk?: ToolRisk;
  /**
   * What the tool can't do that is asked of it in its own field's words (a delete of texts sent to
   * the tool that only reads them): the check on the sorter's pick reads it beside the tool's line
   * (decide-logic.ts pickedLine), and the model judges whether the request asks for one of those.
   * `reply`, only where nothing else in Sidekick does it either: the honest answer then, what
   * Sidekick can't do and where it is done (decide.ts).
   */
  limits?: {
    cannot: string;
    reply?: string;
    /**
     * The one tool that does what this one cannot, when [cannot] names a single thing: the
     * check's C then goes to it, with no second sort (a chart of numbers asked of the picture
     * maker is the file tool's; sorted again it went to the calculator or to an answer in words,
     * neutral bench, 22 Dec).
     */
    instead?: string;
  };
  /**
   * The argument pass reads the request before the tool's line ([fillPrompt] as one message), so
   * nothing of it is kept ([fillAsk]). Set where the fill bench lost cases with the tool's line
   * read first: the look tool, whose `earlier` and `when` follow the request's tense, missed 19
   * more cases (496 against 504 of 580, 15 Dec); the other tools together gained.
   */
  requestFirst?: boolean;
  /**
   * The argument pass shows no Now line: every argument is as said, and a span from now is an
   * argument of its own that code adds to the clock. With Now beside it, the alarm's pass wrote
   * the hour it was ("ten past six" said at 16:20 came back 16:06), the minute it was ("for 6:30"
   * at 10:00 came back 10:00) and today as a repeat day (fill bench, 22 Dec).
   */
  clockFree?: boolean;
  /**
   * The tool that acts when the request names no one for this tool (its argument pass declines,
   * or leaves the required argument out): a call with nobody named is a call back to whoever
   * called last. A request to ring back whoever rang was sorted to call, whose pass declined with
   * no person, and fell to an answer that asked who, or said the call would be made (expect bench,
   * every run from 15 to 20 Dec). The sibling's own card names who it acts on before it acts.
   */
  noTarget?: string;
};

/**
 * What a send tool can't do: judge a message the person got. A pasted email asked about ("is this
 * real?") was sorted to a send tool and declined as one the owner meant to send (comparison run
 * 21 Dec, T28); the pick check reads this beside the tool's line and says C, and the request is
 * answered in words, the model's own judgement. Writing to someone to ask them is still the tool's
 * (an earlier wording took "email them and ask whether it was really them" for the judgement).
 */
const NOT_A_CHECK = {
  cannot:
    'judge a message, email, call or link I got (is it real, safe or a scam); writing to someone to ask them is what it does',
} as const;

const s = (desc?: string, required = false): ArgSpec => ({ type: 'string', desc, required });
const req = (desc?: string): ArgSpec => s(desc, true);
const oneOf = (values: string[], required = false, desc?: string): ArgSpec => ({
  type: 'string',
  values,
  required,
  desc,
});
const bool = (required = true, desc?: string): ArgSpec => ({ type: 'boolean', required, desc });
/** What a message or email carries (share-logic.ts): only these four, never a path. */
const ATTACH: ArgSpec = {
  ...oneOf([...ATTACH_CHOICES]),
  desc: 'only when a photo or file goes too: this = the one I gave you, found = the one you just found, last = my last photo, pick = I choose',
};
const num = (min: number, max: number, required = false, desc?: string): ArgSpec => ({
  type: 'number',
  min,
  max,
  required,
  desc,
});
const when = (desc: string): ArgSpec => ({ type: 'datetime', desc });

/** The parts of a day a free-time question can name, and the hours each stands for. */
export const DAY_PARTS = ['morning', 'afternoon', 'evening'] as const;
export type DayPart = (typeof DAY_PARTS)[number];
const DAY_PART_HOURS: Record<DayPart, { after?: string; before?: string }> = {
  morning: { before: '12:00' },
  afternoon: { after: '12:00', before: '18:00' },
  evening: { after: '17:00' },
};

/** The note tool's choices (notes-tool.ts). */
export const NOTE_DOS = ['new', 'find', 'append', 'change', 'delete', 'keep'] as const;
/** The note tool's `of` for keep: what is kept when the words are not said (capture-tool.ts). */
export const KEEP_OFS = ['said', 'attached', 'copied'] as const;
/** The remember tool's choice: keep a new fact, or forget one kept (forget-tool.ts). */
export const REMEMBER_DOS = ['remember', 'forget'] as const;

export const EDIT_OPS = [
  'rotate',
  'flip',
  'crop',
  'grayscale',
  'enhance',
  'background',
  'erase',
  'upscale',
  'sticker',
  'straighten',
  'style',
] as const;
export type EditOp = (typeof EDIT_OPS)[number];
/** The looks edit_photo's style makes (PhotoStyle.kt): filters on the phone, not an AI repaint. */
export const EDIT_STYLES = [
  'watercolour',
  'sketch',
  'cartoon',
  'vintage',
  'sepia',
  'noir',
] as const;

/** Offered only while a photo comes with the request (decide.ts); the edit is photo-edit.ts. */
export const EDIT_TOOL: ToolSpec = {
  name: 'edit_photo',
  desc:
    'change the photo: rotate (degrees 90 = clockwise, -90, 180), flip, crop to a shape, ' +
    'grayscale, enhance (brighten), background (remove, white, a colour, blur), erase ' +
    'an object or person, upscale (bigger), sticker, straighten (degrees), ' +
    'style (watercolour, sketch, cartoon, vintage, sepia, noir). ' +
    'Only when a change is asked, not a question about it, nor keeping it',
  kind: 'action',
  args: {
    op: { type: 'string', values: [...EDIT_OPS], required: true },
    degrees: { type: 'number', min: -270, max: 270 },
    direction: { type: 'string', values: ['horizontal', 'vertical'] },
    shape: { type: 'string', values: ['square', '4:3', '3:4', '16:9', '9:16', 'tighter'] },
    mode: { type: 'string', values: ['remove', 'white', 'color', 'blur'] },
    color: { type: 'string', desc: 'colour name, for mode color' },
    style: { type: 'string' },
  },
};

/**
 * Offered only while a photo comes with the request (decide.ts). The model picks it when what the
 * photo shows is a particular real thing it cannot be sure of (which train, which plant, which
 * product), instead of guessing; the app shows a card with the photo and nothing leaves the phone
 * until its button is tapped (actions.ts planLens, integrations/lens.ts).
 */
export const LENS_TOOL: ToolSpec = {
  name: 'lens_search',
  desc:
    'reverse image search of the photo on Google Lens, also when asked to search the web for it: ' +
    'name a particular thing (train, plant, product, landmark) or place in it; not for ' +
    'describing or reading it',
  kind: 'action',
  args: {},
};

/**
 * Always offered (decide.ts); drawn on the phone (picture.ts), which says so plainly and offers the
 * download when the picture model is missing or the phone (iPhone) can't make pictures.
 */
export const PICTURE_TOOL: ToolSpec = {
  name: 'make_picture',
  desc: 'draw a picture or invent a video or animation (not a chart or real footage)',
  // A chart of numbers is the file tool's: the repair by the English word (decide-logic.ts
  // chartIsFile) read English only. The check's C sorts the request again without this tool.
  limits: {
    cannot: 'draw a chart or graph of numbers (it invents a picture from a description)',
    instead: 'save_as',
  },
  kind: 'info',
  args: {
    kind: oneOf(['picture', 'video'], false, 'video for a video or animation'),
    prompt: req('what to draw, in English, with style words (photo, cartoon, watercolour…)'),
  },
};

/**
 * Questions about an attached spreadsheet, worked out exactly in code (src/files/formula.ts).
 * Offered only while a spreadsheet is attached (sheet-query.ts adds that sheet's columns to the
 * description), so it isn't in the router's list.
 */
export const SHEET_TOOL: ToolSpec = {
  name: 'query_sheet',
  desc:
    'work out the answer from the attached spreadsheet: one result for each team, month or ' +
    'other group with group_by; anything else with one Excel formula (totals, averages, ' +
    'counts, with conditions, percentages, date differences, lookups, ranking, running totals, ' +
    'lists of matching rows, or a new column). Not for reading or summarising its text',
  kind: 'info',
  args: {
    formula: s(
      'one Excel formula, when not group_by; columns by header in brackets like [Amount], or ' +
        "letters like C:C; other sheets 'Name'!A:C or 'Name'![Column]; a value from another " +
        "sheet for each row: XLOOKUP([Key],'Name'![Key],'Name'![Value])",
    ),
    group_by: s(
      'only for results by group (per team, by month, which item costs most): the column of ' +
        'the groups, worked out with aggregate and of; left out for one result over all rows',
    ),
    aggregate: {
      ...oneOf(['sum', 'count', 'average', 'max', 'min']),
      // "Which team sold the most" filled max: the team with the one biggest sale, the team
      // that sold least in all (phone check, 30 Nov).
      desc:
        'count for how many rows each group has; max or min only for the one largest or ' +
        'smallest value; sum also for which group sold or spent the most',
    },
    of: s('the column to add up, average or compare'),
    // "What columns does it have?" got "couldn't work that out" (phone, vc17): the model had no
    // argument for it. The list is then the sheet's own, from code.
    columns: {
      type: 'boolean',
      required: false,
      desc: 'true when asked which columns or headers it has (listed from the sheet)',
    },
    show: {
      ...oneOf(['each', 'most', 'least', 'named']),
      desc:
        'with group_by: a result for each group, only the group with the largest or smallest ' +
        'result, or only the groups in groups',
    },
    groups: s('with show named: the groups asked about, comma-separated'),
    chart: {
      ...oneOf(['bar', 'line', 'pie', 'scatter']),
      desc: 'only when a chart or graph is asked for: its kind',
    },
    label: s('what the result is, a few words'),
    new_column: s(
      'when asked to add a column: its name; the formula is then written for one row and ' +
        'filled down',
    ),
  },
};

/**
 * The user's own Home Assistant box (smart-home.ts). Offered only while Smart home is switched
 * on (decide.ts): it is opt-in, and its line would otherwise sit next to the phone's own torch
 * and volume for everyone.
 */
export const SMART_HOME_TOOL: ToolSpec = {
  name: 'smart_home',
  desc:
    // The verbs are the values of do: with "switch them on or off" the model wrote
    // {"do": "switch", "value": "on"} for "Turn on the kitchen light" (cloud bench, 29 Nov).
    'the devices in my home (lights, heating, plugs, blinds, locks, alarm, scenes): say their ' +
    'state, turn them on or off, open, close, lock or unlock them, set a value, or run a scene',
  kind: 'action',
  args: {
    do: {
      type: 'string',
      values: [...HOME_ACTIONS],
      required: true,
      desc: 'state only reads; on and off turn a device on or off; set needs value; run starts a scene or script',
    },
    value: s('the value to set, as said, e.g. 21 degrees, 50%, blue'),
  },
};

/** What each part of the phone's state holds: the hint the model reads, and how its own word for one is read. */
const PHONE_INFO_HOLDS: Record<string, string[]> = {
  connections: [
    'Bluetooth',
    'Wi-Fi',
    'mobile data',
    'airplane mode',
    'hotspot',
    'NFC',
    'location',
    'carrier',
  ],
  sound: ['volume', 'ringer', 'Do Not Disturb', 'headphones', 'next alarm'],
  display: ['brightness', 'dark mode', 'rotation', 'screen timeout'],
  device: ['model', 'system version', 'security patch', 'uptime', 'default apps'],
};
const PHONE_INFO_HINT = Object.entries(PHONE_INFO_HOLDS)
  .map(([k, v]) => `${k}: ${v.join(', ')}`)
  .concat(
    'storage: only how much space the phone has left',
    'downloads: what you, Sidekick, have downloaded and its size, alone or asked together with the space left',
  )
  .join('; ');

/**
 * phone_info's part in the shapes the model writes: the part as a key ({"connections":
 * "Bluetooth"}), the thing asked about for its part ({"what": "dark mode"}), an app alone
 * ({"app": "WhatsApp"}) (cloud bench, 5 Dec).
 */
function phoneInfoArgs(args: Record<string, unknown>, spec: ToolSpec): Record<string, unknown> {
  const values = spec.args.what?.values ?? [];
  const plain = (x: unknown) =>
    typeof x === 'string'
      ? x
          .trim()
          .toLowerCase()
          .replace(/[\s_-]+/g, ' ')
      : '';
  const part = (x: unknown) => {
    const t = plain(x);
    if (!t) return '';
    if (values.includes(t.replace(/ /g, '_'))) return t.replace(/ /g, '_');
    const held = Object.entries(PHONE_INFO_HOLDS).find(([, v]) => v.some((h) => plain(h) === t));
    return held ? held[0] : '';
  };
  const keys = Object.keys(args).filter((k) => k !== 'what' && values.includes(k.toLowerCase()));
  const what =
    part(args.what) ||
    (keys.length === 1 ? keys[0].toLowerCase() : '') ||
    (typeof args.app === 'string' && args.app.trim() ? 'apps' : '');
  return what ? { ...args, what } : args;
}

/**
 * The pages of the phone's own settings phone_setting can open (PhoneControls.kt openPanel).
 * Android lets no app flip these switches, so the page opens and the user does it there.
 */
export const PHONE_PAGES = [
  'wifi',
  'bluetooth',
  'airplane',
  'internet',
  'nfc',
  'hotspot',
  'battery_saver',
  'location',
  'display',
  'dark_mode',
  'sound',
  'notifications',
  'date_time',
  'storage',
  'accessibility',
  'security',
  'apps',
  'language',
  'keyboard',
  'data_usage',
  'vpn',
  'about_phone',
  'sidekick_app',
  'media_output',
  'battery',
  'do_not_disturb',
  'default_apps',
  'privacy',
  'accounts',
  'developer',
  'system_update',
  'cast',
  'wallpaper',
  'night_light',
  'text_size',
  'printing',
  'home_screen',
] as const;
export type PhonePage = (typeof PHONE_PAGES)[number];

/** The Memory screen's pages show_saved can open (src/app/memory/index.tsx TABS; tested). */
export const MEMORY_PAGES = ['people', 'facts', 'todos', 'notes', 'timeline', 'saved'] as const;
export type MemoryPage = (typeof MEMORY_PAGES)[number];

/** What a question about the app is about, when not one setting (the help tool). */
const HELP_PARTS: string[] = ['features', 'settings', ...STATUS_PARTS];

export const TOOLS: ToolSpec[] = [
  EDIT_TOOL,
  LENS_TOOL,
  PICTURE_TOOL,
  {
    name: 'memory_search',
    desc: 'what I saw, heard, said, was told, or have in notes, calendar, contacts, shared files',
    kind: 'answer',
    args: {
      query: s('what to look for'),
      from: when('start, if a time is meant'),
      to: when('end'),
      person: s('who'),
      place: s('where'),
    },
  },
  {
    name: 'find_on_phone',
    // "the phone's own": asked for "the photo I just took" and "the people you have saved", the
    // sorter came here and the reply was "Phone search is off" (phone, 1.0.1). Those are
    // Sidekick's own data (last_photo, show_saved).
    desc:
      "find a photo, screenshot, document or file in the phone's own gallery and folders (not " +
      "Sidekick's memory or the photos taken in this chat) and say what it shows or says, " +
      'e.g. the latest invoice and its total',
    kind: 'info',
    args: {
      what: req('what to look for, in a few words'),
      type: oneOf(['photo', 'file', 'any']),
      newest: { type: 'boolean', desc: 'true if the latest or most recent one is wanted' },
      several: { type: 'boolean', desc: 'true if the request compares or adds up several files' },
      from: when('start, if a time is meant'),
      to: when('end'),
    },
  },
  {
    // Sidekick's own latest photo (assistant.ts looks at it again), never the phone's gallery.
    name: 'last_photo',
    desc: 'a question about the photo I just took or sent in this chat',
    kind: 'info',
    args: {},
  },
  {
    // The Memory screen's pages (src/app/memory): the page opens from a button under the reply.
    name: 'show_saved',
    desc:
      'show what Sidekick has saved in its Memory pages: people, facts about me, to-dos, notes, ' +
      'the timeline, saved items',
    kind: 'info',
    args: { page: oneOf([...MEMORY_PAGES], true) },
  },
  {
    name: 'recap',
    desc: 'summary of what I saw, said or did over a time span or on a topic, from memory, or notes of a meeting heard; never the notifications that came in',
    kind: 'answer',
    // Phone, 22 Dec: asked what they had missed, the person got a recap of the chat.
    limits: {
      cannot: 'say what came in on the phone or what I missed (notifications, messages, calls)',
      instead: 'missed',
    },
    args: {
      from: when('start'),
      to: when('end'),
      topic: s('topic, if any'),
      meeting: {
        type: 'boolean',
        desc: 'true for the notes, decisions or action items of a meeting or conversation',
      },
    },
  },
  {
    name: 'research',
    desc: 'only when I ask you to research or analyse a topic: web searches and a report with sources',
    // Phone, 22 Dec: a request to stop looking things up, or to start, became a topic to research.
    limits: {
      // Its words are tried ones: "names no topic" sent real research away (3 of 12, probe 22 Dec).
      cannot: 'turn online search on or off, start it or stop it (a setting of Sidekick)',
      instead: 'app_setting',
    },
    kind: 'info',
    args: {
      topic: req('what to research, as asked'),
      browse: {
        type: 'boolean',
        desc: 'true if I asked to search the web or google it myself (a web search to look through), not for a report',
      },
      news: { type: 'boolean', desc: 'true if about recent news or events' },
      deep: {
        type: 'boolean',
        desc: 'true if it needs depth: a detailed analysis, an account to date, a comparison or a how-to checked on several pages (a longer report, in the background); false for a short look',
      },
    },
  },
  {
    name: 'message',
    desc: 'send someone a text/WhatsApp/Telegram/Signal message',
    limits: NOT_A_CHECK,
    kind: 'action',
    args: {
      to: req('who gets it: one person, not the contact whose number is sent'),
      text: req('message, written as me (a short lead-in when only a number is sent)'),
      app: oneOf(['whatsapp', 'sms', 'telegram', 'signal', 'auto']),
      with_contact: s('a contact whose number is part of the message'),
      attach: ATTACH,
      at: s('time words, only if I said when to send it'),
    },
  },
  {
    name: 'email',
    desc: 'send an email',
    limits: NOT_A_CHECK,
    kind: 'action',
    args: {
      to: req('person or address'),
      subject: s(),
      body: req('email text'),
      attach: ATTACH,
      at: s('time words, only if I said when to send it'),
    },
  },
  {
    name: 'call',
    // "Phone someone" alone made the sorter pick this for "I need to talk to a shop assistant who
    // speaks Japanese", which then asked for contacts access (Gemma 4 E2B, 27 Nov). Saying it is a
    // phone call fixed that (docs/BENCH.md).
    desc: 'ring someone on the phone (a phone call)',
    kind: 'action',
    args: { to: req('person or number') },
    noTarget: 'call_back',
  },
  {
    name: 'draft',
    desc: 'send, cancel or change the draft waiting in the chat: its person, subject, words, day, time or place',
    kind: 'action',
    // change (actions.ts changeOpenDraft): only the parts said; day and time apart, so "make it
    // 4pm" keeps the day.
    args: {
      do: oneOf(
        ['send', 'cancel', 'change'],
        true,
        'send only to send it as it is; change when the request gives the draft a new person, subject, words, day, time, name or place, also when it says to send it to someone else or at another time',
      ),
      to: s('with change: the new person, if said'),
      subject: s('with change: the new email subject, if said'),
      text: s('with change: the new words of the message, written as me, if said'),
      // The day and the time as values the model fills from words of any language, read by code
      // with no time words (readback-logic.ts draftDay, draftClock). As words ("morgen früh",
      // "dix-huit heures") they went to the English time reader, which read none of them. The hour
      // and minute asked apart, as the alarm's are, lost the minutes of "half past four" beside
      // the draft's own time (fill bench, 22 Dec); one clock in digits keeps them.
      day: s(`with change: the new day, if a day is said: ${DRAFT_DAY_FORM}`),
      time: s(
        'with change: the new time of day, if one is said, as a clock in digits, H:MM: half past four is 4:30',
      ),
      ampm: oneOf(
        [...HALVES],
        false,
        'with a time: only when the request says or means a half of the day: am (morning) or pm (afternoon, evening, night)',
      ),
      title: s('with change: the event’s new name, if said'),
      place: s('with change: the event’s new place, if said'),
    },
  },
  {
    // Acts only while a confirmation card waits, said in the request (decide-logic.ts
    // cardState): a spoken "Yes." to "Delete 1 reminder…?" was sorted as a new question (vc18).
    name: 'card',
    desc: 'just my yes or no to the card waiting for my OK (the request says one waits), asking nothing new',
    kind: 'action',
    // Filled by the card's own pass in the app (decide.ts cardAnswer), which also says when the
    // request is about something else. Said for the arguments' step all the same: "Cancel" to a
    // delete card was filled as yes, cancelling the reminder (fill bench, 2 Dec).
    args: {
      do: {
        ...oneOf(['yes', 'no'], true),
        desc: 'yes: the card goes ahead; no (also cancel or stop): the card goes and nothing is done',
      },
    },
  },
  {
    name: 'reply_message',
    desc: 'reply to a chat message I got (just read out, or from someone), not reading or rewriting',
    limits: NOT_A_CHECK,
    kind: 'action',
    args: { text: req('reply, written as me'), to: s('person, if said') },
  },
  {
    name: 'read_messages',
    desc: 'read out my recent chat messages (WhatsApp and other apps), all or from someone',
    limits: {
      cannot: 'delete or change chat messages',
      reply:
        "I can read your chat messages out, but I can't delete or change them. You can do that in the chat app itself.",
    },
    kind: 'info',
    args: { from: s('person, as said') },
  },
  {
    name: 'clipboard',
    desc: 'a request about the text I copied (the clipboard): summarise, translate, explain it',
    kind: 'info',
    args: {},
  },
  {
    // Read from the phone's calendar when asked (actions.ts readCalendar), not from memory: asked
    // "what's in my calendar today" right after adding an event, the answer was "I do not have
    // access" (owner's phone, 29 Nov).
    name: 'calendar',
    // "On a day or in a week" took "What day of the week is Christmas Day?" from the date tool
    // (cloud bench, 29 Nov).
    desc: 'say what is in my calendar: events, appointments and meetings at some time, or when one is; or brief me, get me ready for a meeting: what to know before it (people, notes, last time)',
    kind: 'info',
    args: {
      when: s('the day or time span as said, e.g. today, tomorrow, Friday, this week'),
      about: s(
        'the event’s name, only if one is named, without words like event, e.g. dentist; left out when only a day or time is asked about',
      ),
      brief: {
        type: 'boolean',
        desc: 'true to prepare me for a meeting: what it is and what I have saved about it; left out to just list events',
      },
      // "When am I free?" (actions.ts readFreeTime): the gaps, worked out in code. Asked as a
      // choice of two, and the part of the day as a choice of three: as a flag to switch on
      // (`free`) with the part's hours to write (`after`, `before`), the flag was left out for
      // half of the questions not in English and the hours for all of them (fill bench, 21 and
      // 22 Dec). Code turns the choices into free, after and before (freeAsk), which the handler
      // and the benches read.
      want: oneOf(
        ['events', 'free'],
        true,
        'free when I ask when I am free or have time, or for free or open time, a gap or a window; events to say what is on',
      ),
      minutes: num(
        5,
        720,
        false,
        'with free: the length of free time wanted, in minutes, whenever a length is said: an hour is 60, half an hour 30',
      ),
      part: oneOf([...DAY_PARTS], false, 'with free: the part of the day, only if one is said'),
      after: s('with free: the earliest clock time, like 13:00, only if one is said'),
      before: s('with free: the latest clock time, like 17:00, only if one is said'),
    },
  },
  {
    name: 'delete_event',
    // Appointments and meetings, not "events": "Delete my weather routine" came here (routine).
    desc: 'delete or cancel appointments and meetings in my calendar (I confirm on a card first)',
    kind: 'action',
    args: {
      event: s(
        'the event’s name as said, without words like event or meeting; left out for every event in that time',
      ),
      when: s('the day or time span as said, if any'),
    },
  },
  {
    name: 'move_event',
    desc: 'change one of my calendar events: move it to a new time, rename it, or change its place',
    kind: 'action',
    args: {
      // Optional: a move that names no event ("move it to Friday") is filled with none and asked
      // which one (clarify-logic.ts guessedTarget); required, the request's own words were written
      // as the event (blind round 14 Dec, f-002, open after #598).
      event: s(
        'the event’s own name as said, without words like event or meeting; empty when it names none',
      ),
      to: s('the new time words, if it moves'),
      title: s('its new name, only if renamed'),
      place: s('its new place, only if that changes'),
    },
  },
  {
    name: 'texts',
    desc: 'read out my text messages (SMS): new ones, the last one, or those from someone; or look in them for what I ask (when my parcel arrives, a code)',
    limits: {
      cannot: 'delete, change or mark texts',
      reply:
        "I can read your texts, but I can't delete or change them. You can do that in your Messages app.",
    },
    kind: 'info',
    args: {
      about: s('what to find'),
      from: s('person, as said'),
      last: bool(false),
      unread: bool(false),
      when: s('time words'),
    },
  },
  {
    name: 'calls',
    desc: 'who called or phoned me, today or on a day: missed calls and call history',
    limits: {
      cannot: 'delete, clear or change the call history, or block a number',
      reply:
        "I can tell you who called, but I can't delete or change your call history. You can do that in your Phone app.",
    },
    kind: 'info',
    args: { from: s('person, as said'), missed: bool(false), when: s('time words') },
  },
  {
    name: 'call_back',
    desc: 'phone back whoever called me last',
    kind: 'action',
    args: {},
  },
  {
    name: 'event',
    desc: 'add an appointment or meeting to my calendar (not an alarm or a reminder)',
    kind: 'action',
    args: {
      title: req('the event itself, not the command (no "put" or "add")'),
      when: req('time words, e.g. Friday at 3pm'),
      // "3pm for 30 minutes" got an hour (owner's phone, 30 Nov).
      minutes: num(1, 10080, false, 'how long it lasts, if said, e.g. 30 or 90'),
      place: s(),
      repeat: oneOf(['daily', 'weekly', 'monthly', 'yearly']),
      remind: num(0, 40320, false, 'reminder minutes before, if said'),
      calendar: s('which calendar, if named'),
      invite: s('who to invite, if said'),
    },
  },
  {
    name: 'reminder',
    // Not for waking me or ringing at a clock time (that is alarm): a weekday "wake me up" became a PM reminder (h2h D06).
    desc: 'remind me of something with a notification at a time, or a to-do (if you are to do or tell me something then, that is routine)',
    // A question about when an alarm already set rings is not a new reminder (phone, 15 Dec).
    // A setting of the phone switched until a time is the phone's setting, in any language: the
    // time words pull the sorter here, and the repair by English words (decide-logic.ts
    // switchNotReminder) reads English only. The check's C sorts the request again without it.
    limits: {
      cannot:
        'say what is already set or when (my alarms, reminders, plans), or switch a setting of the phone on or off until a time (it only reminds)',
    },
    kind: 'action',
    args: {
      what: req('what to do'),
      when: s('time words, or empty for a to-do'),
      repeat: oneOf(['daily', 'weekdays', 'weekly', 'monthly', 'yearly'], false, 'if it repeats'),
      until: s('when it stops repeating, if said'),
    },
  },
  {
    // The list the user chose (reminders-tool.ts): Sidekick's own, or Apple Reminders on iPhone.
    name: 'todo_list',
    // Named for the list, not "my reminders": "Show me my alarms" came here (cloud bench, 29 Nov).
    // add: "Add bread to my to-do list" was sorted here, not as a reminder (cloud bench, 29 Nov);
    // it is added as the reminder tool adds it.
    desc: 'my to-do and reminders list: read out what is on it, add to it, tick one off as done, change a reminder on it, or delete some (I confirm on a card first)',
    kind: 'action',
    args: {
      do: {
        ...oneOf(['show', 'add', 'done', 'change', 'delete'], true),
        desc: 'done: tick off, check off or mark as done',
      },
      when: s('its new time words, only when it moves'),
      // "Only the thing": the whole request came as the title (cloud bench, 29 Nov). Several
      // things: "Add apples, bread and cheese to my shopping list" kept only "cheese" (vc13).
      title: s(
        'only the thing to add, tick off or delete (e.g. stamps; several things separated by commas), or its new wording when reworded',
      ),
    },
  },
  {
    name: 'routine',
    // "My routines: …, or show or delete them": "What routines do I have?" went to todo_list and
    // "Delete my weather routine" to delete_event (phone, vc13). Named as a list the user has,
    // as todo_list is, it sorts both right, with delete_event's line naming appointments and
    // meetings (docs/BENCH.md, "Listing and deleting routines"). Saying "not routines" on
    // todo_list or delete_event sent reminder deletes to the calendar instead, and "; list or
    // delete them" after the line cost 3 of the 202 (30 Nov). Setting one up and deleting wait
    // for a card (routines-tool.ts).
    desc: 'my routines: you carry out an instruction for me later, again and again, or when something arrives or happens (e.g. tell me the weather every morning, a summary at 6, read out messages from someone, when a notification arrives, when I get somewhere), or show or delete them',
    // Phone, 21 Dec: putting off notifications for an hour was sorted here, and the tool asked
    // when and what. What is already there (an alarm, a reminder, notifications) is snoozed or
    // cleared by its own tool: the check's C sorts the request again without this one.
    limits: {
      // A setting of the phone switched once until a time, in any language, is the phone's
      // setting (decide-logic.ts oneOffStateIsSetting reads English words only).
      cannot:
        'snooze, clear or stop an alarm, a reminder or notifications that are already there, or switch a setting of the phone once until a time or for a while (it only sets up instructions for later)',
    },
    kind: 'action',
    args: {
      do: oneOf(['add', 'show', 'delete'], true),
      when: s(
        'to add: e.g. in 10 minutes, at 5pm, every day at 6pm, on the 1st of every month at 9am, whenever Sam messages me, when a notification about my parcel arrives, when I get home (when it stops goes in until)',
      ),
      instruction: s('to add: what to do then; to delete: which routine'),
      until: s('to add: when it stops repeating, if said'),
    },
  },
  {
    name: 'alarm',
    clockFree: true,
    // Wake me up, ring at a time, once or repeating: reminders took these (h2h D06, G14, G15); "my next alarm" was looked up in the calendar (D10).
    desc: 'an alarm clock that rings at a time (wake me up); also turn one off, snooze it, show alarms or the next',
    kind: 'action',
    args: {
      // The hour, the minute and the half of the day apart, put together by code
      // (clock-half-logic.ts): asked for a 24-hour time, the model did the am/pm itself, and an
      // early wake-up came back as 17:30 (phone comparison, 21 Dec, T01); asked for "H:MM" with
      // the prompt's clock beside it, "ten past six" came back 16:06 (the hour of Now).
      hour: num(
        0,
        23,
        false,
        'the hour as said: 1-12, or 0-23 when said as a 24-hour time; a time said as minutes before an hour is the hour before',
      ),
      minute: num(
        0,
        59,
        false,
        'minutes past that hour: twenty to nine is hour 8, minute 40; half nine, where it means half an hour before nine, is hour 8, minute 30',
      ),
      ampm: oneOf(
        [...HALVES],
        false,
        'only when the request says or means a half of the day: am (morning, waking up) or pm (afternoon, evening, night)',
      ),
      in_minutes: num(1, 1440, false, 'only when said as a span from now: in 2 hours = 120'),
      label: s(),
      // Only for a repeat: a one-off said for tomorrow came back with the example's days ("Mon and
      // Wed") or today's (fill bench, 22 Dec), and rang every week.
      days: s('only for an alarm that repeats: the days it repeats on, e.g. weekdays or every day'),
      do: {
        ...oneOf(['set', 'cancel', 'snooze', 'show', 'next']),
        desc: 'set needs a time the request says, also to move an alarm to a new time; cancel turns an alarm off; show opens my alarms; next says when the next one rings (a question about my alarms)',
      },
    },
  },
  {
    name: 'timer',
    desc: 'start or cancel timers, all or one: a countdown of minutes or seconds (not an alarm clock)',
    limits: { cannot: 'say when an alarm rings (it only counts down timers)' },
    kind: 'action',
    args: {
      minutes: num(0.1, 1440, false, 'may be a fraction, e.g. 1.5 for 90 seconds'),
      label: s(),
      do: {
        ...oneOf(['set', 'cancel', 'left']),
        desc: 'cancel stops or cancels the timer; left for a question about a timer (how long is left, whether one runs)',
      },
    },
  },
  {
    name: 'navigate',
    desc: 'start turn-by-turn directions (take me home, go to a place)',
    kind: 'action',
    args: {
      // Two marks of the model's own reading, in any language, for what the map cannot be given
      // (tool-fit-logic.ts fitCall, before any card). `kind`: another person's home with no
      // address is asked for (blind round 14 Dec, f-032: a relative's home in a request with
      // several steps got the tips for a place nobody can name, and a card with no address before
      // that). `i_forgot`: a place the person cannot name, or no signal, is answered in words
      // (f-005). It was `known` yes or no, which marked a relative's home "no" (18 of 18 made-up
      // ones), and shown in the example, public places too (the airport, the town hall: 8 of 34);
      // asked about the speaker's own words, it marks 8 of 8 places only told about and none of 17
      // plain routes (probes, 22 Dec). Both in the example: left optional, they were seldom written.
      kind: {
        ...oneOf(['place', 'mine', 'someone'], true),
        soft: true,
        desc: 'place: a named or public place, an address, or the nearest of a kind; mine: my own home or work; someone: where a relative or a friend lives, named or called what they are to me, also said only as going to them, with no address',
      },
      i_forgot: {
        ...oneOf(['no', 'yes'], true),
        soft: true,
        desc: 'yes: my own words say that I forgot or do not know what the place is called or where it is, that somebody told me about it, or that I have no signal; no: I just say where to go',
      },
      destination: req('as the request says it'),
      mode: oneOf(['driving', 'walking', 'transit', 'cycling']),
      home_of: s(
        'only when it is where another named person lives: that person; empty for a business, a public place, my own home or an address I give',
      ),
    },
  },
  {
    // One leg of a journey as tappable links (trip-logic.ts): a far place, which way and how, with
    // no booking. A trip of several legs is several steps of the agent loop, one call each.
    name: 'trip',
    desc: 'links to plan a trip: flights, trains, long routes (not “take me to” or sights)',
    kind: 'info',
    args: {
      to: req('where to: a place, airport or station, as said'),
      from: s('where from, or empty for here'),
      by: {
        ...oneOf([
          'any',
          'flight',
          'train',
          'coach',
          'drive',
          'transit',
          'walk',
          'cycle',
          'quickest',
        ]),
        desc: 'quickest: a far place, no way said (drive to an airport, flight, onward); flight if flights are asked; train or coach if said; transit: local bus or metro; drive for a car; any: every way',
      },
      when: s('today, tomorrow or a date, for a flight; empty for now'),
      home_of: s(
        'only when it is where another named person lives: that person; empty for a business, a public place, my own home or an address I give',
      ),
    },
  },
  {
    // Links for the errands that end on a website or the Maps app (links-logic.ts): the model
    // chooses the kind and the words; nothing is booked. Trains and flights are `trip`.
    name: 'links',
    desc: 'links to book or find a table, hotel, tickets, price, trade, takeaway, parking, charging, film',
    kind: 'info',
    args: {
      kind: {
        ...oneOf(
          [
            'restaurant',
            'hotel',
            'event',
            'shopping',
            'service',
            'takeaway',
            'parking',
            'charging',
            'recipe',
            'film',
          ],
          true,
        ),
        desc: 'event: tickets, a show or a match; shopping: where to buy or compare prices; service: a plumber, dentist, shop',
      },
      query: s('what exactly: the food, the thing to buy, the trade, the title, as said'),
      near: s('the place or town, or empty for near me'),
      when: s('today, tomorrow or a date, if said'),
    },
  },
  {
    name: 'ride',
    desc: 'order a taxi or ride (only when a taxi, cab or ride app is said)',
    kind: 'action',
    args: { destination: s('where to, as said'), app: oneOf(['uber', 'bolt', 'lyft', 'freenow']) },
  },
  {
    name: 'app_search',
    desc: 'search inside an app or the web; show or find places on the map',
    kind: 'action',
    args: {
      app: oneOf(
        ['youtube', 'spotify', 'amazon', 'playstore', 'maps', 'google', 'web', 'waze'],
        true,
      ),
      query: req(),
      home_of: s(
        'only when it is where another named person lives: that person; empty for a business, a public place, my own home or an address I give',
      ),
    },
  },
  {
    name: 'play',
    desc: 'start playing music, a podcast or a video',
    kind: 'action',
    args: { query: req(), app: s('app name, if said') },
  },
  {
    name: 'media',
    desc: 'control what plays: pause, resume, skip, stop, go back or forward some seconds, or say what plays',
    kind: 'action',
    args: {
      command: {
        ...oneOf(['play', 'pause', 'skip', 'previous', 'stop', 'forward', 'back', 'what'], true),
        desc: 'skip goes to the next song; forward or back (rewind) move some seconds in this one',
      },
      seconds: { type: 'number' },
    },
  },
  {
    name: 'open_app',
    desc: 'open or bring up an app on the phone',
    kind: 'action',
    args: { name: req('app name') },
  },
  {
    // The user's own automations (automations.ts): an Apple Shortcut on iPhone, a Tasker task
    // on Android. Apps can't read the list of shortcuts, so the name goes as said.
    name: 'run_automation',
    desc: 'run one of my own automations by its name: a shortcut from the Shortcuts app, or a Tasker task',
    kind: 'action',
    args: {
      name: req('its name as said, without the words shortcut or task'),
      input: s('text to hand to it, only if given'),
    },
  },
  {
    name: 'phone_setting',
    desc:
      'only when I want a setting switched or opened: torch, volume, ringer (silent, vibrate), ' +
      'do not disturb, brightness, auto-rotate, screen timeout, Bluetooth or Wi-Fi on or off; or a ' +
      'page of the phone’s own settings (airplane mode, hotspot, battery saver, location, ' +
      'display, text size, sound; not the camera or listening)',
    // Phone, 21 Dec: putting one app's notifications off for half an hour was sorted here (the
    // notifications page of the phone's settings) and an Allow card to open that page came up.
    // The check's C sends it back to the sorter for its next word (decide.ts); on the runner the
    // sorter still says routine for such requests (decide bench p1221b-quiet-*, open).
    limits: {
      cannot:
        'snooze or clear notifications that came in, or quiet one app for a while (it only switches a setting or opens a settings page)',
    },
    kind: 'action',
    args: {
      setting: oneOf(
        [
          'torch',
          'volume',
          'ringer',
          'dnd',
          'brightness',
          'auto_rotate',
          'screen_timeout',
          ...PHONE_PAGES,
        ],
        true,
      ),
      on: bool(false),
      level: num(0, 100, false, 'percent'),
      change: oneOf(['up', 'down', 'mute', 'unmute', 'max', 'auto', ...RINGER_MODES]),
      stream: oneOf([...VOLUME_STREAMS]),
      seconds: num(5, 3600, false, 'for screen_timeout'),
    },
  },
  {
    name: 'phone_info',
    // Steps moved to the health tool's line; asked here they are still answered (tools.ts).
    desc: 'read the phone’s state, changing nothing: battery and charging, storage, memory, is Bluetooth, Wi-Fi, airplane mode, dark mode or another switch on, volume and brightness levels, phone model and Android version, which apps are installed, time spent in apps (screen time), or what I copied',
    kind: 'info',
    args: {
      what: {
        type: 'string',
        values: [
          ...PHONE_STATUS_KINDS,
          'battery_health',
          'storage',
          'downloads',
          'steps',
          'screen_time',
          'clipboard',
        ],
        required: true,
        desc: PHONE_INFO_HINT,
      },
      day: oneOf(['today', 'yesterday', 'week']),
      app: s('the app, for screen time or apps'),
    },
  },
  {
    // Read when asked from Health Connect or Apple Health (health.ts); nothing is stored.
    name: 'health',
    // Sleep first: "How did I sleep last night?" was sorted as a memory question (cloud bench, 29 Nov).
    desc: "how long or how well I slept, how many steps I took, how far I walked, my heart rate, my workouts (read from the phone's health data, not from memory)",
    limits: {
      cannot: 'add, change or delete health data',
      reply:
        "I can read your health data, but I can't add, change or delete it. You can do that in your health app.",
    },
    kind: 'info',
    args: {
      what: oneOf([...HEALTH_KINDS], true),
      when: s('the day or time span as said, e.g. today, last night, this week'),
    },
  },
  SMART_HOME_TOOL,
  {
    name: 'birthdays',
    desc: 'birthdays from contacts: when a named person’s is, days until it, who has the next',
    kind: 'info',
    args: { name: s(), within: oneOf(['next', 'week', 'month']) },
  },
  {
    name: 'weather',
    desc: 'weather forecast',
    kind: 'info',
    args: {
      // Main's wording, kept: one that asked for both of two named places in the one value
      // ("A or B", for the app to ask which) made the step decline two questions that name no
      // place and no weather word ("when will it next rain?", "what time does the sun go down
      // tonight?": fill bench, 23 Dec). Two places are still asked about when the step writes
      // both (location-logic.ts placeFor); written as the first alone, that one is shown.
      place: s('town, or empty for here'),
      day: s('e.g. today, tomorrow, Saturday'),
    },
  },
  {
    name: 'location',
    desc: 'where I am, the nearest town or city and what places are near here, where I was, parked, or how long I stayed somewhere',
    kind: 'info',
    args: {
      // nearest_places: "What's the nearest city to here?" had no value of its own, was filled as
      // where_now and got "You're in <village>" again (phone, 1.0.1). One value for every
      // "nearest …" and "what's near here": the model answers from the rows of places around
      // (location.ts nearbyPlaces), so code never decides what a town or a city is.
      question: {
        ...oneOf(
          [
            'nearest_places',
            'where_now',
            'where_was',
            'parked',
            'last_visit',
            'time_at',
            'visited',
          ],
          true,
        ),
        // As `nearby`, and as `nearest` listed after where_now, "What's the nearest city to
        // here?" and "Which town is closest to me?" were filled as where_now (cloud bench,
        // 29 Nov): it is named for what it gives and listed first.
        desc:
          'parked: where my car, bike or other vehicle is, also when I cannot find it or forgot where I left it, whatever place I name; ' +
          'nearest_places: any question about the nearest or closest town, city or place, ' +
          'or what is near here; where_now: only where I am now',
      },
      place: s(),
      when: s('time words, for where_was / time_at / visited'),
    },
  },
  {
    name: 'name_place',
    desc: 'name the place I am at',
    kind: 'action',
    args: { name: req('the new name alone, not the words for the place ("this place", "here")') },
  },
  {
    // The camera now, split from `look` so the sorter's own pick says "now": this tool has no
    // arguments, so the argument pass (11 to 13 s of prompt on a Pixel 5) is not run for it
    // (fillTool). `look` keeps the arguments for what was seen earlier.
    name: 'look_now',
    desc: "what the camera sees now (what this is, what a sign says), or my correction; not the phone's screen",
    kind: 'info',
    args: {},
  },
  {
    // The camera: its view now (assistant.ts answers from its last frames; camera off: it says
    // so), or what it saw earlier (memory/recall.ts searches the kept frames). The model says
    // which through the arguments; no word list does ("What am I looking at right now?" was
    // taken as a watch, camera on or off).
    name: 'look',
    requestFirst: true,
    desc: 'say what the camera saw earlier (where I left something, when I last saw it, how many I passed, show me the video); not now',
    kind: 'info',
    args: {
      thing: s('what to find or read, in a few words'),
      earlier: bool(
        false,
        'true when I ask about the past (what I saw, did, left or passed, what something said or was): where I left something, when I saw it, how many I passed, how many crossed or were there (said in the past tense); false only for what is in front of the camera now: what this says, what that is, is it moving, how many are there now',
      ),
      when: s(
        'the time words the request says (five minutes ago, this morning); leave out if none',
      ),
      during: s('what was being said then, if said'),
      count: bool(false, 'how many'),
      show: oneOf(['photo', 'clip'], false, 'clip when asked for the video'),
      order: oneOf(['newest', 'oldest'], false, 'oldest for the first time, else newest'),
      measure: oneOf(
        [...MEASURES],
        false,
        'whole range: duration, times (how many), when (arrived, left), state (still), changes',
      ),
    },
  },
  {
    name: 'watch',
    desc: 'keep an eye out with the camera and tell me when it sees something (from now on, not what it sees now)',
    kind: 'action',
    args: { thing: req(), every: bool(false) },
  },
  {
    name: 'stop_watching',
    desc: 'stop a camera watch',
    // "Stop ..." of anything Sidekick does by itself came here, in any language but English.
    limits: {
      cannot:
        'stop anything else Sidekick does: looking things up online, talking, reading answers aloud, saying who calls (its settings)',
      instead: 'app_setting',
    },
    kind: 'action',
    args: { thing: s() },
  },
  {
    name: 'find_phone',
    desc: 'ring this phone loudly, or stop it ringing',
    kind: 'action',
    args: { stop: bool(false) },
  },
  {
    name: 'speech_speed',
    desc: 'change how fast you speak',
    kind: 'action',
    args: { change: oneOf(['faster', 'slower', 'normal']), percent: num(50, 200) },
  },
  {
    name: 'listening',
    desc: 'start or stop listening to the conversations around me, or show them as live captions',
    kind: 'action',
    args: {
      on: bool(),
      // The captions screen (captions.ts): large text of what is heard; Listen is left as it is.
      captions: {
        type: 'boolean',
        desc: 'true to show what is said as large text on the screen (live captions, subtitles for people talking)',
      },
    },
  },
  {
    name: 'camera',
    desc: 'switch the live camera on or off, or film or photograph what is in front (not a screenshot)',
    kind: 'action',
    args: {
      on: bool(false),
      take: oneOf(['photo', 'video']),
      timer: num(0, 30, false, 'seconds to wait before taking it'),
      seconds: num(2, 30, false, 'video length'),
    },
  },
  {
    name: 'camera_setting',
    // "how the live camera works" keeps "Use the selfie camera" off camera_app (cloud bench,
    // 5 Dec: "change the camera: lens ..." sent it there).
    desc:
      'change how the live camera works: front or back (selfie) camera, lens (wide, telephoto, ' +
      'macro), zoom, flash, brightness, self-timer, frame rate, image detail',
    kind: 'action',
    args: {
      frames: s('frame rate: more, fewer, normal, or a number per second'),
      lens: oneOf(['front', 'back', 'flip', 'main', 'wide', 'tele', 'macro']),
      zoom: s('a factor such as 3, or in, out, reset'),
      flash: oneOf(['on', 'off', 'auto']),
      brightness: oneOf(['brighter', 'darker', 'normal']),
      timer: num(0, 30, false, 'self-timer seconds, 0 for off'),
      detail: oneOf(['low', 'medium', 'high', 'higher', 'lower', 'normal']),
    },
  },
  {
    name: 'app_setting',
    desc:
      "say or change one of Sidekick's own settings (privacy, listening, online lookup, " +
      'consent, app lock, keep periods, voices, connections, models, routines, being ' +
      'the phone’s assistant app), list a part of Settings, or delete what Sidekick has saved ' +
      'in memory (the last hour, today, everything). Not the phone’s own settings, not clearing the chat',
    kind: 'action',
    args: {
      do: oneOf([...SETTING_OPS]),
      setting: {
        type: 'string',
        values: [...SETTING_IDS, ...Object.keys(SETTING_GROUPS), 'all'],
        required: true,
        // Phone, 15 Dec: asked to wipe what Sidekick remembers, the fill said keep_memories (how
        // long memories are kept) and the reply only read that period out.
        // Phone, 20 Dec: asked to erase everything it remembers, the fill said all, and the reply
        // listed the parts of Settings: all is only for listing every part.
        desc: 'the setting meant; for list, any of that part, or all; keep_ ones are how long things are kept, delete_ ones erase now (delete_everything: all)',
      },
      value: s('the new value or the item, as said (e.g. on, 30 days, front, a name)'),
      minutes: num(1, 525600, false, 'to delete: minutes back from now, as said (ten minutes: 10)'),
      from: when('to delete a stretch of time: where it starts'),
      to: when('to delete a stretch of time: where it ends (now if not said)'),
    },
  },
  {
    name: 'missed',
    desc: 'catch me up on what I missed: what came in during a meeting, a lunch or while I was busy or away (the unread notifications, not email), by person and app; or look in them for what I ask (a parcel, an appointment); or clear, snooze them',
    limits: {
      // Phone, 20 Dec: with "texts or emails themselves (clearing notifications from anyone is
      // what it does)" the check said C to clearing one mail app's notifications.
      cannot:
        'delete the call log, or the texts and emails kept in their own apps (it clears their notifications)',
      reply:
        "I can read, clear and snooze your notifications, but I can't delete your call history, texts or email. You can do that in the app that keeps them.",
    },
    kind: 'info',
    args: {
      // First and required: left out, a request to quiet one app came back as {"about": the app},
      // a summary of its notifications (snooze bench, 22 Dec: 7 of 50).
      do: oneOf(
        ['summary', 'clear', 'snooze'],
        true,
        'snooze: mute, hold back or put off for a while; clear: take away what is there; summary: tell me what came in',
      ),
      about: s('for a summary: what to find'),
      since: when('for a summary: from when, only if a time is said (this morning, since Monday)'),
      // With "app or person; left out for all" the app named was left out and all were snoozed
      // (fill bench, 22 Dec: three of three in English, Dutch and Italian; two of three so). A
      // choice between all and one beside it lost two counted cases and was dropped.
      from: s(
        'the app or person whose notifications, whenever one is named in the request; left out only for all of them',
      ),
      minutes: num(1, 1440),
    },
  },
  {
    // Typed into the chat, feedback was answered as a task with promises ("I will strive to…").
    // Now the reply says plainly that Sidekick can't change itself; nothing is kept. Sent to
    // the makers (an email draft) only when asked.
    name: 'feedback',
    desc:
      'I give feedback about Sidekick itself (a complaint, a bug or a wish about the app, its ' +
      'buttons or its answers), or ask to send feedback to its makers',
    kind: 'action',
    args: {
      text: req('the feedback, as said'),
      send: {
        type: 'boolean',
        desc: 'true if I ask to send or tell it to the makers; false if I only say it',
      },
    },
  },
  {
    name: 'calculate',
    desc: 'work out one sum exactly (+ - * / ^ % sqrt and brackets)',
    kind: 'info',
    args: { expression: req('the sum in symbols, e.g. (17*23)+4 or 15%*240') },
  },
  {
    name: 'convert',
    // Cooking (cups of flour to grams) is a conversion too: without "cooking" the model answered
    // "How many grams is 3 cups of flour?" itself, that there is no conversion (phone, vc13).
    desc: 'convert units, money (length, weight, volume, cooking, speed, area, data, time, temperature)',
    kind: 'info',
    args: {
      amount: num(-1e12, 1e12, true),
      from: req('unit, with the ingredient if one is named (e.g. cups of flour)'),
      to: req('unit or currency'),
    },
  },
  {
    // The phone works the weekday out; the model's own guess was a day off ("25 December 2026
    // is a Thursday", a Friday) and gave a weekday to 29 February 2025 (phone, vc16, 1 Dec).
    name: 'date',
    desc: "today's date, which weekday any date is (or whether the date exists), the date some days or months before or after a date (a notice period, a lease), days until or since a date I give (not a person’s birthday), leap years, days in a month (not which days are holidays)",
    limits: { cannot: 'read my alarms, calendar or plans' },
    kind: 'info',
    args: {
      ask: oneOf(
        ['today', 'weekday', 'days_until', 'days_since', 'leap_year', 'days_in_month', 'add_days'],
        true,
      ),
      // As said, not as a YYYY-MM-DD: asked for one, the model may "correct" a date that does
      // not exist; date-words.ts reads either and says when a date doesn't exist.
      date: s('the date as said (e.g. 25 December 2026), if a date is meant'),
      days: num(-100000, 100000),
      months: num(-1200, 1200, false, 'months to add, with add_days'),
      year: num(1, 9999),
      month: num(1, 12),
    },
  },
  {
    // Offered last among the exact-work tools: calculate, convert and date are tried first. The
    // model writes the code; the phone runs it in a sandbox with no network or files (sandbox.ts).
    name: 'run_js',
    desc: 'exact work that is more than one sum: counting, primes, sequences, the digits of a big power, a whole list of numbers, dates or units; you write a few lines of JavaScript and the phone runs them',
    kind: 'info',
    args: {
      code: req(
        'JavaScript; its last expression is the answer; a program in another language is written out in JavaScript',
      ),
    },
  },
  {
    name: 'time_in',
    desc: 'the time now, here or in another city or country; a clock time converted to another place',
    kind: 'info',
    args: {
      place: s('the place the time is wanted in; leave out when it names none (the time here)'),
      at: s('a clock time given, to convert, as said with its place'),
    },
  },
  {
    // Read from the offline rules in holidays-logic.ts: no list is downloaded.
    name: 'holidays',
    desc: 'public and bank holidays in any country: when one falls, whether a day is one, the next (known on the phone, not a lookup)',
    kind: 'info',
    args: {
      country: s('a country, only if one is named'),
      name: s('the holiday'),
      year: num(1900, 2200),
    },
  },
  {
    // Worked out on the phone from the position and the date (sky-logic.ts).
    name: 'sun_moon',
    desc: 'sunrise or sunset time at any place, how long the day is, the moon phase (not the forecast)',
    kind: 'info',
    args: {
      what: oneOf(['sun', 'moon'], true),
      place: s('a town, only if one is named'),
      day: s('a date or weekday the request names; empty: today'),
    },
  },
  {
    // Online lookup only, and only when asked: no polling (live-info.ts).
    name: 'trending',
    desc: 'what is trending or most read now (not the news)',
    kind: 'info',
    args: {},
  },
  {
    name: 'alerts',
    desc: 'severe-weather warnings and watches, earthquakes (not the forecast)',
    kind: 'info',
    args: {
      what: oneOf(['weather', 'earthquakes'], true),
      place: s('a town, only if one is named'),
    },
  },
  {
    // Online lookup only, and only when asked: OpenStreetMap through a public Overpass server
    // (osm-places.ts, ADR 19). The kind is one of OpenStreetMap's own tag values, chosen by the
    // model in any language; a place's own name is searched as written on the map.
    name: 'places',
    desc: 'a shop, pharmacy, museum or other place near me or in a town, and its opening hours',
    kind: 'info',
    args: {
      kind: oneOf(Object.keys(PLACE_KINDS), false, 'the kind of place, if one fits'),
      name: s("the place's own name, only if one is said"),
      near: s('a town, only if one is named'),
      when: when(
        'the day and time asked about (a weekday: the next one), only if said; empty: now',
      ),
    },
  },
  {
    name: 'remember',
    // "Forget my test locker code" went to a plain answer that said it had forgotten (vc13):
    // forgetting is this tool's too, with a confirmation card (forget-tool.ts).
    desc: 'keep or forget a fact about me or my things that I state (I’m vegetarian, my sister is Lena, the car is now on level 5) or say to remember; “forget …”; not a picture or text I sent',
    kind: 'action',
    // `do` is required and says the choice in words. With an optional `forget` flag (example
    // {"fact": "..."}), "Forget my test locker code" said just after "Remember that my test locker
    // code is 2468" was filled {"fact": "test locker code"}, so it was saved again as a new fact
    // (phone, vc18, 2 Dec): a flag left out read as remember. As with the note tool's `do`.
    args: {
      do: {
        type: 'string',
        values: [...REMEMBER_DOS],
        required: true,
        desc: 'remember: save a new fact I tell you; forget: I ask you to forget or delete a fact you saved',
      },
      fact: req('the fact, as said; to forget: which fact, as said'),
    },
  },
  {
    name: 'translate',
    desc: 'translate text into another language, or interpret a spoken conversation in it (help me talk to them), or subtitle the video or sound my phone is playing, or download a language pack ("get French")',
    kind: 'action',
    args: {
      text: s(
        'only the words to translate (when I say what to tell someone, just those words, not my instruction), or empty for the text in a photo (sent now or earlier in this chat)',
      ),
      // "Open the interpreter, Japanese and English": both are passed and the phone keeps the
      // one that isn't the owner's (interpreter-logic.ts theirLanguage).
      to: req('language; to talk with someone, every language named'),
      // One tool for both: Gemma 4 E2B's sorter picked "translate" for 3 of 5 conversation
      // requests when interpreting was a tool of its own (bench/interpreter/routing.ts).
      talk: {
        type: 'boolean',
        desc: 'true if I want help talking with a person in that language (to open the interpreter: interpreting between us, both ways, out loud); false for a text to translate',
      },
      playing: {
        type: 'boolean',
        desc: 'true for subtitles of the video or audio my phone is playing',
      },
      // "Download French": the language's offline pack (language-packs.ts), nothing to translate.
      offline: {
        type: 'boolean',
        desc: 'true to download the language for offline use (nothing to translate)',
      },
    },
  },
  {
    // Typed or said in the chat, not to the interpreter screen (which reads its own turns):
    // without a session open the reply says so (interpreter-logic.ts interpreterControl).
    name: 'interpreter',
    desc: "stop interpreting, or change the other person's language in the interpreter",
    kind: 'action',
    args: {
      stop: { type: 'boolean', desc: 'true to stop interpreting' },
      to: s("the other person's new language, if named"),
    },
  },
  {
    name: 'repeat',
    desc: 'say the last answer again, or read it out loud',
    limits: {
      cannot:
        'switch reading answers aloud, or saying who calls, on or off from now on (a setting of Sidekick)',
      instead: 'app_setting',
    },
    kind: 'action',
    args: {},
  },
  {
    name: 'play_recording',
    desc: 'play back the saved recording of something said near me (to hear it again)',
    kind: 'info',
    args: {},
  },
  {
    // Answered by the model from the app guide and the app's state now (app-guide.ts).
    name: 'help',
    desc: 'a question about Sidekick itself: what it can do or if it can (“Can you…?”), how its own buttons, screens and features work, what a setting does or which to change for a goal (battery, speed), or its own state: version, updates, what’s new, models, storage use, permissions, what it just showed',
    kind: 'info',
    args: {
      // Required, so the reply's example shows it: left optional, the model wrote other shapes
      // ({"help": {"controls": "…"}}) and the whole guide was read (cloud bench, 29 Nov).
      about: {
        type: 'string',
        // Two parts, not three: asked to tell what it can do from how its buttons work, the
        // model said "abilities" for a question about the mic button (cloud bench, 29 Nov).
        // One argument, not two: with the setting as a second, optional argument the model
        // wrote {"help": "settings"}, then {"about": "settings"} or {"about":
        // "film_when_locked"} on the retry, and a question about one setting ("About the “Online
        // lookup” setting (online_lookup): …") lost its setting in 4 of 4 cases (cloud bench, 29
        // Nov). A setting's id is now a value of this argument; validateCall gives it back as
        // {about: 'settings', setting: id}.
        values: [...HELP_PARTS, ...SETTING_IDS, ...Object.keys(SETTING_GROUPS)],
        required: true,
        desc: 'features: what it can do, how its buttons and screens work; settings: which setting to change; version: its version, updates, what’s new; resources: what is downloaded (models, voices, languages), what else could be, space used or free and what to delete, memory, battery; permissions: allowed, switched on; recent: notes, cards, errors just shown; screen: what is on screen now; sources: where my last answer came from (what I searched, which sites, why it found nothing), never a new search; or one setting’s id',
      },
    },
  },
  {
    // The chat screen's New chat (assistant.ts startNewChat): nothing saved is deleted.
    name: 'new_chat',
    desc: 'start a new chat: clear this chat or conversation from the screen (nothing saved in memory is deleted)',
    kind: 'action',
    args: {},
  },
  {
    name: 'scan',
    desc: 'read a QR code or barcode with the camera',
    kind: 'action',
    args: {},
  },
  {
    name: 'list_watches',
    desc: 'say what the camera is watching for',
    kind: 'info',
    args: {},
  },
  {
    name: 'add_contact',
    desc: 'save a new person in my contacts with the phone number or email I give',
    kind: 'action',
    args: {
      name: req(),
      phone: s('the number, as said'),
      email: s(),
      address: s(),
      birthday: s('e.g. 12 March'),
    },
  },
  {
    name: 'contact_number',
    desc: 'my contacts: who is called a name, a person’s phone or mobile number or email (never a web lookup)',
    kind: 'info',
    args: { name: req() },
  },
  {
    // The phone's own contacts are changed, after a card that states each field before and
    // after (contact-edit.ts).
    name: 'change_contact',
    desc: 'change a person already in my contacts: number, email, name, company, address or birthday (I confirm on a card first)',
    kind: 'action',
    args: {
      name: req('the contact, as they are called now'),
      phone: s('the new number, as said'),
      email: s('the new email'),
      new_name: s('the new name, only if renamed'),
      company: s('the new company, only if said'),
      address: s('an address to add'),
      birthday: s('the birthday, e.g. 12 March'),
    },
  },
  {
    name: 'delete_contact',
    desc: 'delete a person from my contacts (I confirm on a card first)',
    limits: { cannot: 'delete call history, texts or messages (only a whole contact)' },
    kind: 'action',
    args: { name: req('the contact, as said') },
  },
  {
    // Kept in Sidekick, or handed to the notes app chosen in "Where notes go" (notes-tool.ts).
    // "Make a note titled Test note…" went to Keep's share screen and stranded the user there
    // (phone, 30 Nov): notes now stay here unless that setting names an app.
    name: 'note',
    desc: 'my notes: write one, read or search them, add to, change or delete them (I confirm deletes on a card); keep for later, so I can find it again: a picture, screenshot, link or text I sent or copied (the default for a picture with no question or edit); not a reminder, nor a fact about me to keep',
    kind: 'action',
    // `do` is required and says the choice in words: with an optional `add|show|append|…`
    // (example {"do": "add"}) "Find my note about…" and "Add … to my note" each made a new note
    // (phone, vc16, 1 Dec): a word outside the list was dropped and the tool fell back to a
    // new note, and "add" read as "add to". Now a word outside the list is asked again. Not
    // "add_to": "Add a note to my notes app: …" took it (cloud fill bench, 1 Dec).
    args: {
      do: {
        type: 'string',
        values: [...NOTE_DOS],
        required: true,
        desc:
          'new: a new note (also "add a note"); find: read or search notes; append: add words ' +
          'to the end of one note the request names; change one; delete; keep: save something ' +
          'for later that I sent or shared here, or copied (a picture, a link, text), as it is',
      },
      text: s('the words, as said'),
      title: s('a title, only if said'),
      about: s('which note, in a few words'),
      of: {
        type: 'string',
        values: [...KEEP_OFS],
        desc: 'to keep: said = the words I said; attached = the picture or file I sent here; copied = the text I copied',
      },
    },
  },
  {
    // The Camera app, not Sidekick's live camera (the camera tool).
    name: 'camera_app',
    // Not "selfie": "Use the selfie camera" (the live camera's lens) went here (cloud bench, 30 Nov).
    desc: 'open the phone’s own Camera app so I can take a photo or a video there myself',
    kind: 'action',
    args: { mode: oneOf(['photo', 'selfie', 'video'], true) },
  },
  {
    // Sidekick's own record of what it did (activity.ts), read only when asked: the rows go
    // to the model, which answers from them.
    name: 'activity',
    // "What you did for me earlier: events you added…, alarms, …" took "Add bread to my to-do
    // list", "Recap my day" and "What did I do yesterday?" (cloud bench, 29 Nov): the line
    // now says it is a question about the assistant's own past actions.
    desc:
      'your own record of what you already added, sent, set, changed or deleted for me, and ' +
      'whether you did (a question about the past; not what I did myself or my day, not ' +
      'something to do now; not what came in or happened on my phone)',
    kind: 'info',
    args: {
      from: when('start, if a time is meant'),
      to: when('end'),
      kind: {
        ...oneOf([...ACTIVITY_KINDS]),
        desc: 'the kind of action asked about, if one: calendar for events, message for texts',
      },
      app: s('the app, only if one is named'),
      // "what you did for me earlier" was written here (cloud bench, 29 Nov).
      about: s('a person’s name or an event’s title, only if the request says one'),
    },
  },
  // Offered only in the app state each needs (device-tools-logic.ts offeredNow; decide.ts).
  ...DEVICE_TOOLS,
];

export const toolByName = (name: string) => TOOLS.find((t) => t.name === name);

/**
 * Tools never offered to a routine run: a routine's question can carry outside text (an incoming
 * message), so nothing that acts at once on the phone is allowed — only answers and draft cards.
 */
export const NOT_IN_ROUTINES = new Set([
  // The reading in parts the chat is doing now (reading-now.ts).
  'reading',
  'edit_photo',
  'lens_search',
  'make_picture',
  'routine',
  'alarm',
  'timer',
  'navigate',
  'ride',
  'app_search',
  'play',
  'media',
  'open_app',
  'phone_setting',
  'name_place',
  'watch',
  'stop_watching',
  'find_phone',
  'speech_speed',
  'listening',
  'camera',
  'camera_setting',
  'app_setting',
  'interpreter',
  // A routine's text can carry outside words: never send, reply, call back, move or read copied text.
  'draft',
  'card',
  'reply_message',
  'call_back',
  'move_event',
  'delete_event',
  'add_contact',
  'change_contact',
  'delete_contact',
  'note',
  'camera_app',
  'clipboard',
  // Automations and reminders act at once or need the user's card; smart_home may only read
  // from a routine (smart-home.ts refuses the rest).
  'run_automation',
  'todo_list',
  // The chat screen's own: a routine has no chat to clear, no camera view and no feedback to give.
  'new_chat',
  'look',
  'look_now',
  'last_photo',
  'show_saved',
  'feedback',
  // A found file, the chat's last answer and the screen belong to the chat, not to a routine.
  'file_action',
  'save_as',
  'screen_text',
  // Voices heard are named by the user in the chat, never by a routine's text.
  'name_voice',
  // A photo, a sheet and a mailbox belong to the chat: mail text from outside must never start
  // a send, and the card needs the user.
  'receipt_rows',
  'mailbox',
]);
const norm = (q: string) =>
  ` ${q
    .toLowerCase()
    .replace(/[’']/g, "'")
    .replace(/[^a-z0-9' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;

function argLine(name: string, a: ArgSpec): string {
  const opt = a.required ? '' : '?';
  const type = a.values ? a.values.join('|') : a.type === 'datetime' ? 'YYYY-MM-DDTHH:MM' : a.type;
  return `${name}${opt}: ${type}${a.desc ? ` (${a.desc})` : ''}`;
}

/** One compact line per tool. */
export function catalogText(tools: ToolSpec[]): string {
  return tools
    .map((t) => {
      const args = Object.entries(t.args).map(([n, a]) => argLine(n, a));
      return `${t.name}(${args.join(', ')}): ${t.desc}`;
    })
    .join('\n');
}

/** The most the model may write to fill a tool's arguments: a few lines of code take more than a name. */
export const fillTokens = (tool: string) => (tool === 'run_js' ? 400 : 140);

export const ROUTER_SYSTEM =
  "You pick the phone assistant's tool for a request. Reply with one JSON object only, no other text.";

const two = (n: number) => String(n).padStart(2, '0');
export function localIso(d: Date): string {
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/**
 * The help tool's one argument from the shapes the model writes for it (cloud bench, 29 Nov):
 * the setting under "setting" (the earlier shape) or as the key ({"read_back": "What does this
 * do?"}), its name for its id ("online lookup"), and its own word for a feature ({"about":
 * "camera"}: not settings and not a setting, so features).
 */
function helpArgs(args: Record<string, unknown>, spec: ToolSpec): Record<string, unknown> {
  const values = spec.args.about?.values ?? [];
  const listed = (x: unknown) => {
    const t =
      typeof x === 'string'
        ? x
            .trim()
            .toLowerCase()
            .replace(/[\s-]+/g, '_')
        : '';
    return values.includes(t) ? t : '';
  };
  const part = listed(args.about);
  const keys = Object.keys(args)
    .map(listed)
    .filter((k) => k && !HELP_PARTS.includes(k));
  const id = listed(args.setting) || (keys.length === 1 ? keys[0] : '');
  if (id && (!part || part === 'settings')) return { about: id };
  if (part) return { about: part };
  // The part as the key ({"permissions": "permissions"}, cloud bench, 5 Dec).
  const named = Object.keys(args)
    .map(listed)
    .filter((k) => HELP_PARTS.includes(k));
  if (named.length === 1) return { about: named[0] };
  return typeof args.about === 'string' && args.about.trim() ? { about: 'features' } : {};
}

/** validateCall's refusal of a message, email or call to the user themselves. */
export const TO_USER = 'to is the user';

export type ToolCall = { tool: string; args: Record<string, unknown> };

/** The argument pass's clock line: none for a tool whose arguments are all as said ([ToolSpec.clockFree]). */
const nowLine = (tool: ToolSpec, now: Date) =>
  tool.clockFree ? '' : `Now: ${now.toDateString()} ${localIso(now).slice(11)}.\n`;

/**
 * Arguments for the one tool the model already chose (decide-logic.ts): only the tool's own
 * line, so its argument values can't be mistaken for tool names. It may still decline.
 */
export function fillPrompt(
  question: string,
  now: Date,
  fullTool: ToolSpec,
  previous?: { q: string; a: string },
  recent = '',
): string {
  const tool = narrowedSpec(fullTool, question);
  return `${nowLine(fullTool, now)}${previous ? `${earlierLine(previous)}\n` : ''}${recent}Request: ${JSON.stringify(budgetText(question, FILL_BUDGET_CHARS))}${isLongInput(question) ? `\n${LONG_FILL_NOTE}` : ''}
Tool: ${catalogText([tool])}

Reply with one JSON object of this tool's arguments, keyed by the argument names before the colons (for example ${argExample(tool)}), only those said or implied by the request, never a stand-in such as "it" or "there" for what the request does not say.${previous ? ' When the request says "that" or "it", take what it means from the exchange said just before (its subject, or its wording as the message text) and write that out.' : ''} If this tool does not fit the request, reply {"none":true}. If I only ask whether you can do this, reply {"help":true}.`;
}

/**
 * The argument pass as the app asks it: [fillPrompt]'s words, with the tool's line as the system
 * prompt and the request's part (the time, the exchange before, the request) and how to reply as
 * the message. The tool's line is the same for every request to that tool, so the phone keeps it
 * read in (saved to disk, LlmEngine `diskSystem`) and reads only the message (~100 tokens): on a
 * Pixel 5 the alarm's fill read 316-478 tokens in 3.7-5.1 s before it wrote a word (15 Dec). A
 * tool whose value list is cut to the request ([narrowedSpec]: help, app_setting) differs per
 * request: it is asked as one message, as before.
 */
export function fillAsk(
  question: string,
  now: Date,
  fullTool: ToolSpec,
  previous?: { q: string; a: string },
  recent = '',
  /** The whole request [question] is one part of, as the person wrote it. */
  whole = '',
): { system: string; prompt: string; kept: boolean } {
  if (fullTool.requestFirst || narrowedSpec(fullTool, question) !== fullTool)
    return {
      system: ROUTER_SYSTEM,
      prompt: fillPrompt(question, now, fullTool, previous, recent),
      kept: false,
    };
  return {
    system: fillSystem(fullTool),
    prompt: `${nowLine(fullTool, now)}${previous ? `${earlierLine(previous)}\n` : ''}${recent}${wholeLine(fullTool, question, whole)}Request: ${JSON.stringify(budgetText(question, FILL_BUDGET_CHARS))}${isLongInput(question) ? `\n${LONG_FILL_NOTE}` : ''}

${fillRule(fullTool, !!previous)}`,
    kept: true,
  };
}

/**
 * For a tool with marks about what the person said (ArgSpec.soft), one part of a longer request
 * is read with the whole of it: an address or "no signal" said beside another part counts for
 * this one (blind round 14 Dec, f-032). Other tools are filled from their part, as before.
 */
function wholeLine(tool: ToolSpec, part: string, whole: string): string {
  return whole.trim() && whole !== part && Object.values(tool.args).some((a) => a.soft)
    ? `Said in full: ${JSON.stringify(budgetText(whole, FILL_BUDGET_CHARS))}\nOf that, only this part now:\n`
    : '';
}

/**
 * How to reply, after the request as in [fillPrompt]: read before the request (all in the system
 * prompt), the look tool's arguments came out wrong in 21 more fill-bench cases (491 against 504
 * of 580, 15 Dec). About 60 tokens, read with each request.
 */
function fillRule(tool: ToolSpec, previous: boolean): string {
  return `Reply with one JSON object of this tool's arguments, keyed by the argument names before the colons (for example ${argExample(tool)}), only those said or implied by the request, never a stand-in such as "it" or "there" for what the request does not say.${previous ? ' When the request says "that" or "it", take what it means from the exchange said just before (its subject, or its wording as the message text) and write that out.' : ''} If this tool does not fit the request, reply {"none":true}. If I only ask whether you can do this, reply {"help":true}.`;
}

/** The fixed part of [tool]'s argument pass ([fillAsk]): the same for every request to it. */
export function fillSystem(tool: ToolSpec): string {
  return `${ROUTER_SYSTEM}
Tool: ${catalogText([tool])}`;
}

/**
 * With a long request the reply must stay inside the few tokens a fill may write: a copy of the
 * request in a text value was cut mid-string and could not be read (blind round, 14 Dec).
 */
export const LONG_FILL_NOTE =
  'The request is long: write each text value as a short gist, 30 words at most, never a copy of the request.';

/** A list of allowed values longer than this is cut to the [KEEP_VALUES] nearest the request, in the first fill prompt. */
export const LONG_VALUES = 24;
export const KEEP_VALUES = 20;

/**
 * Writing that puts no spaces between words. A request in it is never cut by words: cut by pairs
 * of characters, the list lost the setting asked for (settings-fill bench, 22 Dec: a Japanese
 * "erase everything saved" got a list with no Delete everything), and the whole list is read right.
 */
const UNSPACED = /[\u0e00-\u0e7f\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;

/**
 * The words of a text in any script, accents and case apart, three letters or more, cut to their
 * first five letters (so "settings" meets "setting").
 */
const stems = (t: string) => [
  ...new Set((plainWords(t).match(/\p{L}{3,}/gu) ?? []).map((w) => [...w].slice(0, 5).join(''))),
];

/**
 * How near the nearest setting must be for the list to be cut: it shares with the request a word
 * that at most two settings have, or several words that few have (each word counts one over the
 * number of settings that have it). The settings are described in English and named in each of
 * the app's languages; a request in another language that does not use those names shares only
 * everyday words with them ("the", "der", "de"), which many settings have, and a list cut by such
 * words left the right setting out (settings-fill bench, 22 Dec: a Dutch "stille uren" met the
 * camera "stills"). Below this the whole list is shown and the model chooses from all of it.
 */
export const NARROW_SCORE = 0.5;

/**
 * The value a cut list ends with: the setting asked for is none of those shown. Never part of a
 * tool's schema, so choosing it is asking for the whole list (the retry).
 */
export const NOT_LISTED = 'not_in_this_list';

/** A setting's own text for [narrowedSpec]: its id, its name in every language, its description. */
const settingWords = (id: string) => {
  const d = settingById(id);
  return `${id.replace(/_/g, ' ')} ${d ? namesInEveryLanguage(d.name).join(' ') : ''} ${d?.desc ?? ''}`;
};

/**
 * The first fill prompt of a tool whose argument has a very long list of allowed values (help and
 * app_setting list about 180 setting ids: 3,500 characters, 14 s or more of prompt to read on a
 * Pixel 5, the biggest stage of a settings request) carries only the [KEEP_VALUES] values nearest
 * the request, chosen by code from each value's own text: its id, its name as Settings shows it
 * in each of the app's languages (the locale tables) and its description, as words of any script
 * (rarer words count more), plus every value that is not a setting id (the groups, "all", the
 * help parts). Nothing of the request is matched against a word list here: only against the
 * app's own text. Nothing is narrowed when no setting is near enough ([NARROW_SCORE]): the request
 * is then in words the settings are not described in, and the model chooses from the whole list. The schema that checks the reply still holds the whole list, and
 * the retry after a refused reply shows all of it, so a value left out of the first prompt is
 * still accepted and is reached by the retry.
 */
export function narrowedSpec(spec: ToolSpec, question: string): ToolSpec {
  const asked = stems(question);
  if (!asked.length || UNSPACED.test(question)) return spec;
  let changed = false;
  const args: Record<string, ArgSpec> = {};
  for (const [name, a] of Object.entries(spec.args)) {
    const values = a.values;
    if (!values || values.length <= LONG_VALUES) {
      args[name] = a;
      continue;
    }
    const ids = new Set(SETTING_IDS);
    const text = values.map((v) => stems(ids.has(v) ? settingWords(v) : v.replace(/_/g, ' ')));
    const df = new Map<string, number>();
    for (const t of text) for (const w of t) df.set(w, (df.get(w) ?? 0) + 1);
    const score = text.map((t) =>
      asked.reduce((n, w) => (t.includes(w) ? n + 1 / (df.get(w) ?? 1) : n), 0),
    );
    if (Math.max(...values.map((v, i) => (ids.has(v) ? score[i] : 0))) < NARROW_SCORE) {
      args[name] = a;
      continue;
    }
    const idIdx = values.map((_, i) => i).filter((i) => ids.has(values[i]));
    const top = new Set(idIdx.sort((x, y) => score[y] - score[x] || x - y).slice(0, KEEP_VALUES));
    // A setting the request names whole as Settings shows it, in any of the app's languages,
    // stays in the list whatever its score (settings-fill bench, 22 Dec: a Dutch "stille uren",
    // Quiet hours, was filled as the camera stills' keep period).
    const named = new Set(settingsNamedIn(question));
    // The cut is by words, and a request may describe a setting in none of its own words (or in
    // another language's): the list says it is not all there is. [NOT_LISTED] is no value of the
    // tool, so a reply that takes it is refused by the schema and the retry shows every setting.
    args[name] = {
      ...a,
      values: [...values.filter((v, i) => !ids.has(v) || top.has(i) || named.has(v)), NOT_LISTED],
    };
    changed = true;
  }
  return changed ? { ...spec, args } : spec;
}

/**
 * The chat's last exchange for a follow-up's arguments ("send that to Sarah as well" after
 * "Text Tom I am late"), clipped so the prompt stays short.
 */
export function earlierLine(previous: { q: string; a: string }): string {
  const clip = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
  return `Said just before: I asked ${JSON.stringify(clip(previous.q, 200))} and you replied ${JSON.stringify(clip(previous.a, 240))}.`;
}

/**
 * The second try after the schema refused a reply: the same request with the arguments one per
 * line, each marked required or optional, and the reason (not the refused reply: shown it, the
 * model wrote it again).
 *
 * The retry used to repeat [fillPrompt] with the reason added, and the model repeated its shape:
 * from the one-line signature `listening(on: boolean): start or stop…` it keyed the reply by the
 * tool's name ({"listening": false}) or by a choice ({"volume": "down"}, {"do not disturb":
 * true}), or left out a required argument the example did not show (translate's language), so
 * "stop listening" and "bring the volume down" were refused (emulator bench, 28 Nov). With this
 * retry 146 of 150 calls were right, against 141 (laptop, docs/BENCH.md). Used only for the
 * retry: as the first prompt it also changed good values (optional arguments dropped or made up).
 */
export function fillRetryPrompt(
  question: string,
  now: Date,
  tool: ToolSpec,
  error: string,
  previous?: { q: string; a: string },
  recent = '',
): string {
  const args = Object.entries(tool.args).map(
    ([n, a]) =>
      `- ${argLine(n, a).replace(/^(\w+)\?/, '$1')}, ${a.required ? 'required' : 'optional'}`,
  );
  return `${nowLine(tool, now)}${previous ? `${earlierLine(previous)}\n` : ''}${recent}Request: ${JSON.stringify(budgetText(question, FILL_BUDGET_CHARS))}${isLongInput(question) ? `\n${LONG_FILL_NOTE}` : ''}
Tool ${tool.name}, to ${tool.desc}.
Arguments:
${args.join('\n') || '(none)'}

A reply was refused (${error}). Reply with one JSON object of this tool's arguments, keyed by the argument names above (for example ${requiredExample(tool)}), only those said or implied by the request. If this tool does not fit the request, reply {"none":true}.`;
}

/** The contact a text names the detail of ("Priya's number" gives "Priya"), or null. */
export function sharedDetailName(text: string): string | null {
  const m = text
    .trim()
    .match(
      /^\W*(\p{L}[\p{L}'’. -]*?)['’]s\s+(?:phone\s+|mobile\s+|cell\s+)?(?:number|phone|mobile|cell|e-?mail)\W*$/iu,
    );
  return m ? m[1].trim() : null;
}

/**
 * "Text Sam Lee Priya's number" came back as one recipient, "Sam Lee Priya", and no text. When
 * `to` is not a contact itself but splits into two names that each are exactly one contact, the
 * first is the recipient and the second the contact whose number is shared (`with_contact`); a
 * text left out becomes "<second>'s number". [count] says how many contacts match a name.
 * Returns null when nothing is split.
 */
export async function splitSharedContact(
  args: Record<string, unknown>,
  count: (name: string) => Promise<number>,
): Promise<Record<string, unknown> | null> {
  const to = typeof args.to === 'string' ? args.to.trim() : '';
  if (args.with_contact || !to) return null;
  // The recipient is right and the text only names the number ("Priya's number", h2h D16, which
  // went out as those words): that contact's number is what goes.
  const said = typeof args.text === 'string' ? sharedDetailName(args.text) : null;
  if (said && (await count(to)) === 1 && (await count(said)) === 1)
    return { ...args, with_contact: said };
  const words = to.split(/\s+/);
  if (words.length < 2 || (await count(to)) > 0) return null;
  for (let k = 1; k < words.length; k++) {
    const first = words.slice(0, k).join(' ');
    const second = words.slice(k).join(' ');
    if ((await count(first)) === 1 && (await count(second)) === 1) {
      const text =
        typeof args.text === 'string' && args.text.trim() ? args.text : `${second}’s number`;
      return { ...args, to: first, with_contact: second, text };
    }
  }
  return null;
}

/**
 * The retry's arguments with what the refused first reply already had right: the retry asked
 * for the missing or wrong argument and often returned only that one, dropping the rest
 * (`earlier` came back without `thing`, vc23 bench). The retry wins where both have a value.
 */
export function withFirstArgs(
  spec: ToolSpec,
  first: Record<string, unknown> | undefined,
  retry: Record<string, unknown> | undefined,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  // A clock-free tool's time (the alarm's hour, minute, half or span) is one value: the retry's,
  // already put together as `time`, is taken apart and wins whole, never mixed with the first
  // reply's half ("7:00" again with the first reply's pm would ring at 19:00).
  if (spec.clockFree && retry) retry = alarmTimeParts(retry, spec.args.do?.values ?? []);
  const timeOfRetry = spec.clockFree && CLOCK_PARTS.some((k) => retry?.[k] !== undefined);
  for (const k of Object.keys(spec.args)) {
    const v = timeOfRetry && CLOCK_PARTS.includes(k) ? retry?.[k] : (retry?.[k] ?? first?.[k]);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const CLOCK_PARTS = ['hour', 'minute', 'ampm', 'in_minutes'];

/**
 * A one-key example of the reply's shape, from the tool's first argument. Without it the model
 * wrote edit_photo's choice as the key ({"crop":"square"}) instead of {"op":"crop"}, and every
 * call was refused (phone bench, 27 Nov).
 */
export function argExample(tool: ToolSpec): string {
  const [name, a] = Object.entries(tool.args)[0] ?? [];
  if (!name || !a) return '{}';
  if (a.soft) return requiredExample(tool);
  return JSON.stringify({ [name]: sampleValue(a, `${tool.name}.${name}`) }).replace(/":/g, '": ');
}

/**
 * Required booleans whose example shows false: a true one there was copied, so with `earlier`
 * missing every look at what is in front of the camera came back `earlier: true` (fill bench, 14 Dec).
 */
const SAMPLE_FALSE = new Set(['look.earlier']);

const sampleValue = (a: ArgSpec, key = '') =>
  a.values?.[0] ??
  (a.type === 'number' ? 1 : a.type === 'boolean' ? !SAMPLE_FALSE.has(key) : '...');

/** The retry's example: every required argument (or the first one), with sample values. */
export function requiredExample(tool: ToolSpec): string {
  const all = Object.entries(tool.args);
  const required = all.filter(([, a]) => a.required);
  const shown = required.length ? required : all.slice(0, 1);
  if (!shown.length) return '{}';
  return JSON.stringify(
    Object.fromEntries(shown.map(([n, a]) => [n, sampleValue(a, `${tool.name}.${n}`)])),
  )
    .replace(/":/g, '": ')
    .replace(/,"/g, ', "');
}

/**
 * An app_setting delete of everything that carries its own stretch of time (minutes, or from and
 * to) is the stretch-of-time delete: the narrower of the two the call says. What the request
 * itself asks is read by the model once more, in any language (setting-fill-logic.ts).
 */
export function settingSpanArgs(args: Record<string, unknown>): Record<string, unknown> {
  const whole =
    typeof args.setting === 'string' && settingById(args.setting)?.whole === true
      ? true
      : args.setting === 'all' && args.do === 'remove';
  if (whole && (args.minutes != null || args.from != null || args.to != null)) {
    const { do: _do, ...rest } = args;
    return { ...rest, setting: 'delete_range' };
  }
  return args;
}

/**
 * [args] with the label only when it is something the person named: the request itself, or its time,
 * is no name for the alarm ("Stell den Wecker auf halb zehn" was the label of that alarm: emulator,
 * 23 Dec).
 */
function namedLabel(args: Record<string, unknown>, question: string): Record<string, unknown> {
  const { label, ...rest } = args;
  if (typeof label !== 'string') return args;
  const clock = marksIn(label).some((m) => m.kind === 'clock');
  const whole = isWholeInstruction(question, label);
  return clock || whole ? rest : args;
}

/**
 * A checked call with what the model left out filled in by code, so a call is never refused (and
 * a whole second argument pass run) for an argument that code can settle: a look's `earlier`
 * (past or now) comes from its other arguments and the question's tense (recall-logic.ts). Used
 * by fillTool and by the fill bench.
 */
export function repairArgs(
  tool: string,
  question: string,
  args: Record<string, unknown>,
  now?: Date,
): Record<string, unknown> {
  if (tool === 'app_setting') return settingSpanArgs(args);
  // The hour as said and am or pm apart: the 24-hour time the card and the handler read.
  if (tool === 'alarm') return withAlarmHalf(namedLabel(args, question), now);
  if (tool === 'timer') return namedLabel(args, question);
  if (tool === 'calendar') return freeAsk(args);
  if (tool === 'draft') {
    let out = args;
    // A half of the day goes with a clock said, never alone ("tomorrow morning" names no time).
    if (out.ampm !== undefined && !out.time) {
      const { ampm: _half, ...rest } = out;
      out = rest;
    }
    // A send filled with a new person, subject, day, time, name or place is that change first
    // (read back for an OK), never a send to someone or at a time the card does not show: "send
    // it to … instead" comes back as a send with the new person (fill bench, 21 and 22 Dec).
    // `sent` keeps that it was said as a send: a draft that already says so is sent as it is
    // (tools.ts). Words filled with a send are no change: the model copies the request into them.
    if (out.do === 'send') {
      const { text: _text, ...rest } = out;
      const parts = ['to', 'subject', 'day', 'time', 'title', 'place'];
      out = parts.some((k) => typeof rest[k] === 'string' && rest[k])
        ? { ...rest, do: 'change', sent: true }
        : rest;
    }
    return out;
  }
  if (tool === 'look' && args.earlier === undefined)
    return { ...args, earlier: defaultEarlier(args, question) };
  // The repeat the request's own words state is the rule, whatever the model wrote (a daily
  // reminder came back weekly, a one-off came back repeating): the readers' rule wins when the
  // request has one; with none stated in words they read, the model's stands.
  if (tool === 'reminder') {
    args = withoutUnsaidRepeat(withoutAskWords(args, now), question, now ?? new Date());
    const said = parseRepeat(question)?.repeat;
    if (!said) return withSaidWhen(args, question, now);
    const [rule, day] = said.split(':');
    const out: Record<string, unknown> = { ...args, repeat: rule };
    // A weekly rule on a named day: the day goes with the time words, which are all the reminder
    // reader gets of it (reminderRequest). Left out ("every Thursday at 7" filled as when "7pm"),
    // the rule repeated on the first time's day, today (blind round 14 Dec, f-002: a weekly
    // reminder started on the wrong day).
    if (rule === 'weekly' && day !== undefined) out.when = withWeekday(str(out.when), +day);
    return withRepeatTime(withoutOwnRepeat(out), question, said, now ?? new Date());
  }
  // A list add: the title as the things it adds, a comma between every two, as the handler reads
  // them (reminders-logic.ts thingsToAdd), so the card shows each one before the tap.
  if (tool === 'todo_list' && args.do === 'add' && str(args.title).trim()) {
    const things = thingsToAdd(str(args.title), question, now ?? new Date());
    // More than one thing: a line each, so no word in a thing is read as a separator again.
    return things.length ? { ...args, title: things.join(things.length > 1 ? '\n' : ', ') } : args;
  }
  // A read over a span: the span the request's own words name, when the time reader reads one,
  // is the span, whatever the model wrote ("this week" came back as today alone, so the recap
  // read one day and asked for the week the person had named: blind round 14 Dec, f-016). Never
  // on a tool that acts, as spanOf.
  const spec = toolByName(tool);
  if (now && spec && spec.kind !== 'action' && spec.args.from?.type === 'datetime') {
    const said = parseTimeRangeRules(question, now);
    // Past spans only: a read has nothing from the future.
    if (said && said.to > said.from && said.from < now.getTime()) {
      const to = Math.min(said.to, now.getTime());
      if (args.from !== said.from || args.to !== to) return { ...args, from: said.from, to };
    }
  }
  return args;
}

/**
 * The calendar's free-time question as the handler reads it: `free` from the choice (`want`), and
 * the hours of the part of the day chosen (`part`) as `after` and `before` where no clock time
 * was said for that end. The choices themselves are left out. Pure, no words read.
 */
export function freeAsk(args: Record<string, unknown>): Record<string, unknown> {
  const { want, part, ...rest } = args;
  if (want !== 'free' && rest.free !== true) return rest;
  const hours = typeof part === 'string' ? DAY_PART_HOURS[part as DayPart] : undefined;
  const said = (v: unknown) => typeof v === 'string' && !!v.trim();
  return {
    ...rest,
    free: true,
    ...(hours?.after && !said(rest.after) ? { after: hours.after } : {}),
    ...(hours?.before && !said(rest.before) ? { before: hours.before } : {}),
  };
}

/**
 * A reminder's time as the request's own words give it, when the reminder reader reads them
 * (only the request's time words, splitWhen, never the whole sentence, so "a reply from a friend"
 * is no 1 pm):
 * - filled with no time words, those words become its when, so the card has its time and the
 *   reminder is not an undated to-do with the time left in its text (blind round 14 Dec, f-024:
 *   a reminder for a named month was proposed with no date);
 * - filled with words that read to another moment while the request names a clock time (only
 *   "tonight" for "at 7 tonight"), the request's words win, as its repeat does.
 * Time words the reader can't read in either are left to the argument check (unreadWhen).
 */
function withSaidWhen(
  args: Record<string, unknown>,
  question: string,
  now: Date | undefined,
): Record<string, unknown> {
  if (isLongInput(question)) return args;
  const at = now ?? new Date();
  // An end was written for the repeat ("until June"): its words are the end, never the start, so
  // the request's time words are read without them. Not found as written in the request, the
  // model's own split of start and end stands.
  const end = str(args.until).trim();
  if (end) {
    const i = question.toLowerCase().indexOf(end.toLowerCase());
    if (i < 0) return withoutOwnWhen(args, at);
    question = `${question.slice(0, i)} ${question.slice(i + end.length)}`;
  }
  // More than one day named: the words do not say which is the reminder's, so the model's when
  // stands (none: the person is asked, clarify-logic.ts askBeforeCall), with its own time words
  // taken out of the thing (blind round 14 Dec, f-024: a month told as background became the
  // reminder's, and the request's words stayed in the reminder's text).
  if (namesSeveralDays(question, at)) return withoutOwnWhen(args, at);
  // A day with its clock time in one run of words, beside another day told in the sentence ("on
  // Friday at 3pm to buy the tickets for 14 May"): that run is the reminder's time.
  const clocked = clockedDay(question, at);
  const whenText = clocked ?? splitWhen(question).whenText;
  const said = whenText ? parseWhen(whenText, at) : null;
  if (!said) return withoutOwnWhen(args, at);
  const written = str(args.when).trim();
  // The request states a date that its time words, taken out of it, do not hold: the model's when
  // stands, never the words without their date.
  const date = clocked ? null : statedDate(question, at)?.day;
  if (written && date && date.getTime() !== new Date(said.at).setHours(0, 0, 0, 0))
    return withoutOwnWhen(args, at);
  if (!written) return withoutOwnWhen({ ...args, when: whenText }, at);
  const own = parseWhen(written, at);
  return withoutOwnWhen(
    own && !said.allDay && own.at !== said.at ? { ...args, when: whenText } : args,
    at,
  );
}

/** A repeating reminder's thing without the repeat said in it again ("stretch every day", daily). */
function withoutOwnRepeat(args: Record<string, unknown>): Record<string, unknown> {
  const what = str(args.what);
  const own = parseRepeat(what);
  if (!own) return args;
  const out = what.replace(own.words, ' ').replace(/\s+/g, ' ').trim();
  return out.length < 3 ? args : { ...args, what: out };
}

/**
 * A repeating reminder's time words with the clock time and the day of the month the request
 * says, where the model's have none: filled as "daily" for "every day at 8am" the card said 9:00,
 * and with the day of the month lost the rule began tomorrow (Pixel 5, 22 Dec).
 */
function withRepeatTime(
  args: Record<string, unknown>,
  question: string,
  said: string,
  now: Date,
): Record<string, unknown> {
  const end = str(args.until).trim();
  const i = end ? question.toLowerCase().indexOf(end.toLowerCase()) : -1;
  if (end && i < 0) return args;
  const start = i < 0 ? question : `${question.slice(0, i)} ${question.slice(i + end.length)}`;
  const rule = parseRepeat(start);
  const rest = rule ? start.replace(rule.words, ' ') : start;
  let when = str(args.when);
  const own = parseWhen(when.replace(parseRepeat(when)?.words ?? '', ' '), now);
  const text = splitWhen(rest).whenText;
  const clock = text && !namesSeveralDays(rest, now) ? parseWhen(text, now) : null;
  if (clock && !clock.allDay && (!own || own.allDay) && !isLongInput(question))
    when = said.startsWith('weekly:') ? withWeekday(text, +said.slice(7)) : text;
  if (rule && said.startsWith('monthly:') && parseRepeat(when)?.repeat !== said)
    when = `${rule.words} ${when.replace(parseRepeat(when)?.words ?? '', ' ')}`.trim();
  return when === str(args.when) ? args : { ...args, when: when.replace(/\s+/g, ' ') };
}

/**
 * A reminder's thing written as the request itself ("remind me to renew the licence"): the thing
 * the reminder reader finds in it ("Renew the licence"), so the request's words do not stay in the
 * reminder's text (blind round 14 Dec, f-024, open after #598). Left as written when the reader
 * finds no request in it.
 */
function withoutAskWords(
  args: Record<string, unknown>,
  now: Date | undefined,
): Record<string, unknown> {
  const what = str(args.what).trim();
  const own = what ? parseReminderRequest(what, now ?? new Date()) : null;
  return own?.title && own.title.length >= 3 && own.title.length < what.length
    ? { ...args, what: own.title }
    : args;
}

/**
 * A reminder's thing with the time words of its own when taken out ("renew the permit in May"
 * with when "in May": "renew the permit"): they are the reminder's time, said again in its text.
 * Other time words in it stay, as part of what it is about. Not for a repeat written in it.
 */
function withoutOwnWhen(args: Record<string, unknown>, now: Date): Record<string, unknown> {
  const what = str(args.what);
  const when = parseWhen(str(args.when), now);
  if (!what || !when || parseRepeat(what)) return args;
  let out = what;
  for (const [a, b] of timeRuns(what).reverse()) {
    const own = parseWhen(what.slice(a, b), now);
    if (own && own.at === when.at) out = `${out.slice(0, a)} ${out.slice(b)}`;
  }
  out = out
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[,.;:]+$/, '');
  return out === what || out.length < 3 ? args : { ...args, what: out };
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

/**
 * Time words [when] with the weekday [day] (0 = Sunday) as their day: kept when they name it
 * already, the day put in front of the time otherwise, and a day they name that is another one
 * ("tomorrow at 7" for every Thursday) given way to it. The time of day stays as written.
 */
export function withWeekday(when: string, day: number): string {
  const name = WEEKDAY_NAMES[day];
  const named = /\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/i.exec(when);
  if (named?.[1].toLowerCase() === name.toLowerCase()) return when;
  const rest = when
    .replace(
      /\b(?:on |next |this |every )?(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)s?\b/gi,
      ' ',
    )
    .replace(/\b(?:today|tomorrow|tonight)\b/gi, (w) => (/tonight/i.test(w) ? 'evening' : ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return rest ? `${name} ${rest}` : name;
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/**
 * Time words the reader cannot read (left in the person's language), or a translation's text that
 * is the whole instruction: the error that has the argument step asked again once, null when
 * there is none. Not for a long input:
 * its prompt is budgeted to the context and has no room for a retry's reason.
 */
export function unreadWhen(tool: string, args: Record<string, unknown>, question: string) {
  if (isLongInput(question)) return null;
  if ((tool === 'reminder' || tool === 'todo_list') && timeUnread(args.when)) return WHEN_ERROR;
  // An end the time reader cannot read: asked once more, as for a start, so a repeat is never set
  // with an end shown on the card that nothing would keep to.
  if ((tool === 'reminder' || tool === 'routine') && untilUnread(args.until)) return UNTIL_ERROR;
  // The whole instruction as the phrase to translate (translate.ts isWholeInstruction): asked
  // once more for only the phrase; still whole after that, the call goes on as given.
  if (tool === 'translate' && isWholeInstruction(question, args.text)) return WHOLE_TEXT_ERROR;
  return null;
}

/**
 * The arguments of a reply still being written ({"tool":"alarm","args":{"time":"07:00","da…): every
 * string, number or boolean value that is already whole, by name. A value cut off mid-way is left
 * out until its closing quote arrives, so a card never shows half a word as if it were final.
 */
export function partialArgs(text: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const re =
    /"([A-Za-z_]+)"\s*:\s*(?:"((?:[^"\\]|\\.)*)"|(-?\d+(?:\.\d+)?)(?=\s*[,}])|(true|false)(?=\s*[,}]))/g;
  for (const m of text.matchAll(re)) {
    if (m[1] === 'tool' || m[1] === 'args') continue;
    out[m[1]] =
      m[2] !== undefined
        ? m[2].replace(/\\(.)/g, '$1')
        : m[3] !== undefined
          ? Number(m[3])
          : m[4] === 'true';
  }
  return out;
}

/** The reply to [fillPrompt] → a call to [tool], {tool:'none'}, or null (not JSON). */
export function parseFillReply(reply: string, tool: string): ToolCall | null {
  const cleaned = reply.replace(/```(?:json)?/g, '');
  // A reply cut off by the token limit (a long text value) is closed by code: what was written
  // stays, the call is not lost.
  const json = /\{[\s\S]*\}/.exec(cleaned)?.[0] ?? closeTruncated(cleaned);
  if (!json) return null;
  let o: unknown;
  try {
    o = JSON.parse(json);
  } catch {
    try {
      o = JSON.parse(escapeInnerQuotes(json));
    } catch {
      try {
        o = JSON.parse(closeTruncated(cleaned) ?? '');
      } catch {
        return null;
      }
    }
  }
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  if (r.none === true || r.tool === 'none') return { tool: 'none', args: {} };
  // Only asking whether Sidekick can do it: the help tool answers (assistant.ts).
  if (r.help === true && tool !== 'help') return { tool: 'help', args: {} };
  // The help tool's own call with nothing else in it ({"help":true}): no arguments.
  if (r.help === true && Object.keys(r).length === 1) return { tool, args: {} };
  // Also accepted: the router's own shape {"tool":…, "args":{…}}.
  // And the arguments under the tool's own name, {"listening":{"on":false}} (seen on the phone),
  // or the value of the tool's one required argument there, {"help": "settings"} (cloud bench).
  const keys = Object.keys(r);
  const only = keys.length === 1 ? r[tool] : undefined;
  const required = Object.entries(TOOLS.find((t) => t.name === tool)?.args ?? {}).filter(
    ([, a]) => a.required,
  );
  if (typeof only === 'string' && required.length === 1 && !(tool in Object.fromEntries(required)))
    return { tool, args: { [required[0][0]]: only } };
  const named = only && typeof only === 'object' ? only : undefined;
  const inner = r.args ?? r.arguments ?? named;
  const given = inner && typeof inner === 'object' ? (inner as Record<string, unknown>) : r;
  // An optional argument's name copied with its mark from the tool's line ({"setting?": "…"}).
  const args = Object.fromEntries(
    Object.entries(given).map(([k, v]) => [k.endsWith('?') ? k.slice(0, -1) : k, v]),
  );
  // A look named with no op ({"style": "watercolour"}, seen on the phone) is a style edit.
  if (tool === 'edit_photo' && !args.op && typeof args.style === 'string') args.op = 'style';
  return { tool, args };
}

/**
 * A JSON object cut off mid-way, closed: an open string is ended, a key left without a value is
 * dropped and every open brace or bracket is closed. Null when there is no object start.
 */
export function closeTruncated(text: string): string | null {
  const start = text.indexOf('{');
  if (start < 0) return null;
  const stack: string[] = [];
  let inStr = false;
  let esc = false;
  let out = '';
  for (const ch of text.slice(start)) {
    out += ch;
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
    } else if (ch === '"') inStr = true;
    else if (ch === '{') stack.push('}');
    else if (ch === '[') stack.push(']');
    else if (ch === '}' || ch === ']') stack.pop();
  }
  if (!stack.length) return out;
  if (inStr) out += esc ? '\\"' : '"';
  // A key with no value yet ("a": "x", "b") or a value's colon with nothing after it.
  out = out
    .replace(/,\s*"[^"\\]*"\s*$/, '')
    .replace(/\{\s*"[^"\\]*"\s*$/, '{')
    .replace(/,?\s*"[^"\\]*"\s*:\s*$/, '')
    .replace(/,\s*$/, '');
  const closed = out + stack.reverse().join('');
  // Nothing but the opening brace was written: no call to read.
  return /^\{\s*\}$/.test(closed) ? null : closed;
}

/**
 * Escapes quotes left bare inside a JSON string value: the model writes formulas as
 * {"formula": "=COUNTIFS(C:C, ">10")"}, which isn't JSON, so the question failed (laptop, 28
 * Nov). A value runs to the quote that is followed by the next key or the closing brace.
 */
export function escapeInnerQuotes(json: string): string {
  return json.replace(
    /(:\s*")([\s\S]*?)("(?=\s*,\s*"[^"\n]+"\s*:|\s*\}))/g,
    (_m, open: string, body: string, close: string) => open + body.replace(/\\?"/g, '\\"') + close,
  );
}

/** The model's reply → a tool call, {tool:'none'}, or null (not JSON). */
export function parseToolReply(reply: string): ToolCall | null {
  const json = /\{[\s\S]*\}/.exec(reply.replace(/```(?:json)?/g, ''))?.[0];
  if (!json) return null;
  let o: unknown;
  try {
    o = JSON.parse(json);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  const tool =
    typeof r.tool === 'string' ? r.tool.trim() : typeof r.name === 'string' ? r.name : '';
  if (!tool) return null;
  const args = r.args ?? r.arguments ?? r.parameters ?? {};
  return { tool, args: args && typeof args === 'object' ? (args as Record<string, unknown>) : {} };
}

/** "2026-11-25T14:30" (or with seconds / a date only) as local time, or null. */
export function parseLocalIso(v: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2})?)?/.exec(v.trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0);
  return Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1 ? null : d.getTime();
}

/**
 * A time span that holds something: as given when its end is after its start; turned round when
 * the end comes first; and, when start and end are the same moment (a day given as its date for
 * both, "recap the 3rd"), the day that moment is in. Blind round 14 Dec (f-016, open after #543): a
 * recap came with start equal to end, so no span was read and the reply asked for the span the
 * person had already given.
 */
export function spanOf(from: number, to: number): { from: number; to: number } {
  if (to > from) return { from, to };
  if (to < from) return { from: to, to: from };
  const start = new Date(from);
  start.setHours(0, 0, 0, 0);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { from: start.getTime(), to: end.getTime() };
}

export type Validated = { ok: true; args: Record<string, unknown> } | { ok: false; error: string };

/**
 * Checks a call against its schema: known tool, required arguments present, types and values
 * right. Unknown arguments are dropped; empty strings count as missing.
 */
/**
 * A choice written as the reply's key instead of the argument's value: {"bluetooth": "off"},
 * {"hotspot": {"on": true}}, {"text_size": {"level": "up"}} for {"setting": "bluetooth", "on":
 * false} (seen on every retry, expectations bench e2e). When the tool's required choice is
 * missing and exactly one key is one of its values, that key is the choice, an object under it
 * gives the other arguments, and a flag or on/off under it is the tool's `on`. The model's own
 * JSON read in the shape it meant, nothing from the request.
 */
export function choiceKeyed(
  spec: ToolSpec,
  args: Record<string, unknown>,
): Record<string, unknown> {
  // Only for a tool with an on/off argument, where the flag's value means something; the other
  // tools' flags are read in validateCall, and a choice with details is not guessed (edit_photo).
  if (spec.args.on?.type !== 'boolean') return args;
  for (const [name, a] of Object.entries(spec.args)) {
    if (
      !a.required ||
      !a.values ||
      (args[name] !== undefined && args[name] !== null && args[name] !== '')
    )
      continue;
    const keys = Object.keys(args).filter((k) => a.values!.includes(k.toLowerCase()));
    if (keys.length !== 1) continue;
    const x = args[keys[0]];
    const out: Record<string, unknown> = { ...args };
    delete out[keys[0]];
    out[name] = keys[0].toLowerCase();
    if (x && typeof x === 'object') {
      for (const [k, v] of Object.entries(x as Record<string, unknown>))
        if (k in spec.args && out[k] === undefined) out[k] = v;
    } else if (spec.args.on?.type === 'boolean' && out.on === undefined) {
      if (x === true || /^(on|true|yes)$/i.test(String(x))) out.on = true;
      else if (x === false || /^(off|false|no)$/i.test(String(x))) out.on = false;
    }
    return out;
  }
  return args;
}

/** A timer call that starts one: neither cancelled nor asked about. */
const needsLength = (a: Record<string, unknown>) => a.do !== 'cancel' && a.do !== 'left';

export function validateCall(call: ToolCall, tools: ToolSpec[] = TOOLS): Validated {
  const spec = tools.find((t) => t.name === call.tool);
  if (!spec) return { ok: false, error: `unknown tool ${call.tool}` };
  // The tool's own name written as an argument's value (open_app got "open_app" as the app, h2h D20):
  // missing, so it is asked again.
  // Not a choice argument that has that word among its values: the remember tool's {"do":
  // "remember"} was dropped as missing, so nothing was saved (emulator h2h recall R00a-d, R05).
  const tool = call.tool;
  call = {
    tool,
    args: Object.fromEntries(
      Object.entries(call.args).filter(
        ([k, v]) =>
          !(
            typeof v === 'string' &&
            v.trim().toLowerCase() === tool &&
            !spec.args[k]?.values?.includes(v.trim().toLowerCase())
          ),
      ),
    ),
  };
  // A reminder whose subject is only "it" or "do that": asked again with the exchange before it,
  // and asked back to the user when there is none (clarify-logic.ts).
  if (
    call.tool === 'reminder' &&
    typeof call.args.what === 'string' &&
    call.args.what.trim() &&
    isStandInSubject(call.args.what)
  )
    return { ok: false, error: STAND_IN_ERROR };
  if (call.tool === 'help') call = { tool: 'help', args: helpArgs(call.args, spec) };
  if (call.tool === 'phone_info')
    call = { tool: 'phone_info', args: phoneInfoArgs(call.args, spec) };
  // save_as: the model wrote the content itself where the source is asked for ("train 23.50, hotel
  // 89…", emulator h2h F09, which then went unanswered as a file): that is new content.
  if (call.tool === 'save_as') {
    const c = call.args.content;
    // Only text that reads as content (several words or figures), not a wrong one-word source.
    if (typeof c === 'string' && /[\s,;:\d]/.test(c.trim()) && c.trim().length > 8)
      call = { tool: 'save_as', args: { ...call.args, content: 'new' } };
  }
  // app_setting: the setting written where the operation goes ({"do": "delete_last_hour"}, with
  // no setting: the first reply of most delete requests in any language, and again after the
  // retry, so the request was answered as chat; settings-fill bench, 22 Dec). A `do` that is no
  // operation but one of the settings is the setting.
  if (call.tool === 'app_setting' && call.args.setting === undefined) {
    const said = typeof call.args.do === 'string' ? call.args.do.trim().toLowerCase() : '';
    if (
      said &&
      !spec.args.do?.values?.includes(said) &&
      spec.args.setting?.values?.includes(said)
    ) {
      const { do: _do, ...rest } = call.args;
      call = { tool, args: { ...rest, setting: said } };
    }
  }
  // app_setting: a last-hour delete that names its own span (minutes other than 60, or from and
  // to) is the stretch-of-time delete, so the span asked for goes, not the hour (fill bench, 14 Dec:
  // "the last ten minutes" came back as delete_last_hour).
  if (call.tool === 'app_setting' && call.args.setting === 'delete_last_hour') {
    const m = call.args.minutes;
    if ((typeof m === 'number' && m !== 60) || call.args.from != null || call.args.to != null)
      call = { tool, args: { ...call.args, setting: 'delete_range' } };
  }
  // media: skip or previous with a number of seconds moves in this track (fill bench, 14 Dec).
  if (call.tool === 'media' && typeof call.args.seconds === 'number') {
    const c = call.args.command;
    if (c === 'skip') call = { tool, args: { ...call.args, command: 'forward' } };
    else if (c === 'previous') call = { tool, args: { ...call.args, command: 'back' } };
  }
  // alarm: a time written whole although the hour and minute are asked apart (clock-half-logic.ts).
  // Its days as a list (["Tuesday", "Friday"]): as words, not dropped, or it would ring once.
  if (call.tool === 'alarm' && Array.isArray(call.args.days))
    call = { tool, args: { ...call.args, days: call.args.days.map(String).join(', ') } };
  if (call.tool === 'alarm')
    call = { tool, args: alarmTimeParts(call.args, spec.args.do?.values ?? []) };
  // calendar: the choice between events and free time is asked for as required, so the model
  // writes it for a free-time question; left out, it is the events (the tool's first use), not a
  // reason to ask again.
  if (call.tool === 'calendar' && (call.args.want == null || call.args.want === ''))
    call = { tool, args: { ...call.args, want: call.args.free === true ? 'free' : 'events' } };
  // draft: a new time written whole in digits is its parts; one written in words, or a day that is
  // none of the day's values, is asked for again as its form (no time words are read by code).
  if (call.tool === 'draft') {
    // The choice written as the key with its parts under it ({"change": {"time": "4:30"}}): the
    // model's own JSON read in the shape it meant (as choiceKeyed reads a setting's).
    const ops = spec.args.do?.values ?? [];
    const keys = Object.keys(call.args).filter((k) => ops.includes(k.toLowerCase()));
    const under = keys.length === 1 ? call.args[keys[0]] : null;
    if (call.args.do == null && under && typeof under === 'object' && !Array.isArray(under)) {
      const { [keys[0]]: _key, ...rest } = call.args;
      call = { tool, args: { ...rest, ...(under as object), do: keys[0].toLowerCase() } };
    }
    // A new part with no choice beside it ({"time": "4:30"}, also on the retry) is a change.
    const parts = ['to', 'subject', 'text', 'day', 'time', 'title', 'place'];
    const filled = (v: unknown) => (typeof v === 'string' ? !!v.trim() : typeof v === 'number');
    if (call.args.do == null && parts.some((k) => filled(call.args[k])))
      call = { tool, args: { ...call.args, do: 'change' } };
    const t = call.args.time;
    if (typeof t === 'number') call = { tool, args: { ...call.args, time: String(t) } };
    else if (typeof t === 'string' && t.trim() && !draftClock(t))
      return { ok: false, error: 'time is not a clock in digits: write it as H:MM' };
    const d = call.args.day;
    if (typeof d === 'string' && d.trim() && draftDay(d, new Date()) === null)
      return { ok: false, error: `day is not ${DRAFT_DAY_FORM}` };
  }
  call = { tool, args: choiceKeyed(spec, call.args) };
  const out: Record<string, unknown> = {};
  for (const [name, a] of Object.entries(spec.args)) {
    let v = call.args[name];
    if (typeof v === 'string') v = v.trim();
    // A choice written as a flag ({"grayscale": true} for {"op": "grayscale"}; seen on the phone
    // even after a retry): taken when exactly one such key is there and it carries nothing else.
    // Not for tools with an on/off argument, where the flag's value means something
    // ({"torch": true} is the torch on: asked again instead).
    if (
      (v === undefined || v === null) &&
      a.required &&
      a.values &&
      !Object.values(spec.args).some((x) => x.type === 'boolean')
    ) {
      const flag = (x: unknown) =>
        x === true || x === 1 || (!!x && typeof x === 'object' && !Object.keys(x).length);
      const keys = Object.keys(call.args).filter(
        (k) => a.values!.includes(k.toLowerCase()) && flag(call.args[k]),
      );
      if (keys.length === 1) v = keys[0].toLowerCase();
    }
    if (v === '' || v === null || v === undefined) {
      if (a.required && !a.soft) return { ok: false, error: `${name} missing` };
      continue;
    }
    switch (a.type) {
      case 'string':
        if (typeof v === 'number' || typeof v === 'boolean') v = String(v);
        if (typeof v !== 'string') {
          if (a.required) return { ok: false, error: `${name} not text` };
          continue;
        }
        if (a.values) {
          // Matched case aside, kept as listed: a sheet's column names keep their case.
          const lower = v.toLowerCase();
          const hit = a.values.find((x) => x.toLowerCase() === lower);
          if (hit === undefined) {
            if (a.required && !a.soft)
              return { ok: false, error: `${name} not one of ${a.values.join('|')}` };
            continue;
          }
          v = hit;
        }
        if ((v as string).length > 500) v = (v as string).slice(0, 500);
        break;
      case 'number': {
        const n = typeof v === 'string' ? Number(v.replace(/%$/, '')) : v;
        if (typeof n !== 'number' || !Number.isFinite(n)) {
          if (a.required) return { ok: false, error: `${name} not a number` };
          continue;
        }
        if ((a.min !== undefined && n < a.min) || (a.max !== undefined && n > a.max)) {
          if (a.required) return { ok: false, error: `${name} out of range` };
          continue;
        }
        v = n;
        break;
      }
      case 'boolean':
        if (typeof v === 'string') {
          if (/^(true|yes|on|1)$/i.test(v)) v = true;
          else if (/^(false|no|off|0)$/i.test(v)) v = false;
        }
        if (typeof v !== 'boolean') {
          if (a.required) return { ok: false, error: `${name} not true/false` };
          continue;
        }
        break;
      case 'datetime': {
        if (typeof v !== 'string') {
          if (a.required) return { ok: false, error: `${name} not a time` };
          continue;
        }
        const t = parseLocalIso(v);
        if (t === null) {
          if (a.required) return { ok: false, error: `${name} not a time` };
          continue;
        }
        v = t;
        break;
      }
    }
    out[name] = v;
  }
  // A span that reads nothing (start at or after its end) on a tool that only reads: the period it
  // names (spanOf). Never on a tool that acts (a delete of a stretch stays as the model gave it).
  if (spec.kind !== 'action' && typeof out.from === 'number' && typeof out.to === 'number') {
    const span = spanOf(out.from, out.to);
    out.from = span.from;
    out.to = span.to;
  }
  // help: a setting's id as what the question is about is a settings question about that setting.
  if (call.tool === 'help' && typeof out.about === 'string' && !HELP_PARTS.includes(out.about))
    return { ok: true, args: { about: 'settings', setting: out.about } };
  // A timer of no time or less ("minus 5 minutes"): kept, so the timer says plainly it can't.
  if (call.tool === 'timer' && needsLength(out) && out.minutes === undefined) {
    const raw = call.args.minutes;
    const n = typeof raw === 'string' ? Number(raw.trim()) : raw;
    if (typeof n === 'number' && Number.isFinite(n) && n <= 0) out.minutes = n;
  }
  // The ringer needs its mode and the brightness its level: asked again with the reason, so the
  // model fills it ("Put my phone on silent" came as setting=ringer alone and turned the ringer
  // on; Pixel 5, 7 Dec 2026). Not guessed from the words (docs/requirements.yml app-no-phrase-rules).
  if (
    call.tool === 'phone_setting' &&
    out.setting === 'ringer' &&
    out.on === undefined &&
    !['ring', 'vibrate', 'silent', 'mute', 'unmute'].includes(String(out.change ?? ''))
  )
    return { ok: false, error: 'change missing: ring, vibrate or silent for the ringer' };
  if (
    call.tool === 'phone_setting' &&
    out.setting === 'brightness' &&
    out.level === undefined &&
    !['up', 'down', 'auto', 'max'].includes(String(out.change ?? ''))
  )
    return {
      ok: false,
      error: 'level missing: a percent, or change up, down or auto, for brightness',
    };
  // The volume with neither a level nor a change went up a step ("Set the volume to 50 percent"
  // came as setting alone on the kept argument prompt; multi bench, 15 Dec): asked again with the
  // reason, as the brightness is.
  if (
    call.tool === 'phone_setting' &&
    out.setting === 'volume' &&
    out.level === undefined &&
    out.change === undefined
  )
    return {
      ok: false,
      error: 'level missing: a percent, or change up, down, mute, unmute or max, for volume',
    };
  // The camera with neither on nor take set was read as "off" ("take a photo" came as a bare
  // camera call and said "The camera is already off"; Pixel 5, 8 Dec): asked again with the reason.
  if (call.tool === 'camera' && out.on === undefined && out.take === undefined)
    return { ok: false, error: 'on or take missing: on true or false, or take photo or video' };
  // A camera setting with nothing set changes nothing: asked again, the model names what to
  // change, or says none ("Brightness to 30 percent" came here with no arguments; it is the
  // phone's brightness, phone_setting).
  if (call.tool === 'camera_setting' && !Object.keys(out).length)
    return {
      ok: false,
      error:
        'nothing to change: name the camera setting, or none (the screen brightness is phone_setting)',
    };
  // A timer needs its length, unless it is being cancelled or asked about.
  if (call.tool === 'timer' && needsLength(out) && out.minutes === undefined)
    return { ok: false, error: 'minutes missing' };
  // A message to the user themselves is a mix-up ("tell me a fact"): answer instead.
  if (
    (call.tool === 'message' || call.tool === 'email' || call.tool === 'call') &&
    typeof out.to === 'string' &&
    /^(me|myself|us|i|user|the user)$/i.test(out.to)
  )
    return { ok: false, error: TO_USER };
  return { ok: true, args: out };
}

// --- Time ranges the rules can't read ---

/** A question about the past (only then is a span worth a model pass). */
const PAST =
  /\b(did|was|were|had|said|told|saw|seen|heard|went|met|talked|spoke|ago|last|since|earlier|previous|before|over|during|recap|summari[sz]e|happened)\b/;
/** Time words; the rules already read the common ones, so these are the unusual phrasings. */
const TIME_HINT =
  /\b(christmas|easter|new year|halloween|bank holiday|holidays?|half term|birthday|anniversary|fortnight|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|june|july|august|september|october|november|december|\d{1,2}(st|nd|rd|th)|o'?clock|noon|midnight|morning|afternoon|evening|night|week|month|year|the other day|when i was|first thing|day before)\b/;

/** Requests that are instructions about the future, not questions about a past span. */
const FUTURE_ACTION =
  /^(remind|text|message|email|e-mail|call|ring|set|add|book|schedule|put|every|whenever|at |on |tomorrow|next|in \d|wake|start|turn|play|navigate|take me|order|tell .+ (that|i))/;

/**
 * Has time words the rules couldn't turn into a range ([ruleRange] null), in a question about
 * the past: worth asking the model for from/to.
 */
export function wantsModelRange(q: string, ruleRange: unknown): boolean {
  if (ruleRange) return false;
  const s = norm(q).trim();
  if (FUTURE_ACTION.test(s)) return false;
  return PAST.test(` ${s} `) && TIME_HINT.test(` ${s} `);
}

/** The tools that read what was kept over a span of time (the span is theirs to use). */
export const SPAN_TOOLS: ReadonlySet<string> = new Set(['recap', 'memory_search', 'location']);

/**
 * The span of a request already sorted to memory (a recap, a memory search, where I was, an
 * answer from memory) that names one past day in any language, in words the platform's locale
 * data knows (moment-words.ts: "letzten Samstag", "samedi dernier", "先週の土曜日"): that day,
 * counted back by code. The rules read no span in such a request, the English words that send a
 * span to the model found nothing, and "Was habe ich letzten Samstag gemacht" searched
 * everything (docs/ENGLISH-ONLY-AUDIT.md M9). The model is not asked: asked for last Saturday's
 * span on a Tuesday it wrote Monday's date five times of eight and none three times, and with
 * the date beside the question none eight times (neutral bench, 22 Dec).
 * A stretch with no day's name is read the same way, from the platform's own words for it
 * ("gestern", "la semaine dernière", "先月": yesterday, the day before, last week, month and year
 * and the ones under way), kept only where they are words of the request's own language.
 * Only for one day or one such stretch named and no number beside it: two days, a clock time, or
 * a number ("two Saturdays ago" in digits, a date range) are left as they were. A weekday is the last one gone
 * by, so a count in words ("vor zwei Wochen am Samstag") is read as the last one too: the
 * label says the day, and the answer names it.
 * Read only after the sorter, so a reminder or an event that names a day is untouched.
 */
export function pastDayRange(
  q: string,
  ruleRange: unknown,
  memory: boolean,
  now: Date,
): { from: number; to: number; label: string } | null {
  if (!memory || ruleRange || wantsModelRange(q, ruleRange)) return null;
  const marks = marksIn(q);
  const days = pastDaysNamed(q, now);
  if (marks.some((m) => m.kind === 'clock')) return null;
  const named = marks.filter(
    (m) => m.kind === 'weekday' || m.kind === 'date' || m.kind === 'relative',
  );
  const spans = pastSpansOf(q);
  const t = plainText(q);
  // A number outside the words read: another reading, not made here.
  const numberBeside = (read: { a: number; b: number }[]) =>
    /\p{Nd}/u.test(
      [...read]
        .sort((x, y) => y.a - x.a)
        .reduce((rest, r) => rest.slice(0, r.a) + ' ' + rest.slice(r.b), t),
    );
  const dayLabel = (at: number) => new Date(at).toDateString().slice(0, 10);
  // No day named: one stretch gone by (yesterday, last week, last month, last year), or the one
  // under way.
  if (!named.length && spans.length === 1 && !numberBeside(spans)) {
    const { from, to } = pastSpanRange(spans[0], now);
    const end = Math.min(to, now.getTime());
    if (from >= end) return null;
    return {
      from,
      to: end,
      label:
        spans[0].unit === 'day'
          ? dayLabel(from)
          : `${dayLabel(from)} to ${dayLabel(Math.max(from, end - 1))}`,
    };
  }
  if (days.length !== 1 || named.length !== 1) return null;
  if (numberBeside([named[0], ...spans])) return null;
  let from = days[0].day;
  // A weekday said with last week ("vorige week dinsdag") is that week's, not the last one gone
  // by (said on a Friday, last week's Tuesday is ten days back).
  const week = spans.length === 1 && spans[0].unit === 'week' && spans[0].back === 1;
  if (week && named[0].kind === 'weekday') {
    const monday = pastSpanRange(spans[0], now).from;
    const d = new Date(monday);
    from = new Date(d.getFullYear(), d.getMonth(), d.getDate() + ((named[0].weekday + 6) % 7)).getTime(); // prettier-ignore
  } else if (spans.length) return null;
  return {
    from,
    to: Math.min(from + 86_400_000, now.getTime()),
    label: dayLabel(from),
  };
}

/**
 * The stretches gone by that [q] names with no day's name (moment-words.ts pastSpansIn). Words
 * in a script written without spaces, and words or phrases of five letters and more, are taken
 * as found. A shorter word can be another language's everyday word ("hier" is yesterday in
 * French and here in German and Dutch): it counts only when the language detector is sure the
 * request is in a language that says it so; unsure, the request is searched as it was before.
 */
function pastSpansOf(q: string): PastSpan[] {
  const spans = pastSpansIn(q);
  if (!spans.length) return spans;
  const t = plainText(q);
  let said: ReturnType<typeof detectLanguage> | undefined;
  return spans.filter((s) => {
    if (s.b - s.a >= 5 || /[^\u0000-\u024f]/.test(t.slice(s.a, s.b))) return true;
    said ??= detectLanguage(q);
    return said.confident && s.locales.some((l) => l.split('-')[0] === said?.code);
  });
}

export function rangePrompt(question: string, now: Date): string {
  return `Now: ${now.toDateString()}, ${localIso(now)}.
Question: ${JSON.stringify(question)}

Which past time span does the question mean? Reply with one JSON object only:
{"from":"YYYY-MM-DDTHH:MM","to":"YYYY-MM-DDTHH:MM","label":"<the span in 2-5 words>"}
or {"none":true} if it names no time span.`;
}

/**
 * The model's span, checked: real times, from before to, not in the future (to is clipped to
 * now), and within the last 10 years. Null if not usable.
 */
export function parseRangeReply(
  reply: string,
  now: Date,
): { from: number; to: number; label: string } | null {
  const json = /\{[\s\S]*\}/.exec(reply)?.[0];
  if (!json) return null;
  let o: Record<string, unknown>;
  try {
    o = JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (o.none || typeof o.from !== 'string' || typeof o.to !== 'string') return null;
  const from = parseLocalIso(o.from);
  let to = parseLocalIso(o.to);
  if (from === null || to === null) return null;
  const t = now.getTime();
  if (to === from && !/T\d/.test(o.to)) to = from + 86_400_000; // a whole day given as dates
  to = Math.min(to, t);
  if (from >= to || from < t - 10 * 365 * 86_400_000) return null;
  const label =
    typeof o.label === 'string' && o.label.trim() && o.label.length <= 40
      ? o.label.trim()
      : 'that time';
  return { from, to, label };
}
