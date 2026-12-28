/**
 * Approval of what reaches other apps and other people: the risk every catalog tool declares,
 * the one decision "run, ask or refuse" made from it by code (never by the model), and the card's
 * content (target app, recipients, the exact text, a thumbnail per attachment).
 *
 * Risk levels, lowest first:
 * - read: gives an answer from data kept on the phone (own memory, another app's data, location);
 * - device: acts on the phone itself (torch, volume, a saved file, the camera);
 * - app: reaches another app (opens it, adds to its data: calendar, notes, music, maps);
 * - send: sends or shares something to a person or another app's recipients (message, email,
 *   call, share sheet);
 * - delete: deletes something (an event, a contact, a note, a file).
 *
 * "Ask before using other apps" (a setting, on by default) decides only read, device and app, and
 * only for a tool that has a target app. send and delete are always confirmed: the setting never
 * turns that off. Pure; the state and the card are approvals.ts. Tested in
 * __tests__/approval-test.ts.
 */

import { dateLocale, t } from '@/i18n';
import { parseDays } from '@/integrations/alarm-logic';
import { parseRepeat, type Repeat } from '@/memory/repeat-logic';
import type { ReminderSet } from './reminder-set';
import { settledDay } from './spoken-when';
import { withAlarmHalf } from './clock-half-logic';
import { SNOOZE_DEFAULT_MIN, spanWords } from './missed-logic';
import { ROUTE_MARKS } from './tool-fit-logic';
import { Platform } from 'react-native';

import { extraLines } from '@/integrations/calendar-logic';
import {
  parseReminderRequest,
  parseWhen,
  dayDisagrees,
  fullTime,
  readUntil,
} from '@/memory/followup-logic';
import { reminderRequest, splitListItems } from '@/integrations/reminders-logic';
import {
  PANEL_NAMES,
  type PanelKind,
  panelCardText,
  timeoutText,
} from '@/integrations/phone-controls-logic';
import { ownArgs } from './phone-state-logic';
import type { Draft } from '@/integrations/types';
import { withoutSpecWords } from './spec-words';
import { toolByName } from './tools-logic';

export const RISKS = ['read', 'device', 'app', 'send', 'delete'] as const;
export type Risk = (typeof RISKS)[number];

/** Risks that are confirmed every time, whatever the setting says. */
export const ALWAYS_CONFIRM: readonly Risk[] = ['send', 'delete'];
export const alwaysConfirm = (r: Risk): boolean => ALWAYS_CONFIRM.includes(r);
/** A card whose buttons are "OK" and "Cancel": send, delete, and a proposal (ToolRisk.propose). */
export const mustAsk = (r: { risk: Risk; propose?: boolean }): boolean =>
  alwaysConfirm(r.risk) || !!r.propose;

/**
 * What a tool declares. app: the app or function it reaches ("Calendar"), null for Sidekick's
 * own data and screen (no card for those). own: the tool's handler shows its own confirmation
 * (a draft card with Send, a delete card with Delete) that names what goes and needs a tap, so
 * the gate does not ask first as well. `by` makes one argument choose the risk ("do": "delete").
 */
export type ToolRisk = {
  risk: Risk;
  app: string | null;
  own?: boolean;
  /**
   * The call creates or changes something that is kept or fires later (a reminder, an alarm, a
   * routine, a camera watch, a to-do, a note, a contact, a remembered fact): a proposal card with
   * the exact words and a tap comes first, every time, whatever "Ask before using other apps"
   * says (blind round 14 Dec: reminders were created before the person said OK). A routine's run
   * and a request the person already allowed ("Allow for this request") go through: the routine
   * was itself confirmed when it was made.
   */
  propose?: boolean;
  /**
   * The argument that narrows the call to one thing ("from": one app's notifications). Left out,
   * the call acts on all there is at once, and is then `everything`.
   */
  allWithout?: string;
  /**
   * The call acts on all there is at once (every waiting notification): a card that says so comes
   * first, every time, whatever "Ask before using other apps" says, and "Allow for this request"
   * on an earlier card does not cover it. Set by riskOf from `allWithout`, never declared. An
   * argument pass that dropped the app named made such a call of a request for one app, and it
   * ran with no card (fill bench, 22 Dec).
   */
  everything?: boolean;
  /**
   * The card shows a day and time that were read from words: it comes every time, also after
   * "Allow for this request" on an earlier card, so a time read wrong is seen before it is set.
   */
  timed?: boolean;
  by?: { arg: string; values: Record<string, Partial<Omit<ToolRisk, 'by'>>> };
};

const rk = (risk: Risk, app: string | null, own = false): ToolRisk => ({ risk, app, own });
/** A call that creates or changes something kept: a proposal card first (ToolRisk.propose). */
const prop = (risk: Risk, app: string | null): ToolRisk => ({ risk, app, propose: true });

