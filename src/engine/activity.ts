/**
 * Writes the record of what Sidekick did (activity-logic.ts; the table is memory/activity.ts).
 * Each kind of action is recorded in one place, where its result is known:
 * - tools that act at once: where tools finish (tools.ts runTool → noteToolResult);
 * - draft cards (messages, emails, calls, events): when the draft reaches a result
 *   (actions.ts finish / cancel → noteDraft);
 * - confirmation cards (deleting events, changing or deleting a contact): on the tap;
 * - permissions asked in the chat: continue-request.ts → notePermission;
 * - settings: every saved change (settings.ts, prefs.ts hooks), marked as Sidekick's while the
 *   app_setting tool applies one (bySidekick), otherwise the user's own in Settings;
 * - routines, reminders, named places and saved files: by their own code, through record().
 *
 * Nothing is recorded off the record. Writing never blocks or fails the action: a row that
 * can't be written is dropped.
 */
import {
  type ActivityBy,
  type ActivityEntry,
  type ActivityKind,
  activityPart,
  ACTIVITY_KINDS,
  entryForDraft,
  entryForTool,
  ITEM_MAX,
  NOTE_MAX,
  planResult,
  RECORDED_TOOLS,
  ROWS_FOR_MODEL,
  type ToolResult,
} from './activity-logic';
import { type ApprovalRequest, auditNote } from './approval-logic';
import { getSettings, setSettingsChangeHook, type Settings } from './settings';
import { formatValue, REGISTRY, type SettingValue, SWITCH_OF } from './settings-registry';
import { setSwitchHook } from '@/integrations/prefs';
import type { Draft, PlannedAction } from '@/integrations/types';

type Sink = (e: ActivityEntry) => Promise<void>;

const dbSink: Sink = async (e) => {
  // Loaded on use: the memory database opens with it.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { addActivity } = require('@/memory/activity') as typeof import('@/memory/activity');
  await addActivity(e);
};
let sink: Sink = dbSink;

/** Tests: where rows go (null: the database). */
export function setActivitySink(s: Sink | null) {
  sink = s ?? dbSink;
}

const offRecord = () => {
  try {
    return !!getSettings().offTheRecord;
  } catch {
    return false;
  }
};

