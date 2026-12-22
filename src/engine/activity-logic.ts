/**
 * The record of what Sidekick did for the user ("What Sidekick did", Memory): what a row holds,
 * which catalog tools are recorded and where, and the rows as text for the model. One row per
 * action with its result: an event added, changed or deleted, a message, email or call, an alarm
 * or timer, a contact, a setting, a permission asked for, a routine's run, a file saved.
 *
 * Never in the chat's context by default: the `activity` tool reads rows for a question about
 * them (tools.ts) and the model answers from those rows. Internals (compaction, model loads)
 * are not actions and are never recorded. Off the record: nothing is recorded.
 *
 * Pure; the table is memory/activity.ts, the writers engine/activity.ts. Tested in
 * __tests__/activity-test.ts.
 */
import type { Draft, PlannedAction } from '@/integrations/types';

export const ACTIVITY_KINDS = [
  'calendar',
  'message',
  'email',
  'call',
  'alarm',
  'contact',
  'setting',
  'permission',
  'routine',
  'reminder',
  'note',
  'file',
  'phone',
] as const;
export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

/**
 * done; cancelled (by the user); failed (the note says why); waiting (queued to go later);
 * asked (a permission, not answered yet).
 */
export type ActivityStatus = 'done' | 'cancelled' | 'failed' | 'waiting' | 'asked';

/** Who did it: Sidekick when asked, the user themselves in Settings, or a routine. */
export type ActivityBy = 'sidekick' | 'you' | 'routine';

export type ActivityEntry = {
  at: number;
  /** The catalog tool or action ("event", "delete_event", "app_setting", "permission"). */
  tool: string;
  kind: ActivityKind;
  /** The app it was done in ("Calendar", "Clock", "WhatsApp", "Sidekick"). */
  app: string;
  /** What it was about: the title or target. */
  item: string;
  /** An open-item.ts target that opens it again, when there is one. */
  open: string | null;
  status: ActivityStatus;
  /** What happened, as said at the time (and why, when it failed). */
  note: string;
  by: ActivityBy;
};

export type ActivityRow = ActivityEntry & { id: number };

type Recorded = { kind: ActivityKind; app: string; item: string[] };
const r = (kind: ActivityKind, app: string, ...item: string[]): Recorded => ({ kind, app, item });

/**
 * Tools recorded from their result where tools finish (tools.ts runTool): the kind, the app and
 * the arguments that name the item. Their handlers say whether the action was carried out
 * (`done` on the reply); a reply without it (a question back, a permission to allow first) is
 * not an action and is not recorded.
 */
export const RECORDED_TOOLS: Record<string, Recorded> = {
  alarm: r('alarm', 'Clock', 'do', 'time', 'label'),
  timer: r('alarm', 'Clock', 'do', 'minutes', 'label'),
  navigate: r('phone', 'Maps', 'destination'),
  ride: r('phone', 'Ride app', 'app', 'destination'),
  app_search: r('phone', 'Other apps', 'app', 'query'),
  play: r('phone', 'Music', 'query', 'app'),
  media: r('phone', 'Music', 'command'),
  open_app: r('phone', 'Phone', 'name'),
  phone_setting: r('setting', 'Phone settings', 'setting', 'on', 'level', 'change'),
  find_phone: r('phone', 'Phone', 'stop'),
  remember: r('note', 'Sidekick', 'fact'),
  add_contact: r('contact', 'Contacts', 'name', 'phone', 'email'),
  note: r('note', 'Notes', 'do', 'title', 'text'),
  camera_app: r('phone', 'Camera', 'mode'),
  // Wave 2's other branches (1.0.3): recorded when they act at once; a card they wait behind
  // records its own row when it is tapped (smart-home.ts, file-actions.ts, reminders-tool.ts).
  smart_home: r('phone', 'Home Assistant', 'do', 'value'),
  run_automation: r('phone', 'Automations', 'name'),
  todo_list: r('reminder', 'Reminders', 'do', 'title'),
  file_action: r('file', 'Files', 'do', 'name', 'folder'),
  save_as: r('file', 'Sidekick', 'format', 'name'),
  name_voice: r('note', 'Sidekick', 'voice', 'name'),
};