/**
 * One line per catalog tool (a test fails for a tool with none, and for a line with no tool).
 * A tool added to the catalog by another change declares its risk here, or on its spec (`risk`).
 */
export const TOOL_RISK: Record<string, ToolRisk> = {
  // Sidekick's own memory, answers and screen
  memory_search: rk('read', null),
  last_photo: rk('read', null),
  show_saved: rk('read', null),
  recap: rk('read', null),
  research: rk('read', null),
  activity: rk('read', null),
  help: rk('read', null),
  calculate: rk('read', null),
  convert: rk('read', null),
  date: rk('read', null),
  time_in: rk('read', null),
  run_js: rk('read', null),
  trip: rk('read', null),
  links: rk('read', null),
  holidays: rk('read', null),
  sun_moon: rk('read', null),
  trending: rk('read', null),
  alerts: rk('read', null),
  places: rk('read', null),
  weather: rk('read', null),
  play_recording: rk('read', null),
  // Reading the screen is a read; a reply draft is put on the clipboard (a device change); the
  // calendar draft an extract makes is its own card and waits for the tap.
  screen_text: {
    risk: 'read',
    app: null,
    by: { arg: 'do', values: { reply: { risk: 'device' } } },
  },
  list_watches: rk('read', null),
  make_picture: rk('device', null),
  edit_photo: rk('device', null),
  lens_search: rk('send', 'Google Lens'),
  save_as: rk('device', null),
  // The rows wait on a card showing them; nothing is written before the tap.
  receipt_rows: rk('device', null, true),
  // Mail is read for the user's own answer; a draft or a send is its own card with Send.
  mailbox: {
    risk: 'read',
    app: 'Mail',
    by: { arg: 'do', values: { compose: { risk: 'send', own: true } } },
  },
  name_voice: rk('device', null),
  // The person's own statement kept as a fact (and undone by saying so): not proposed.
  remember: {
    risk: 'device',
    app: null,
    by: { arg: 'do', values: { forget: { risk: 'delete', own: true } } },
  },
  // add: a card of its own (routines-tool.ts) and delete too; show only reads.
  routine: {
    risk: 'device',
    app: null,
    by: {
      arg: 'do',
      values: {
        add: { own: true },
        show: { risk: 'read' },
        delete: { risk: 'delete', own: true },
      },
    },
  },
  // add, done and change are proposed (one card: add goes on to the reminder's work, not its gate);
  // show reads; delete has its own card.
  todo_list: {
    risk: 'device',
    app: null,
    propose: true,
    by: {
      arg: 'do',
      values: {
        show: { risk: 'read', propose: false },
        delete: { risk: 'delete', own: true, propose: false },
      },
    },
  },
  reminder: { ...prop('device', null), timed: true },
  name_place: rk('device', null),
  look: rk('device', null),
  look_now: rk('device', null),
  watch: prop('device', null),
  stop_watching: rk('device', null),
  camera: rk('device', null),
  camera_setting: rk('device', null),
  find_phone: rk('device', null),
  speech_speed: rk('device', null),
  listening: rk('device', null),
  app_setting: rk('device', null),
  feedback: rk('send', 'Email', true),
  translate: rk('device', null),
  interpreter: rk('device', null),
  repeat: rk('device', null),
  // Pause, next or stop the chat's own reading aloud (reading-now.ts).
  reading: rk('device', null),
  new_chat: rk('device', null),
  scan: rk('device', null),
  // Other apps' data, read for the user's own answer
  find_on_phone: rk('read', 'Photos and files'),
  read_messages: rk('read', 'Messages'),
  texts: rk('read', 'Messages'),
  calls: rk('read', 'Phone'),
  clipboard: rk('read', 'Clipboard'),
  calendar: rk('read', 'Calendar'),
  // The phone's own state (battery, storage, memory, switches, levels, model) is read from the
  // system with no permission and shows nothing beyond what the person asked about their own phone:
  // no card (phone, 15 Dec). Which apps are installed and how long each was used, steps and the
  // clipboard are other apps' data: those still ask. An unknown kind asks (the base).
  phone_info: {
    risk: 'read',
    app: 'Phone',
    by: {
      arg: 'what',
      values: Object.fromEntries(
        [
          'battery',
          'battery_health',
          'memory',
          'storage',
          'downloads',
          'connections',
          'sound',
          'display',
          'device',
        ].map((k) => [k, { app: null }]),
      ),
    },
  },
  health: rk('read', 'Health'),
  birthdays: rk('read', 'Contacts'),
  contact_number: rk('read', 'Contacts'),
  location: rk('read', 'Location'),
  // Reading is a read; clearing or snoozing changes what other apps show, so it asks (with the
  // setting on) like any other use of another app. With no app or person it is every waiting
  // notification at once: its own card, every time (`everything`).
  missed: {
    risk: 'read',
    app: 'Notifications',
    by: {
      arg: 'do',
      values: {
        clear: { risk: 'device', allWithout: 'from' },
        snooze: { risk: 'device', allWithout: 'from' },
      },
    },
  },
  // Reaches another app
  event: rk('app', 'Calendar', true),
  move_event: rk('app', 'Calendar', true),
  add_contact: prop('app', 'Contacts'),
  change_contact: rk('app', 'Contacts', true),
  alarm: {
    risk: 'app',
    app: 'Clock',
    propose: true,
    timed: true,
    by: {
      arg: 'do',
      values: {
        cancel: { propose: false },
        snooze: { propose: false },
        // show opens the Clock app's list: another app, asked like any other while the setting is on.
        show: { risk: 'read', propose: false },
        // next reads the phone's next alarm (Android's AlarmManager.getNextAlarmClock), which needs
        // no permission and shows only what was asked: answered with no card (phone, 15 Dec: an
        // Allow card "alarm (next) in Clock" stood in front of the answer).
        next: { risk: 'read', propose: false, app: null },
      },
    },
  },
  // left reads Sidekick's own timers, or says where they are: nothing is opened, so no card.
  timer: {
    risk: 'app',
    app: 'Clock',
    by: { arg: 'do', values: { left: { risk: 'read', app: null } } },
  },
  navigate: rk('app', 'Maps'),
  ride: rk('app', 'Ride app'),
  app_search: rk('app', 'Other apps'),
  play: rk('app', 'Music'),
  media: rk('app', 'Music'),
  open_app: rk('app', 'Other apps'),
  run_automation: rk('app', 'Automations'),
  phone_setting: rk('device', 'Phone settings'),
  camera_app: rk('app', 'Camera'),
  smart_home: {
    risk: 'app',
    app: 'Home Assistant',
    by: { arg: 'do', values: { state: { risk: 'read' } } },
  },
  note: {
    risk: 'app',
    app: 'Notes',
    propose: true,
    by: {
      arg: 'do',
      values: {
        find: { risk: 'read', propose: false },
        delete: { risk: 'delete', own: true, propose: false },
      },
    },
  },
  // Sends to a person: each makes its own card with the recipient and the words and waits for a tap
  message: rk('send', 'Messages', true),
  email: rk('send', 'Email', true),
  call: rk('send', 'Phone', true),
  call_back: rk('send', 'Phone', true),
  reply_message: rk('send', 'Messages', true),
  draft: rk('send', 'Messages', true),
  card: rk('send', null, true),
  // Deletes: the card names what goes, the button works after a short delay
  delete_event: rk('delete', 'Calendar', true),
  delete_contact: rk('delete', 'Contacts', true),
  // Files: sharing and deleting a found file; the share sheet has no card of its own
  file_action: {
    risk: 'app',
    app: 'Files',
    by: {
      arg: 'do',
      values: {
        share: { risk: 'send', app: 'Share sheet' },
        delete: { risk: 'delete', own: true },
        rename: { risk: 'device' },
        move: { risk: 'device', own: true },
        favourite: { risk: 'device' },
        album: { risk: 'device' },
      },
    },
  },
};

