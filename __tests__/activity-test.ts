/**
 * The record of what Sidekick did (activity-logic.ts, activity.ts): which tools are recorded and
 * where, what a row holds, that nothing is recorded off the record, that internals never are,
 * and that the rows reach the model as they are.
 */
import {
  type ActivityEntry,
  activityPart,
  entryForDraft,
  entryForTool,
  itemOf,
  NOT_RECORDED,
  RECORDED_ELSEWHERE,
  RECORDED_TOOLS,
  rowDetail,
  rowLine,
  rowTitle,
} from '@/engine/activity-logic';
import {
  bySidekick,
  notePermission,
  noteDraft,
  noteToolResult,
  record,
  setActivitySink,
} from '@/engine/activity';
import { getSettings, resetSettingsCache, updateSettings } from '@/engine/settings';
import { TOOLS } from '@/engine/tools-logic';
import { setPrefsStore, setSwitch } from '@/integrations/prefs';
import type { Draft } from '@/integrations/types';
import { activityWhere } from '@/memory/activity';

declare const __dirname: string;

const mockKv = new Map<string, string>();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string) => void mockKv.set(k, v),
  },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));

const rows: ActivityEntry[] = [];
const settle = () => new Promise((r) => setTimeout(r, 0));
const AT = new Date(2026, 10, 29, 14, 5).getTime();

beforeEach(() => {
  rows.length = 0;
  mockKv.clear();
  resetSettingsCache();
  setPrefsStore({ get: (k) => mockKv.get(k) ?? null, set: (k, v) => void mockKv.set(k, v) });
  setActivitySink(async (e) => void rows.push(e));
});
afterAll(() => setActivitySink(null));

describe('which tools are recorded', () => {
  it('every tool that acts is recorded in one named place, or is listed with why not', () => {
    const actions = TOOLS.filter((t) => t.kind === 'action').map((t) => t.name);
    const lists = [RECORDED_TOOLS, RECORDED_ELSEWHERE, NOT_RECORDED].map((l) => Object.keys(l));
    const where = (n: string) => lists.filter((l) => l.includes(n)).length;
    expect(actions.filter((n) => where(n) !== 1)).toEqual([]);
    // No list names a tool that is gone (remember and add_contact are info-free actions too).
    const names = TOOLS.map((t) => t.name);
    expect(lists.flat().filter((n) => !names.includes(n))).toEqual([]);
  });

  it('a recorded tool names its item with its own arguments', () => {
    for (const [tool, rec] of Object.entries(RECORDED_TOOLS)) {
      const spec = TOOLS.find((t) => t.name === tool)!;
      // The alarm's time is put together from its hour, minute and half (clock-half-logic.ts).
      const own = (k: string) => k in spec.args || (tool === 'alarm' && k === 'time');
      expect(rec.item.filter((k) => !own(k))).toEqual([]);
    }
    expect(itemOf('alarm', { time: '07:00', label: 'gym' })).toBe('07:00, gym');
    expect(itemOf('phone_setting', { setting: 'torch', on: true })).toBe('torch, on yes');
  });

  it('internals are never recorded: the model, the chat and compaction do not write rows', () => {
    const fs = jest.requireActual<{ readFileSync: (p: string, e: string) => string }>('fs');
    for (const f of [
      'llm.ts',
      'conversation.ts',
      'llm-queue.ts',
      'model-updates.ts',
      'downloads.ts',
    ])
      expect(fs.readFileSync(`${__dirname}/../src/engine/${f}`, 'utf8')).not.toMatch(
        /from '\.\/activity'/,
      );
  });
});