const clip = (t: string, max: number) => {
  const s = t.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

/** Records one action. [off]: this request is off the record (nothing is written). */
export function record(e: Omit<ActivityEntry, 'at'> & { at?: number }, off = false): void {
  if (off || offRecord()) return;
  const row: ActivityEntry = {
    ...e,
    at: e.at ?? Date.now(),
    item: clip(e.item, ITEM_MAX),
    note: clip(e.note, NOTE_MAX),
  };
  void Promise.resolve()
    .then(() => sink(row))
    .catch(() => {});
}

// --- Tools that act at once ---

/** Drafts made by a routine's run: their row says so when they reach a result. */
const draftBy = new Map<string, ActivityBy>();

type Outcome =
  | { kind: 'plan'; plan: PlannedAction }
  | { kind: 'reply'; text: string; done?: boolean }
  | { kind: string };

/**
 * A tool has finished (tools.ts runTool): its row, when it is a recorded tool and its reply
 * says the action was carried out or failed. A draft card records itself later.
 */
export function noteToolResult(
  tool: string,
  args: Record<string, unknown>,
  outcome: Outcome | null,
  ctx: { routine?: boolean; offRecord?: boolean },
  at: number,
): void {
  if (!outcome) return;
  const by: ActivityBy = ctx.routine ? 'routine' : 'sidekick';
  let result: ToolResult | null = null;
  if (outcome.kind === 'plan' && 'plan' in outcome) {
    if (outcome.plan.kind === 'draft') {
      if (ctx.routine) draftBy.set(outcome.plan.draft.id, 'routine');
      return;
    }
    result = planResult(outcome.plan);
  } else if (outcome.kind === 'reply' && 'text' in outcome) {
    result = { text: outcome.text, done: outcome.done };
  }
  if (!result) return;
  const e = entryForTool(tool, args, result, by, at);
  if (e) record(e, !!ctx.offRecord);
}

// --- Draft cards ---

const MESSAGE_APP: Record<string, string> = {
  whatsapp: 'WhatsApp',
  telegram: 'Telegram',
  signal: 'Signal',
  sms: 'Messages',
  auto: 'Messages',
};

/** A draft reached a result (sent, queued, failed, cancelled): its row. */
export function noteDraft(d: Draft, at = Date.now()): void {
  const app = d.kind === 'message' ? (MESSAGE_APP[d.fields.app] ?? 'Messages') : '';
  const e = entryForDraft(d, app, draftBy.get(d.id) ?? 'sidekick', at);
  if (d.status !== 'queued') draftBy.delete(d.id);
  if (e) record(e);
}

// --- Permissions ---

/** A permission asked for in the chat, and its answer. */
export function notePermission(name: string, status: 'asked' | 'done' | 'failed'): void {
  record({
    tool: 'permission',
    kind: 'permission',
    app: 'Phone',
    item: name,
    open: null,
    status,
    note:
      status === 'asked' ? 'Sidekick asked for it.' : status === 'done' ? 'Allowed.' : 'Not given.',
    by: 'sidekick',
  });
}

/**
 * An approval card was answered (approvals.ts): what was shown (the app, who it goes to, how
 * many attachments) and what the user chose. Written for every card, so the record shows what
 * was allowed and what was refused.
 */
export function noteApproval(
  r: ApprovalRequest,
  decision: 'allowed' | 'allowed-request' | 'allowed-always' | 'denied' | 'expired',
  by: ActivityBy = 'sidekick',
): void {
  const ok = decision !== 'denied' && decision !== 'expired';
  record({
    tool: 'approval',
    kind: RECORDED_TOOLS[r.tool]?.kind ?? 'phone',
    app: r.app,
    item: [r.action, r.recipients.join(', ')].filter(Boolean).join(': '),
    open: null,
    status: ok ? 'done' : 'cancelled',
    note: auditNote(r, decision),
    by,
  });
}

// --- Settings ---

let sidekickChanging = 0;
let changesSeen = 0;

/**
 * Runs a settings change Sidekick makes when asked (app-settings.ts apply): what is saved
 * meanwhile is recorded as Sidekick's. A change that saves nothing through settings or
 * switches (a list, a device, an action) is recorded here from [name] and [value].
 */
export async function bySidekick<T>(
  name: string,
  value: string,
  run: () => Promise<T>,
  ok: (r: T) => boolean,
): Promise<T> {
  sidekickChanging++;
  const before = changesSeen;
  try {
    const r = await run();
    if (ok(r) && changesSeen === before) settingRow(name, value, 'sidekick');
    return r;
  } finally {
    sidekickChanging--;
  }
}

/**
 * A setting Sidekick saves when asked, outside the app_setting tool (the voice's speed, the
 * camera's lens, the contacts source after Allow): recorded as Sidekick's, not the user's.
 */
export function asSidekick<T>(run: () => T): T {
  sidekickChanging++;
  try {
    return run();
  } finally {
    sidekickChanging--;
  }
}

function settingRow(name: string, note: string, by: ActivityBy) {
  changesSeen++;
  record({
    tool: 'app_setting',
    kind: 'setting',
    app: 'Sidekick',
    item: name,
    open: 'href:/settings',
    status: 'done',
    note,
    by,
  });
}

const who = (): ActivityBy => (sidekickChanging > 0 ? 'sidekick' : 'you');

/** Settings were saved (settings.ts): one row for each setting of the registry that changed. */
function settingsChanged(before: Settings, after: Settings) {
  // Off the record itself is not a setting change to keep, and nothing is kept while it is on.
  if (before.offTheRecord || after.offTheRecord) return;
  for (const d of REGISTRY) {
    if (d.store !== 'settings' || !d.key) continue;
    const a = before[d.key] as SettingValue | undefined;
    const b = after[d.key] as SettingValue | undefined;
    if (JSON.stringify(a ?? null) === JSON.stringify(b ?? null)) continue;
    const say = (v: SettingValue | undefined) =>
      v === null || v === undefined ? 'recommended' : formatValue(d, v);
    settingRow(d.name, `${say(a)} → ${say(b)}`, who());
  }
}

/** A Connections switch was saved (prefs.ts). */
function switchChanged(integration: string, sw: string, on: boolean) {
  const id = Object.keys(SWITCH_OF).find(
    (k) => SWITCH_OF[k].integration === integration && SWITCH_OF[k].sw === sw,
  );
  const d = id ? REGISTRY.find((x) => x.id === id) : undefined;
  settingRow(d?.name ?? `${integration}: ${sw}`, on ? 'off → on' : 'on → off', who());
}

try {
  setSettingsChangeHook(settingsChanged);
  setSwitchHook(switchChanged);
} catch {
  // A test that stands in for the settings or switches module has no hook to set.
}

// --- The activity tool ---

const kindOf = (v: unknown): ActivityKind | undefined =>
  (ACTIVITY_KINDS as readonly string[]).includes(String(v)) ? (v as ActivityKind) : undefined;

/**
 * The rows for a question about what Sidekick did, as the part of the answer prompt the model
 * answers from (activity-logic.ts activityPart). [a]: the tool's checked arguments.
 */
export async function activityData(a: Record<string, unknown>, now: Date): Promise<string> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { searchActivity } = require('@/memory/activity') as typeof import('@/memory/activity');
  const from = typeof a.from === 'number' ? a.from : undefined;
  const to = typeof a.to === 'number' ? a.to : undefined;
  const day = (t: number) =>
    new Date(t).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const span =
    from !== undefined
      ? `from ${day(from)} to ${day(Math.min(to ?? now.getTime(), now.getTime()))}`
      : '';
  const q = {
    from,
    to,
    kind: kindOf(a.kind),
    app: typeof a.app === 'string' ? a.app : undefined,
    about: typeof a.about === 'string' ? a.about : undefined,
    limit: ROWS_FOR_MODEL,
  };
  try {
    let found = await searchActivity(q);
    // No row has those words: the model gets the rows of that time and kind to read itself.
    if (!found.total && q.about) found = await searchActivity({ ...q, about: undefined });
    return activityPart(found.rows, found.total, span);
  } catch {
    return activityPart([], 0, span);
  }
}