/** What a tool call is, by its declared risk (a spec's own `risk` first, then the table). */
export function riskOf(
  tool: string,
  args: Record<string, unknown> = {},
  declared?: ToolRisk | Risk,
): ToolRisk {
  const base: ToolRisk | undefined =
    typeof declared === 'string' ? { risk: declared, app: null } : (declared ?? TOOL_RISK[tool]);
  // Fail closed: a tool with no declared risk is treated as one that sends.
  if (!base) return { risk: 'send', app: 'Other apps' };
  const pick = base.by ? base.by.values[String(args[base.by.arg] ?? '')] : undefined;
  const r: ToolRisk = pick ? { ...base, ...pick, by: undefined } : base;
  if (!r.allWithout) return r;
  const one = args[r.allWithout];
  // Nothing narrows it: all there is, proposed on a card of its own.
  return typeof one === 'string' && one.trim() ? r : { ...r, propose: true, everything: true };
}

export type Gate = 'run' | 'ask' | 'refuse';

export type GateInput = {
  /** The setting "Ask before using other apps". */
  askBeforeApps: boolean;
  /** The user chose "Allow for this request" earlier in this request. */
  grantedForRequest: boolean;
  /** A routine's run: no one is there to tap a card. */
  routine: boolean;
  /** The person chose "Always allow for this" for this tool's data (reads only; settings.alwaysAllowReads). */
  alwaysAllowed?: boolean;
};

/** The tools whose reads are always allowed: only a tool whose call is a read can be in the list. */
export const canAlwaysAllow = (r: { risk: Risk; propose?: boolean; own?: boolean }): boolean =>
  r.risk === 'read' && !r.propose && !r.own;

/** A granted tool as the settings list names it. */
export function grantLabel(tool: string): string {
  const app = TOOL_RISK[tool]?.app;
  const what = tool.replace(/_/g, ' ');
  return app ? `${app}: ${what}` : what;
}