describe('a row', () => {
  it('for a tool that acted at once: done, or failed with why', () => {
    const ok = entryForTool(
      'alarm',
      { time: '07:00' },
      { text: 'Alarm set for 07:00 in your Clock app.', done: true, open: 'clock:alarms' },
      'sidekick',
      AT,
    );
    expect(ok).toEqual({
      at: AT,
      tool: 'alarm',
      kind: 'alarm',
      app: 'Clock',
      item: '07:00',
      open: 'clock:alarms',
      status: 'done',
      note: 'Alarm set for 07:00 in your Clock app.',
      by: 'sidekick',
    });
    const no = entryForTool(
      'alarm',
      { time: '07:00' },
      { text: 'Your phone has no alarm app I can use.', done: false },
      'sidekick',
      AT,
    );
    expect(no).toMatchObject({ status: 'failed', note: 'Your phone has no alarm app I can use.' });
  });

  it('is not written for an answer, a question back or a permission to allow first', () => {
    expect(entryForTool('alarm', {}, { text: 'What time?' }, 'sidekick', AT)).toBeNull();
    // A tool that only answers.
    expect(
      entryForTool('calendar', {}, { text: 'Nothing on.', done: true }, 'sidekick', AT),
    ).toBeNull();
  });

  const draft = (over: Partial<Draft>): Draft =>
    ({
      id: 'd1',
      kind: 'message',
      title: 'Message to Sam',
      integration: 'messages',
      status: 'sent',
      at: AT,
      fields: { name: 'Sam', to: '07700900123', text: 'Running late', app: 'whatsapp' },
      ...over,
    }) as Draft;

  it('for a draft card: sent, waiting, failed, or cancelled by the user', () => {
    expect(
      entryForDraft(
        draft({
          note: 'Opened WhatsApp: tap Send there',
          link: { label: 'Open', open: 'whatsapp:07700900123' },
        }),
        'WhatsApp',
        'sidekick',
        AT,
      ),
    ).toMatchObject({
      tool: 'message',
      kind: 'message',
      app: 'WhatsApp',
      item: 'Sam: Running late',
      open: 'whatsapp:07700900123',
      status: 'done',
    });
    expect(entryForDraft(draft({ status: 'cancelled' }), 'WhatsApp', 'sidekick', AT)).toMatchObject(
      {
        status: 'cancelled',
      },
    );
    expect(
      entryForDraft(draft({ status: 'queued', note: 'Sends at 18:00' }), 'x', 'sidekick', AT),
    ).toMatchObject({
      status: 'waiting',
    });
    expect(
      entryForDraft(draft({ status: 'failed', note: 'No number for Sam' }), 'x', 'sidekick', AT),
    ).toMatchObject({
      status: 'failed',
      note: 'No number for Sam',
    });
    // Still waiting for Send: nothing has happened yet.
    expect(entryForDraft(draft({ status: 'draft' }), 'x', 'sidekick', AT)).toBeNull();
    const ev = draft({
      kind: 'event',
      fields: {
        title: 'Dentist',
        start: AT,
        end: AT + 3600e3,
        allDay: false,
        location: '',
        eventId: '42',
      },
    } as Partial<Draft>);
    expect(entryForDraft(ev, '', 'sidekick', AT)).toMatchObject({
      tool: 'move_event',
      kind: 'calendar',
      app: 'Calendar',
      item: 'Dentist',
      open: 'event:42',
    });
  });

  it('reads as one line for the model and two for the page', () => {
    const e: ActivityEntry = {
      at: AT,
      tool: 'delete_event',
      kind: 'calendar',
      app: 'Calendar',
      item: 'Dentist',
      open: null,
      status: 'done',
      note: 'Deleted after you confirmed.',
      by: 'sidekick',
    };
    expect(rowLine(e)).toMatch(
      /^- .+ \| delete event \| Calendar \| Dentist \| by Sidekick \| done: Deleted after you confirmed\.$/,
    );
    expect(rowTitle(e)).toBe('Calendar: Dentist');
    expect(rowDetail({ ...e, status: 'failed', note: 'No calendar.', by: 'routine' })).toBe(
      'Failed. No calendar. · by a routine',
    );
  });
});