/**
 * Action tools recorded somewhere else than runTool, and where: their result is only known
 * later (a card the user taps, a rule that runs the request).
 */
export const RECORDED_ELSEWHERE: Record<string, string> = {
  message: 'actions.ts: when the draft is sent, queued, cancelled or fails',
  email: 'actions.ts: when the draft is sent, queued, cancelled or fails',
  call: 'actions.ts: when the call is started or cancelled',
  call_back: 'actions.ts: when the call is started or cancelled',
  reply_message: 'actions.ts: when the draft is sent or cancelled',
  event: 'actions.ts: when the event is saved or the card cancelled',
  move_event: 'actions.ts: when the change is saved or the card cancelled',
  delete_event: 'actions.ts: when Delete is tapped on the card',
  draft: 'actions.ts: the draft it sends or cancels records itself',
  card: 'the card it confirms records itself when its action runs (continue-request.ts)',
  change_contact: 'contact-edit.ts: when the card is confirmed',
  delete_contact: 'contact-edit.ts: when the card is confirmed',
  app_setting: 'app-settings.ts apply, and settings.ts for changes made in Settings',
  reminder: 'assistant.ts: when the reminder is added',
  routine: 'assistant.ts: when the routine is made; routines.ts: each run',
  name_place: 'location.ts: when the place is saved',
  edit_photo: 'assistant.ts: the edited copy, as a saved file',
  lens_search:
    'actions.ts: the Google Lens card records itself when the photo is sent or the card cancelled',
  receipt_rows: 'receipts.ts: when Add rows is tapped and the sheet is written',
  mailbox: 'mailbox-tool.ts: when Send or Save to Drafts is tapped (reading is not recorded)',
};

/** Action tools that are not recorded, and why (they change nothing outside the chat screen). */
export const NOT_RECORDED: Record<string, string> = {
  repeat: 'says the last answer again',
  reading: 'moves the reading aloud the chat is doing, shown in its bar',
  new_chat: 'clears the chat on screen',
  translate: 'an answer',
  interpreter: 'the interpreter screen’s own control',
  feedback: 'a reply; sent feedback is an email draft, which records itself',
  speech_speed: 'the voice’s speed: recorded as a setting change when it is saved',
  listening: 'the Listen button, shown on the chat screen',
  camera: 'the live camera button, shown on the chat screen',
  camera_setting: 'the live camera’s own controls',
  watch: 'a camera watch, listed by list_watches',
  stop_watching: 'a camera watch, listed by list_watches',
  scan: 'opens the scanner',
};

const clip = (t: string, max: number) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

export const ITEM_MAX = 120;
export const NOTE_MAX = 240;

/** The item a tool call was about, from its own arguments (never from the user's words). */
export function itemOf(tool: string, args: Record<string, unknown>): string {
  const rec = RECORDED_TOOLS[tool];
  if (!rec) return '';
  const parts = rec.item
    .map((k) => {
      const v = args[k];
      if (v === undefined || v === null || v === '') return '';
      if (typeof v === 'boolean') return `${k} ${v ? 'yes' : 'no'}`;
      return String(v);
    })
    .filter(Boolean);
  return clip(parts.join(', '), ITEM_MAX);
}

export type ToolResult = { text: string; done?: boolean; open?: string | null };

/**
 * The row for a tool that has finished, or null when there is nothing to record: the tool is
 * not a recorded one, or its reply doesn't say the action was carried out or failed.
 */
export function entryForTool(
  tool: string,
  args: Record<string, unknown>,
  result: ToolResult,
  by: ActivityBy,
  at: number,
): ActivityEntry | null {
  const rec = RECORDED_TOOLS[tool];
  if (!rec || result.done === undefined) return null;
  return {
    at,
    tool,
    kind: rec.kind,
    app: rec.app,
    item: itemOf(tool, args),
    open: result.open ?? null,
    status: result.done ? 'done' : 'failed',
    note: clip(result.text, NOTE_MAX),
    by,
  };
}

/** A plan's reply as a tool result (its first link is the item it opens). */
export function planResult(plan: PlannedAction): ToolResult | null {
  if (plan.kind !== 'reply') return null;
  return { text: plan.text, done: plan.done, open: plan.links?.[0]?.open ?? null };
}