/**
 * The decision for one call, from its risk alone:
 * - a call that shows its own confirmation runs (the card is the approval);
 * - send and delete otherwise ask every time (a routine's are refused, nobody is there to tap);
 * - a call that creates or changes something kept (`propose`) asks every time as a proposal, also
 *   with the setting off, unless this request was allowed or a routine runs it; a call that acts
 *   on all there is at once (`everything`) asks also when this request was allowed;
 * - a tool with no target app is Sidekick's own and runs;
 * - the rest ask while the setting is on, unless already allowed for this request, or (a read
 *   only) the person chose "Always allow for this" for that tool.
 */
export function gateFor(r: ToolRisk, o: GateInput): Gate {
  if (r.own) return 'run';
  if (alwaysConfirm(r.risk)) return o.routine ? 'refuse' : 'ask';
  // A proposal: asked every time, unless the person allowed this request or a routine (already
  // confirmed when it was made) is running.
  // All there is at once is asked about by itself: an earlier card's "Allow for this request" was
  // a yes to another call.
  if (r.propose)
    return o.routine || (o.grantedForRequest && !r.everything && !r.timed) ? 'run' : 'ask';
  if (r.app === null) return 'run';
  if (canAlwaysAllow(r) && o.alwaysAllowed) return 'run';
  if (!o.askBeforeApps || o.grantedForRequest || o.routine) return 'run';
  return 'ask';
}

/** The sending mode a draft really gets: sends and calls are never sent by a timer. */
export type SendMode = 'countdown' | 'instant' | 'ask';
export function confirmedMode(
  kind: 'message' | 'email' | 'event' | 'call',
  wanted: SendMode,
  askBeforeApps: boolean,
  invites = false,
): SendMode {
  if (kind !== 'event' || invites) return 'ask';
  // Never "at once": an event is proposed on a card first, and with the setting off it is added
  // after the countdown unless cancelled or edited (a blind round found events added unasked).
  if (askBeforeApps) return 'ask';
  return wanted === 'instant' ? 'countdown' : wanted;
}

// --- The card ---

export type Attachment = { uri: string; name: string; kind: 'image' | 'video' | 'audio' | 'file' };

/** Everything the card says, and everything that is sent. */
export type ApprovalRequest = {
  tool: string;
  risk: Risk;
  /** The app or function it reaches ("WhatsApp", "Calendar", "Share sheet"). */
  app: string;
  /** What is being done, plainly ("Send a message", "Share a photo"). */
  action: string;
  recipients: string[];
  /** The exact text that goes (empty: none). */
  content: string;
  attachments: Attachment[];
  /** A proposal: something kept or fired later, asked every time (ToolRisk.propose). */
  propose?: boolean;
};

/** What a payload must equal to be what was approved. */
export function fingerprint(
  r: Pick<ApprovalRequest, 'tool' | 'recipients' | 'content' | 'attachments'>,
): string {
  return JSON.stringify([
    r.tool,
    r.recipients,
    r.content,
    r.attachments.map((a) => [a.uri, a.name, a.kind]),
  ]);
}

export type Payload = Pick<ApprovalRequest, 'recipients' | 'content' | 'attachments'>;

/** True when what is about to be sent is exactly what the card showed. */
export function sameAsApproved(approved: ApprovalRequest, actual: Payload): boolean {
  return fingerprint({ ...approved, ...actual, tool: approved.tool }) === fingerprint(approved);
}

const clip = (s: string, max: number) => {
  const x = s.trim();
  return x.length > max ? `${x.slice(0, max - 1)}…` : x;
};
export const CONTENT_MAX = 600;

/**
 * An argument as the card shows it. Time words are shown with the time they read as ("tomorrow
 * at 9 (tomorrow 9:00 AM)"), so a wrong day or hour is seen before the tap; words the reader
 * cannot read are shown as written, with nothing made up beside them.
 */