describe('writing', () => {
  it('a tool result is recorded once, with who did it', async () => {
    const plan = { kind: 'reply' as const, text: 'Torch on.', done: true };
    noteToolResult('phone_setting', { setting: 'torch', on: true }, { kind: 'plan', plan }, {}, AT);
    noteToolResult(
      'phone_setting',
      { setting: 'torch' },
      { kind: 'plan', plan },
      { routine: true },
      AT,
    );
    await settle();
    expect(rows.map((r) => [r.tool, r.app, r.status, r.by])).toEqual([
      ['phone_setting', 'Phone settings', 'done', 'sidekick'],
      ['phone_setting', 'Phone settings', 'done', 'routine'],
    ]);
  });

  it('nothing is recorded off the record', async () => {
    const plan = { kind: 'reply' as const, text: 'Torch on.', done: true };
    noteToolResult(
      'phone_setting',
      { setting: 'torch' },
      { kind: 'plan', plan },
      { offRecord: true },
      AT,
    );
    updateSettings({ offTheRecord: true });
    noteToolResult('phone_setting', { setting: 'torch' }, { kind: 'plan', plan }, {}, AT);
    notePermission('Calendar permission', 'asked');
    record({
      tool: 'reminder',
      kind: 'reminder',
      app: 'Sidekick',
      item: 'x',
      open: null,
      status: 'done',
      note: '',
      by: 'sidekick',
    });
    updateSettings({ webLookup: !getSettings().webLookup });
    await settle();
    expect(rows).toEqual([]);
    updateSettings({ offTheRecord: false });
    await settle();
    expect(rows).toEqual([]);
  });

  it('a draft a routine made says so when it is sent', async () => {
    const d = {
      id: 'd9',
      kind: 'call',
      title: 'Call Jo',
      integration: 'calls',
      status: 'draft',
      at: AT,
      fields: { name: 'Jo', to: '0123' },
    } as Draft;
    noteToolResult(
      'call',
      { to: 'Jo' },
      { kind: 'plan', plan: { kind: 'draft', draft: d } },
      { routine: true },
      AT,
    );
    await settle();
    expect(rows).toEqual([]);
    noteDraft({ ...d, status: 'sent', note: 'Calling' } as Draft, AT);
    await settle();
    expect(rows).toMatchObject([
      { tool: 'call', app: 'Phone', item: 'Jo', status: 'done', by: 'routine' },
    ]);
  });

  it('a permission: asked, then allowed or not given', async () => {
    notePermission('Calendar permission', 'asked');
    notePermission('Calendar permission', 'done');
    notePermission('Contacts permission', 'failed');
    await settle();
    expect(rows.map((r) => [r.kind, r.item, r.status, r.note])).toEqual([
      ['permission', 'Calendar permission', 'asked', 'Sidekick asked for it.'],
      ['permission', 'Calendar permission', 'done', 'Allowed.'],
      ['permission', 'Contacts permission', 'failed', 'Not given.'],
    ]);
  });

  it('a setting: who changed it, the user in Settings or Sidekick when asked', async () => {
    updateSettings({ webLookup: true });
    await bySidekick(
      'Online lookup',
      'Set to off.',
      async () => {
        updateSettings({ webLookup: false });
        return null;
      },
      (why) => why === null,
    );
    setSwitch('calendar', 'write', false);
    await settle();
    expect(rows.map((r) => [r.kind, r.app, r.note, r.by])).toEqual([
      ['setting', 'Sidekick', 'off → on', 'you'],
      ['setting', 'Sidekick', 'on → off', 'sidekick'],
      ['setting', 'Sidekick', 'on → off', 'you'],
    ]);
    expect(rows[0].item).toMatch(/online/i);
    expect(rows[2].item).toMatch(/^Calendar: /);
  });

  it('bookkeeping fields are not settings and are not recorded', async () => {
    updateSettings({ lastBriefingAt: 5, measuredTokPerSec: 12 });
    await settle();
    expect(rows).toEqual([]);
  });

  it('a change Sidekick makes that saves no setting (a list, an action) is still one row', async () => {
    await bySidekick(
      'News feeds',
      'Added a feed.',
      async () => null,
      (why) => why === null,
    );
    await bySidekick(
      'App lock',
      'Set to on.',
      async () => 'not confirmed',
      (why) => why === null,
    );
    await settle();
    expect(rows.map((r) => [r.item, r.note, r.by])).toEqual([
      ['News feeds', 'Added a feed.', 'sidekick'],
    ]);
  });
});

describe('reading', () => {
  it('searches by time, kind, app and item', () => {
    expect(activityWhere({})).toEqual({ sql: '', params: [] });
    const w = activityWhere({ from: 1, to: 9, kind: 'calendar', app: 'Cal', about: '50%' });
    expect(w.sql).toBe(
      "WHERE at >= ? AND at < ? AND kind = ? AND app LIKE ? ESCAPE '\\' AND (item LIKE ? ESCAPE '\\' OR note LIKE ? ESCAPE '\\')",
    );
    expect(w.params).toEqual([1, 9, 'calendar', '%Cal%', '%50\\%%', '%50\\%%']);
  });

  it('the model gets the rows as they are, and is told when there are none', () => {
    const e: ActivityEntry = {
      at: AT,
      tool: 'event',
      kind: 'calendar',
      app: 'Calendar',
      item: 'Dentist',
      open: 'event:1',
      status: 'done',
      note: 'Added to Personal.',
      by: 'sidekick',
    };
    const part = activityPart([e, { ...e, item: 'Lunch' }], 5, 'from Mon 23 Nov to Sun 29 Nov');
    expect(part.split('\n').filter((l) => l.startsWith('- '))).toHaveLength(2);
    expect(part).toMatch(/from Mon 23 Nov to Sun 29 Nov/);
    expect(part).toMatch(/\(3 older rows not shown\)/);
    expect(part).toMatch(/Answer the question from these rows only/);
    expect(activityPart([], 0)).toMatch(/\(no rows\)/);
  });
});