const DRAFT_STATUS: Partial<Record<Draft['status'], ActivityStatus>> = {
  sent: 'done',
  failed: 'failed',
  cancelled: 'cancelled',
  queued: 'waiting',
};

/** The row for a draft card that reached a result (sent, queued, failed, cancelled). */
export function entryForDraft(
  d: Draft,
  appLabel: string,
  by: ActivityBy,
  at: number,
): ActivityEntry | null {
  const status = DRAFT_STATUS[d.status];
  if (!status) return null;
  const base = { at, open: d.link?.open ?? null, status, by };
  const note = clip(
    d.note ?? (status === 'cancelled' ? 'Cancelled before it went.' : ''),
    NOTE_MAX,
  );
  switch (d.kind) {
    case 'message':
      return {
        ...base,
        tool: d.fields.replyKey ? 'reply_message' : 'message',
        kind: 'message',
        app: appLabel,
        item: clip(`${d.fields.name}: ${d.fields.text}`, ITEM_MAX),
        note,
      };
    case 'email':
      return {
        ...base,
        tool: 'email',
        kind: 'email',
        app: 'Email',
        item: clip(`${d.fields.name}: ${d.fields.subject || d.fields.body}`, ITEM_MAX),
        note,
      };
    case 'call':
      return {
        ...base,
        tool: 'call',
        kind: 'call',
        app: 'Phone',
        item: clip(d.fields.name, ITEM_MAX),
        note,
      };
    case 'lens':
      return {
        ...base,
        tool: 'lens_search',
        kind: 'phone',
        app: 'Google Lens',
        item: 'A photo, searched with Google Lens',
        note,
      };
    case 'event':
      return {
        ...base,
        tool: d.fields.eventId ? 'move_event' : 'event',
        kind: 'calendar',
        app: 'Calendar',
        item: clip(d.fields.was ?? d.fields.title, ITEM_MAX),
        open: base.open ?? (d.fields.eventId ? `event:${d.fields.eventId}` : null),
        note,
      };
  }
}

export const STATUS_WORD: Record<ActivityStatus, string> = {
  done: 'done',
  cancelled: 'cancelled by you',
  failed: 'failed',
  waiting: 'waiting to go',
  asked: 'asked',
};

const BY_WORD: Record<ActivityBy, string> = {
  sidekick: 'Sidekick',
  you: 'you, in Settings',
  routine: 'a routine',
};

const stamp = (at: number) =>
  new Date(at).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

/** One row as a line for the model. */
export function rowLine(x: ActivityEntry): string {
  const what = x.tool.replace(/_/g, ' ');
  const note = x.note ? `: ${x.note}` : '';
  return `- ${stamp(x.at)} | ${what} | ${x.app} | ${x.item || '-'} | by ${BY_WORD[x.by]} | ${STATUS_WORD[x.status]}${note}`;
}

/** Rows handed to the model at most. */
export const ROWS_FOR_MODEL = 20;

/**
 * The part of the answer prompt for a question about what Sidekick did: the matching rows as
 * they are, newest first, and nothing worked out from them (the model answers).
 */
export function activityPart(rows: ActivityEntry[], total: number, span = ''): string {
  const head = `Sidekick's own record of what it did for the user${span ? ` (${span})` : ''}, newest first. Each row: time | action | app | item | who | result.`;
  if (!rows.length)
    return `${head}\n(no rows)\nAnswer the question from this record only: it shows nothing of that kind, so say so.\n`;
  const more = total > rows.length ? `\n(${total - rows.length} older rows not shown)` : '';
  return `${head}\n${rows.map(rowLine).join('\n')}${more}\nAnswer the question from these rows only, briefly; if none of them fits, say the record shows nothing like that.\n`;
}

/** The two lines of a row on the Memory page. */
export function rowTitle(x: ActivityEntry): string {
  return x.item ? `${x.app}: ${x.item}` : x.app;
}
export function rowDetail(x: ActivityEntry): string {
  const who = x.by === 'sidekick' ? '' : ` · by ${BY_WORD[x.by]}`;
  const word = STATUS_WORD[x.status];
  const status = x.status === 'done' ? '' : `${word.charAt(0).toUpperCase()}${word.slice(1)}. `;
  return `${status}${x.note}${who}`.trim();
}