function shownValue(
  key: string,
  v: unknown,
  now: Date,
  repeatOn: { what: string; repeat: string } | null = null,
  /** An alarm's clock time: its days are shown with the first one it rings on. */
  time = '',
): string {
  const raw = String(v);
  // The end of a repeat: the last day it reads as, so a wrong end is seen before the tap.
  if (key === 'until' && typeof v === 'string') {
    const end = readUntil(v, now);
    return end == null ? raw : `${raw} (${fullTime(end, true)})`;
  }
  if (typeof v !== 'string') return raw;
  if (key === 'days' && parseDays(v).length) {
    const days = parseDays(v);
    return time
      ? `${daysShown(days)}; ${t('first {when}', { when: nextRing(time, now, days) })}`
      : daysShown(days);
  }
  // A date said with another day's weekday: the date is kept, and shown in full with its own
  // weekday and year, so the person sees which day it is before the tap.
  if ((key === 'when' || key === 'to') && !repeatOn && dayDisagrees(v, now)) {
    const w = parseWhen(v, now);
    if (w) return `${raw} (${fullTime(w.at, w.allDay)})`;
  }
  if (key !== 'when') return raw;
  // A repeating reminder: the first time the reminder reader will set and the rule in words, as
  // the reminder is made (reminders-logic reminderRequest), so a weekday rule on a weekly request,
  // or a first time on another day, is seen before the tap (blind round 14 Dec).
  if (repeatOn) {
    const r = parseReminderRequest(reminderRequest(repeatOn.what, v, repeatOn.repeat), now);
    if (r?.repeat && r.dueAt != null)
      return `${raw} (${repeatShown(r.repeat)}; ${t('first {when}', { when: fullTime(r.dueAt, false) })})`;
  }
  // A rule said in the time words themselves (a routine's when): its first time under that rule,
  // never the next such hour ("on the fifteenth of each month at noon" was shown as tomorrow).
  if (parseRepeat(v)) {
    const r = parseReminderRequest(`remind me to x ${v}`, now);
    if (r?.repeat && r.dueAt != null)
      return `${raw} (${repeatShown(r.repeat)}; ${t('first {when}', { when: fullTime(r.dueAt, false) })})`;
  }
  const at = parseWhen(v, now);
  if (!at) return raw;
  // Written by code from the words read (spoken-when.ts): only the day and time, in full.
  if (settledDay(v)) return fullTime(at.at, at.allDay);
  return `${raw} (${fullTime(at.at, at.allDay)})`;
}

const dayName = (d: number) =>
  new Date(2026, 1, 1 + d).toLocaleDateString(dateLocale(), { weekday: 'long' });
/** The days a repeating alarm rings on, by name. */
export const daysShown = (days: number[]) =>
  days.length === 7 ? t('every day') : days.map(dayName).join(', ');

/** A repeat's rule in the person's language. */
export function repeatShown(r: Repeat): string {
  if (r === 'daily') return t('every day');
  if (r === 'weekdays') return t('Monday to Friday');
  if (r === 'monthly') return t('every month');
  if (r === 'yearly') return t('every year');
  if (r.startsWith('monthly:')) return t('every month on day {n}', { n: r.slice(8) });
  return t('every week: {day}', { day: dayName(+r.slice(7)) });
}

/** [args] with the thing and the time as [sets] has them: the values the handler keeps. */
function shownSet(
  tool: string,
  args: Record<string, unknown>,
  sets: ReminderSet[],
): Record<string, unknown> {
  const [f] = sets;
  // With no day read, a reminder is only kept as a to-do and never rings: the card says so, as a
  // day word nobody understood would otherwise go unseen.
  const none = tool === 'reminder' ? t('no day or time, so I won’t remind you') : '';
  const at = f.dueAt == null ? none : fullTime(f.dueAt, f.allDay);
  const when = f.repeat ? `${repeatShown(f.repeat)}; ${t('first {when}', { when: at })}` : at;
  const { repeat: _repeat, when: _when, until: _until, ...rest } = args;
  return {
    ...rest,
    ...(sets.length > 1 ? {} : 'title' in args ? { title: f.title } : { what: f.title }),
    ...(when ? { when } : {}),
    ...(f.repeat && f.until != null ? { until: fullTime(f.until, true) } : {}),
  };
}

const SKIP_ARGS = new Set(['do', 'at', 'app']);
/** Shown as the card's recipient line when the tool sends; on any other card they are content. */
const RECIPIENT_ARGS = new Set(['to', 'name']);

/** The settings of the phone that are no page of their own, as the card names them. */
const PHONE_SETTING_NAMES: Record<string, string> = {
  torch: 'Torch',
  volume: 'Volume',
  ringer: 'Ringer',
  dnd: 'Do Not Disturb',
  brightness: 'Screen brightness',
  auto_rotate: 'Auto-rotate',
  screen_timeout: 'Screen timeout',
};

/**
 * What a change of a phone setting's card says: the setting and its new value in words, never
 * the call's own names and numbers ("seconds: 1800" stood on one; emulator, 23 Dec). Only the
 * values that setting has are read (phone-state-logic.ts ownArgs).
 */
export function phoneSettingShown(call: Record<string, unknown>): string | undefined {
  const a = ownArgs(call);
  const id = typeof a.setting === 'string' ? a.setting : '';
  const page = PANEL_NAMES[id as PanelKind];
  const name = PHONE_SETTING_NAMES[id] ?? (page && page[0].toUpperCase() + page.slice(1));
  if (!name) return undefined;
  const values = [
    typeof a.on === 'boolean' ? (a.on ? 'on' : 'off') : '',
    typeof a.change === 'string' ? a.change : '',
    typeof a.level === 'number' ? `${Math.round(a.level)}%` : '',
    typeof a.seconds === 'number' ? timeoutText(a.seconds) : '',
    typeof a.stream === 'string' ? `(${a.stream})` : '',
  ].filter(Boolean);
  return values.length ? `${name}: ${values.join(' ')}` : name;
}

/** A number that is a length of time, in words; the card never shows a bare count of units. */
const LENGTHS: Record<string, number> = { seconds: 1 / 60, minutes: 1, in_minutes: 1 };

/**
 * The card for a tool call, from the call's own arguments only. [extra] carries what the tool's
 * handler resolved that the arguments do not name (a found file as an attachment, a contact's
 * number): the card is built from the same values the handler then uses.
 */
export function requestFor(
  tool: string,
  args: Record<string, unknown>,
  extra: Partial<
    Pick<ApprovalRequest, 'recipients' | 'attachments' | 'content' | 'app' | 'action'> & {
      /** What a reminder call sets (reminder-set.ts): the card's thing and time are read from it. */
      sets: ReminderSet[];
    }
  > = {},
  declared?: ToolRisk | Risk,
  now: Date = new Date(),
): ApprovalRequest {
  // An alarm's card while its arguments are still being written: the time as the handler reads
  // it, never "ampm" as a line of its own (clock-half-logic.ts).
  if (tool === 'alarm') args = withAlarmHalf(args, now);
  // Never an argument's own description or type, whatever filled it (spec-words.ts).
  args = withoutSpecWords(toolByName(tool), args);
  const r = riskOf(tool, args, declared);
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string).trim() : '');
  const repeatOn =
    tool === 'reminder' && str('repeat') ? { what: str('what'), repeat: str('repeat') } : null;
  const doing = str('do');
  const thingsOf = (v: unknown) => (typeof v === 'string' ? splitListItems(v) : []);
  const to = str('to') || str('name');
  const recipients = extra.recipients ?? (r.risk === 'send' && to ? [to] : []);
  // A page of the phone's settings opened with nothing else set: what opening it does and what
  // is done there, in place of the bare argument ("setting: text_size").
  const page =
    tool === 'phone_setting' &&
    str('setting') in PANEL_NAMES &&
    Object.keys(args).every((k) => k === 'setting' || args[k] === undefined || args[k] === '')
      ? panelCardText(str('setting') as PanelKind)
      : undefined;
  const phone = tool === 'phone_setting' && !page ? phoneSettingShown(args) : undefined;
  if (extra.sets?.length) args = shownSet(tool, args, extra.sets);
  const text =
    extra.content ??
    page ??
    phone ??
    (r.everything && tool === 'missed' ? everyNotification(args) : undefined) ??
    ([str('subject') && `Subject: ${str('subject')}`, str('text') || str('body')]
      .filter(Boolean)
      .join('\n') ||
      Object.entries(args)
        .filter(
          ([k, v]) =>
            !SKIP_ARGS.has(k) &&
            // A route's marks for the fit check (tool-fit-logic.ts), never fields of its card.
            !(tool === 'navigate' && ROUTE_MARKS.has(k)) &&
            !(RECIPIENT_ARGS.has(k) && (r.risk === 'send' || recipients.includes(String(v)))) &&
            v !== '' &&
            v !== undefined &&
            v !== null,
        )
        .map(([k, v]) =>
          // Several things added to a list: each on a line of its own, as each is kept.
          tool === 'todo_list' && doing === 'add' && k === 'title' && thingsOf(v).length > 1
            ? `${thingsOf(v).length} items:\n${thingsOf(v)
                .map((t) => `• ${t}`)
                .join('\n')}`
            : tool === 'alarm' && k === 'time' && doing !== 'cancel' && !str('days')
              ? `${k}: ${v} (${nextRing(String(v), now)})`
              : k in LENGTHS && typeof v === 'number' && v * LENGTHS[k] >= 1
                ? `${k === 'in_minutes' ? 'in' : 'for'}: ${spanWords(Math.round(v * LENGTHS[k]))}`
                : `${k.replace(/_/g, ' ')}: ${extra.sets?.length ? String(v) : shownValue(k, v, now, repeatOn, tool === 'alarm' ? str('time') : '')}`,
        )
        .join('\n'));
  return {
    tool,
    risk: r.risk,
    app: extra.app ?? r.app ?? 'Sidekick',
    action:
      extra.action ??
      (r.propose ? (PROPOSAL_ACTION[`${tool}:${doing}`] ?? PROPOSAL_ACTION[tool]) : undefined) ??
      CALL_ACTION[`${tool}:${doing}`] ??
      `${tool.replace(/_/g, ' ')}${doing ? ` (${doing})` : ''}`,
    recipients,
    content: clip(text, CONTENT_MAX),
    attachments: extra.attachments ?? [],
    ...(r.propose ? { propose: true } : {}),
  };
}

/**
 * What the card of a clear or snooze with no app or person says: that it is every notification
 * waiting, from every app, and for how long. [count]: how many wait now, when that is known.
 */
export function everyNotification(args: Record<string, unknown>, count?: number): string {
  const all = count ? `All ${count} waiting notifications` : 'Every waiting notification';
  const whose = 'from every app, not one app’s';
  if (args.do === 'clear')
    return `${all}, ${whose}, will be cleared. Nothing is deleted in the apps themselves.`;
  const minutes = typeof args.minutes === 'number' ? args.minutes : SNOOZE_DEFAULT_MIN;
  return `${all}, ${whose}, will be snoozed for ${spanWords(minutes)}. They come back then.`;
}

/** Names what a call really does where the tool's own name misleads (notifications, not messages). */
const CALL_ACTION: Record<string, string> = {
  'missed:clear': 'Clear notifications',
  'missed:snooze': 'Snooze notifications',
  'phone_setting:': 'Change a setting',
};

/** A single alarm's time with the day it rings on: the next such time from [now]. */
function nextRing(time: string, now: Date, days: number[] = []): string {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const d = new Date(now);
  d.setHours(+m[1], +m[2], 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  while (days.length && !days.includes(d.getDay())) d.setDate(d.getDate() + 1);
  return fullTime(d.getTime(), false);
}

/**
 * The day and time on a draft's card, in full: an event's start, or when a message or email goes.
 * Read from the draft itself, which is what is added or sent.
 */
export function draftTime(d: Pick<Draft, 'kind' | 'fields' | 'scheduledAt'>): string {
  if (d.kind === 'event') {
    const f = d.fields as Extract<Draft, { kind: 'event' }>['fields'];
    const from = fullTime(f.start, f.allDay);
    if (f.allDay || !(f.end > f.start)) return from;
    // The end too, so the length on the card is the one that is saved.
    const day = (at: number) => new Date(at).toDateString();
    const to =
      day(f.end) === day(f.start)
        ? new Date(f.end).toLocaleTimeString(dateLocale(), { hour: 'numeric', minute: '2-digit' })
        : fullTime(f.end, false);
    return `${from} – ${to}`;
  }
  return d.scheduledAt ? fullTime(d.scheduledAt, false) : '';
}

/** What a proposal card says it will do, for the tools that propose. */
const PROPOSAL_ACTION: Record<string, string> = {
  'missed:clear': 'Clear all notifications',
  'missed:snooze': 'Snooze all notifications',
  reminder: 'Set a reminder',
  alarm: 'Set an alarm',
  watch: 'Start a camera watch',
  todo_list: 'Change your to-do list',
  'todo_list:add': 'Add to your to-do list',
  'todo_list:done': 'Tick off on your to-do list',
  note: 'Save to your notes',
  add_contact: 'Add a contact',
};

/** The lines of the card, in order; the screen draws the same lines plus a thumbnail per attachment. */
export function cardLines(r: ApprovalRequest): string[] {
  const out = [`${r.action} in ${r.app}`];
  if (r.recipients.length) out.push(`To: ${r.recipients.join(', ')}`);
  if (r.content) out.push(r.content);
  if (r.attachments.length)
    out.push(
      `${r.attachments.length === 1 ? '1 attachment' : `${r.attachments.length} attachments`}: ${r.attachments.map((a) => a.name).join(', ')}`,
    );
  return out;
}

/** What a field not worked out yet shows on a draft card: its name and this, never a spinner. */
export const PENDING = '…';

/**
 * The card as far as it is worked out (the request the sorter picked the tool for, its arguments
 * still being written): the arguments known so far as on the final card, and each required one
 * not known yet as `name: …`. The same lines the final card (requestFor) has, so it fills in
 * place and the final card replaces it.
 */
/**
 * The fields a tool's draft card shows pending ("time: …") until the argument pass writes them:
 * its required arguments, or, for a tool with none required, its first argument (the one the
 * argument pass's example names, tools-logic.ts argExample). With no field pending, an alarm's
 * draft was only its title, the same as its card without the buttons.
 */
export function draftFields(spec: { args: Record<string, { required?: boolean }> }): string[] {
  const all = Object.entries(spec.args);
  const required = all.filter(([, a]) => a.required).map(([k]) => k);
  const fields = required.length ? required : all.slice(0, 1).map(([k]) => k);
  // An alarm's hour is written apart from its minute and half: the card shows the time they make.
  return fields.map((k) => (k === 'hour' ? 'time' : k));
}

export function draftRequest(
  tool: string,
  required: string[],
  known: Record<string, unknown>,
  declared?: ToolRisk | Risk,
  now: Date = new Date(),
): ApprovalRequest {
  const base = requestFor(tool, known, {}, declared, now);
  const shown = tool === 'alarm' ? withAlarmHalf(known, now) : known;
  const pending = required
    .filter((k) => !SKIP_ARGS.has(k) && (shown[k] === undefined || shown[k] === ''))
    .map((k) => `${k.replace(/_/g, ' ')}: ${PENDING}`);
  return { ...base, content: [base.content, ...pending].filter(Boolean).join('\n') };
}

/** The buttons of a card: "this request" is never offered for what always needs a tap. */
export function cardActions(
  r: Pick<ApprovalRequest, 'risk'> & { propose?: boolean },
): { id: string; label: string }[] {
  // A proposal: nothing is done until "OK"; no "for this request" (each is its own question).
  if (r.propose && !alwaysConfirm(r.risk))
    return [
      { id: 'allow', label: 'OK' },
      { id: 'deny', label: 'Cancel' },
    ];
  const allow = {
    id: 'allow',
    label: alwaysConfirm(r.risk) ? (r.risk === 'delete' ? 'Delete' : 'Send') : 'Allow',
  };
  return alwaysConfirm(r.risk)
    ? [allow, { id: 'deny', label: 'Cancel' }]
    : [
        allow,
        { id: 'request', label: 'Allow for this request' },
        // Only a read can be allowed for good; changes, sends and deletes ask every time.
        ...(canAlwaysAllow(r) ? [{ id: 'always', label: 'Always allow for this' }] : []),
        { id: 'deny', label: 'Don’t allow' },
      ];
}

/** The line in the record of what Sidekick did. */
export function auditNote(
  r: ApprovalRequest,
  decision: 'allowed' | 'allowed-request' | 'allowed-always' | 'denied' | 'expired',
): string {
  const who = r.recipients.length ? ` to ${r.recipients.join(', ')}` : '';
  const files = r.attachments.length
    ? ` with ${r.attachments.length} attachment${r.attachments.length === 1 ? '' : 's'}`
    : '';
  const verb = {
    allowed: 'Approved',
    'allowed-request': 'Approved for this request',
    'allowed-always': 'Approved, and always allowed',
    denied: 'Not allowed',
    expired: 'No answer, so not done',
  }[decision];
  return `${verb}: ${r.action}${who}${files}`;
}

type DraftFile = { path: string; name: string; kind: 'photo' | 'file' };

/** The files of a draft as the card lists them: the copy that will be handed over, by its path. */
const draftFiles = (items?: DraftFile[]): Attachment[] =>
  (items ?? []).map((i) => ({
    uri: i.path,
    name: i.name,
    kind: i.kind === 'photo' ? ('image' as const) : ('file' as const),
  }));

const withFiles = (action: string, items?: DraftFile[]) =>
  items?.length
    ? `${action} with ${items.length === 1 ? '1 file' : `${items.length} files`}`
    : action;

/**
 * What a draft card (message, email, call, event) says, as the same card data: the recipient with
 * the number or address it will go to, and the exact words. The draft's own fields are what
 * actions.ts then sends, so the two cannot differ (tested).
 */
export function requestForDraft(d: Draft, app?: string): ApprovalRequest {
  switch (d.kind) {
    case 'lens':
      return {
        tool: 'lens_search',
        risk: 'send',
        app: 'Google Lens',
        action: 'Send this photo to Google Lens',
        recipients: ['Google Lens'],
        content: '',
        attachments: [{ uri: d.fields.photo, name: 'photo', kind: 'image' }],
      };
    case 'message':
      return {
        tool: d.fields.replyKey ? 'reply_message' : 'message',
        risk: 'send',
        app: app ?? 'Messages',
        action: withFiles('Send a message', d.fields.attachments),
        recipients: [d.fields.to ? `${d.fields.name} (${d.fields.to})` : d.fields.name],
        content: d.fields.text,
        attachments: draftFiles(d.fields.attachments),
      };
    case 'email':
      return {
        tool: 'email',
        risk: 'send',
        app: 'Email',
        action: withFiles('Send an email', d.fields.attachments),
        recipients: [d.fields.to ? `${d.fields.name} (${d.fields.to})` : d.fields.name],
        content: [d.fields.subject && `Subject: ${d.fields.subject}`, d.fields.body]
          .filter(Boolean)
          .join('\n'),
        attachments: draftFiles(d.fields.attachments),
      };
    case 'call':
      return {
        tool: 'call',
        risk: 'send',
        app: 'Phone',
        action: 'Call',
        recipients: [d.fields.to ? `${d.fields.name} (${d.fields.to})` : d.fields.name],
        content: '',
        attachments: [],
      };
    case 'event': {
      // Inviting people sends them an invitation: a send, whatever the setting says.
      const invite = d.fields.invite ?? [];
      const iphone = Platform.OS === 'ios';
      return {
        tool: d.fields.eventId ? 'move_event' : 'event',
        risk: invite.length ? 'send' : 'app',
        app: 'Calendar',
        action: invite.length
          ? iphone
            ? 'Open the event screen to invite people'
            : 'Add an event and invite people'
          : d.fields.eventId
            ? 'Change an event'
            : 'Add an event',
        recipients: invite.map((p) => (p.name === p.email ? p.email : `${p.name} (${p.email})`)),
        content: [d.fields.title, ...extraLines(d.fields, !iphone)].join('\n'),
        attachments: [],
      };
    }
  }
}
