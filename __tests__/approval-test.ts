/**
 * The approval gate: every catalog tool declares a risk; send and delete always ask (the setting
 * never turns that off); the card shows exactly what is sent; only a tap decides; every answer
 * is in the record of what Sidekick did.
 */
import {
  ALWAYS_CONFIRM,
  cardActions,
  cardLines,
  confirmedMode,
  gateFor,
  mustAsk,
  requestFor,
  RISKS,
  riskOf,
  sameAsApproved,
  TOOL_RISK,
} from '@/engine/approval-logic';
import { TOOLS } from '@/engine/tools-logic';

const on = { askBeforeApps: true, grantedForRequest: false, routine: false };
const off = { ...on, askBeforeApps: false };
let mockAsk = true;
let mockGrants: string[] = [];
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({
    askBeforeApps: mockAsk,
    offTheRecord: false,
    alwaysAllowReads: mockGrants,
  }),
  updateSettings: (p: { alwaysAllowReads?: string[] }) => {
    if (p.alwaysAllowReads) mockGrants = p.alwaysAllowReads;
  },
  setSettingsChangeHook: () => {},
}));
jest.mock('@/integrations/prefs', () => ({ setSwitchHook: () => {} }));

/* eslint-disable @typescript-eslint/no-require-imports */
const approvals = () => require('@/engine/approvals') as typeof import('@/engine/approvals');
const { notices } = require('@/engine/notices') as typeof import('@/engine/notices');
const { setActivitySink } = require('@/engine/activity') as typeof import('@/engine/activity');
const { rememberFound } = require('@/engine/found-item') as typeof import('@/engine/found-item');
/* eslint-enable @typescript-eslint/no-require-imports */

const rows: { tool: string; status: string; note: string; item: string }[] = [];
beforeEach(() => {
  mockAsk = true;
  mockGrants = [];
  rows.length = 0;
  setActivitySink(async (e) => void rows.push(e));
  for (const n of [...notices.all]) notices.dismiss(n.key);
  approvals().endApprovalRequest();
  rememberFound(null);
});
afterAll(() => setActivitySink(null));

const flush = () => new Promise((r) => setTimeout(r, 0));
const card = () => notices.all.find((n) => n.approval);
const tap = async (id: string, key = card()!.key) => {
  // The card's button works after its short delay (send and delete): wait it out.
  const n = notices.all.find((x) => x.key === key)!;
  return notices.act(key, id, (n.armAt ?? 0) + 1);
};

describe('every tool declares a risk', () => {
  it('each catalog tool has one (its spec or the table)', () => {
    const missing = TOOLS.filter((t) => !TOOL_RISK[t.name] && !t.risk).map((t) => t.name);
    expect(missing).toEqual([]);
  });
  it('the table names only catalog tools, with real risks', () => {
    const names = new Set(TOOLS.map((t) => t.name));
    expect(Object.keys(TOOL_RISK).filter((n) => !names.has(n))).toEqual([]);
    for (const r of Object.values(TOOL_RISK)) {
      expect(RISKS).toContain(r.risk);
      for (const v of Object.values(r.by?.values ?? {}))
        if (v.risk) expect(RISKS).toContain(v.risk);
    }
  });
  it('a tool nobody declared is treated as one that sends', () => {
    expect(riskOf('brand_new_tool')).toMatchObject({ risk: 'send' });
    expect(
      gateFor(riskOf('brand_new_tool'), {
        askBeforeApps: false,
        grantedForRequest: true,
        routine: false,
      }),
    ).toBe('ask');
  });
  it('a tool that names no app and sends or deletes shows its own card', () => {
    for (const [n, r] of Object.entries(TOOL_RISK))
      if ((r.risk === 'send' || r.risk === 'delete') && !r.app)
        expect([n, r.own]).toEqual([n, true]);
  });
  it('a send or delete tool without its own card asks (sharing a found file)', () => {
    const share = riskOf('file_action', { do: 'share' });
    expect(share).toMatchObject({ risk: 'send', app: 'Share sheet' });
    expect(share.own).toBeFalsy();
    expect(riskOf('file_action', { do: 'delete' })).toMatchObject({ risk: 'delete', own: true });
  });
});

// Audit (blind round, 14 Dec): every call that sends, deletes, creates or changes something kept
// is asked about before it runs. A tool that only switches something on the phone itself, which
// the person watches happen and flips back, is listed here with why; a new tool is in neither
// place until someone decides.
const DEVICE_ONLY = new Set([
  'make_picture', // a picture drawn on the phone
  'edit_photo', // a copy of the photo sent
  'save_as', // a file made from what the person asked for
  'name_voice',
  'name_place',
  'look',
  'look_now',
  'stop_watching',
  'camera',
  'camera_setting',
  'find_phone',
  'speech_speed',
  'reading', // the chat's own reading aloud: pause, next, stop
  'listening',
  'app_setting', // its own settings page asks for the Approve tap
  'translate',
  'interpreter',
  'repeat',
  'new_chat',
  'scan',
  'remember', // the person's own statement, undone by saying so
  'receipt_rows', // waits on a card showing the rows
  'screen_text',
  'missed',
  'phone_setting',
  'timer', // a countdown the person watches start and cancels
]);

describe('every tool that changes something asks first', () => {
  const choices = (t: (typeof TOOLS)[number]): Record<string, unknown>[] => {
    const by = TOOL_RISK[t.name]?.by;
    if (!by) return [{}];
    const named = Object.keys(by.values).map((v) => ({ [by.arg]: v }));
    return t.args[by.arg]?.required ? named : [{}, ...named];
  };
  it('send, delete, create and change are a card, a proposal or the setting for other apps', () => {
    const loose: string[] = [];
    for (const t of TOOLS) {
      if (t.kind === 'info' || t.kind === 'answer' || DEVICE_ONLY.has(t.name)) continue;
      for (const args of choices(t)) {
        const r = riskOf(t.name, args, t.risk);
        if (r.risk === 'read') continue;
        const asks = r.own || mustAsk(r) || (r.app !== null && gateFor(r, on) === 'ask');
        if (!asks) loose.push(`${t.name} ${JSON.stringify(args)}`);
      }
    }
    expect(loose).toEqual([]);
  });
  it('a reminder, an alarm, a watch, a note and a contact are proposed with the setting off too', () => {
    for (const [tool, args] of [
      ['reminder', { what: 'call Jo' }],
      ['alarm', { do: 'set', time: '07:00' }],
      ['watch', { thing: 'a dog' }],
      ['note', { do: 'new' }],
      ['add_contact', { name: 'Jo' }],
      ['todo_list', { do: 'done' }],
      ['todo_list', { do: 'change' }],
    ] as const) {
      const r = riskOf(tool, args, TOOLS.find((t) => t.name === tool)?.risk);
      expect([tool, gateFor(r, { ...off, grantedForRequest: false })]).toEqual([tool, 'ask']);
      expect(gateFor(r, { ...off, routine: true })).toBe('run');
    }
  });
  it('reading and a delete card are not asked twice', () => {
    expect(gateFor(riskOf('todo_list', { do: 'show' }), off)).toBe('run');
    expect(gateFor(riskOf('todo_list', { do: 'add' }), off)).toBe('ask');
    expect(gateFor(riskOf('note', { do: 'find' }), off)).toBe('run');
    expect(gateFor(riskOf('alarm', { do: 'next' }), off)).toBe('run');
    expect(gateFor(riskOf('routine', { do: 'add' }), off)).toBe('run');
  });
  it('a proposal card says what it will do, with an OK and a Cancel and nothing in between', () => {
    const req = requestFor('reminder', { what: 'call Jo', when: 'tomorrow at 9' });
    expect(req.propose).toBe(true);
    expect(cardLines(req)[0]).toBe('Set a reminder in Sidekick');
    expect(cardLines(req).join('\n')).toContain('call Jo');
    expect(cardActions(req).map((a) => a.label)).toEqual(['OK', 'Cancel']);
  });
  it('an event is never added at once: a countdown at the soonest', () => {
    expect(confirmedMode('event', 'instant', false)).toBe('countdown');
    expect(confirmedMode('event', 'instant', true)).toBe('ask');
  });
});

describe('the decision is made from the risk', () => {
  const read = riskOf('calendar');
  const share = riskOf('file_action', { do: 'share' });
  const del = { risk: 'delete', app: 'Files' } as const;

  it('reading another app asks while the setting is on, and not when it is off', () => {
    expect(gateFor(read, on)).toBe('ask');
    expect(gateFor(read, off)).toBe('run');
  });
  it('allow for this request skips the repeats of reads, not sends', () => {
    expect(gateFor(read, { ...on, grantedForRequest: true })).toBe('run');
    expect(gateFor(share, { ...on, grantedForRequest: true })).toBe('ask');
    expect(gateFor(del, { ...on, grantedForRequest: true })).toBe('ask');
  });
  it('sending, sharing and deleting always ask, with the setting off too', () => {
    expect(ALWAYS_CONFIRM).toEqual(['send', 'delete']);
    expect(gateFor(share, off)).toBe('ask');
    expect(gateFor(del, off)).toBe('ask');
  });
  it('a routine can never send or delete, and its reads need no card', () => {
    expect(gateFor(share, { ...on, routine: true })).toBe('refuse');
    expect(gateFor(del, { ...off, routine: true })).toBe('refuse');
    expect(gateFor(read, { ...on, routine: true })).toBe('run');
  });
  it('Sidekick’s own things (no target app) never ask', () => {
    expect(gateFor(riskOf('calculate'), on)).toBe('run');
    expect(gateFor(riskOf('memory_search'), on)).toBe('run');
  });
  it('a tool with its own confirmation card is not asked twice', () => {
    expect(gateFor(riskOf('message'), on)).toBe('run');
    expect(gateFor(riskOf('delete_event'), off)).toBe('run');
  });
  it('a message, email or call is never sent by a timer; an event waits while the setting is on', () => {
    for (const k of ['message', 'email', 'call'] as const)
      for (const m of ['countdown', 'instant', 'ask'] as const)
        expect(confirmedMode(k, m, false)).toBe('ask');
    expect(confirmedMode('event', 'countdown', true)).toBe('ask');
    expect(confirmedMode('event', 'countdown', false)).toBe('countdown');
  });
});

describe('the card', () => {
  const req = requestFor(
    'file_action',
    { do: 'share' },
    {
      action: 'Share the photo “beach.jpg”',
      content: 'You choose who gets it in the share sheet.',
      attachments: [{ uri: 'file:///p/beach.jpg', name: 'beach.jpg', kind: 'image' }],
    },
  );
  it('names the app, the recipients, the exact text and every attachment', () => {
    const m = requestFor('message', { to: 'Sam', text: 'Running late, 10 minutes' });
    const lines = cardLines(m).join('\n');
    expect(m).toMatchObject({
      risk: 'send',
      recipients: ['Sam'],
      content: 'Running late, 10 minutes',
      app: 'Messages',
    });
    expect(lines).toContain('To: Sam');
    expect(lines).toContain('Running late, 10 minutes');
    expect(cardLines(req).join('\n')).toContain('beach.jpg');
  });
  it('offers "this request" only for what is not always confirmed', () => {
    expect(cardActions({ risk: 'app' }).map((a) => a.id)).toEqual(['allow', 'request', 'deny']);
    expect(cardActions({ risk: 'send' }).map((a) => a.id)).toEqual(['allow', 'deny']);
    expect(cardActions({ risk: 'delete' }).map((a) => a.id)).toEqual(['allow', 'deny']);
  });
  it('offers "Always allow for this" for a read only', () => {
    expect(cardActions({ risk: 'read' }).map((a) => a.id)).toEqual([
      'allow',
      'request',
      'always',
      'deny',
    ]);
    for (const risk of ['device', 'app', 'send', 'delete'] as const)
      expect(cardActions({ risk }).map((a) => a.id)).not.toContain('always');
    expect(cardActions({ risk: 'read', propose: true }).map((a) => a.id)).toEqual([
      'allow',
      'deny',
    ]);
  });
  it('an always-allowed read runs; a send or a change never does', () => {
    const read = riskOf('calls');
    expect(gateFor(read, on)).toBe('ask');
    expect(gateFor(read, { ...on, alwaysAllowed: true })).toBe('run');
    expect(gateFor(riskOf('lens_search'), { ...on, alwaysAllowed: true })).toBe('ask');
    expect(gateFor(riskOf('reminder'), { ...on, alwaysAllowed: true })).toBe('ask');
  });
});

describe('Always allow for this', () => {
  const ask = async () => {
    const p = approvals().gateTool('calls', {}, {});
    await flush();
    return p;
  };
  it('asks once, saves the grant per tool, and does not ask again', async () => {
    const p = approvals().gateTool('calls', {}, {});
    await flush();
    expect(card()!.actions!.map((a) => a.id)).toContain('always');
    await tap('always');
    expect(await p).toMatchObject({ ok: true });
    expect(mockGrants).toEqual(['calls']);
    expect(rows.find((r) => r.tool === 'approval')!.note).toContain('always allowed');
    expect(await ask()).toMatchObject({ ok: true, request: null });
    expect(card()).toBeUndefined();
    // Another data source still asks.
    const q = approvals().gateTool('read_messages', {}, {});
    await flush();
    expect(card()).toBeTruthy();
    await tap('deny');
    await q;
  });
  it('a revoked grant asks again', async () => {
    mockGrants = ['calls'];
    expect(await ask()).toMatchObject({ ok: true, request: null });
    mockGrants = [];
    const p = approvals().gateTool('calls', {}, {});
    await flush();
    expect(card()).toBeTruthy();
    await tap('deny');
    await p;
  });
  it('a send still asks every time even if its tool name is in the list', async () => {
    mockGrants = ['lens_search'];
    const p = approvals().gateTool('lens_search', {}, {});
    await flush();
    expect(card()).toBeTruthy();
    expect(card()!.actions!.map((a) => a.id)).not.toContain('always');
    await tap('deny');
    await p;
  });
});

describe('the gate in use', () => {
  it('shares only after the user taps, even with the setting off', async () => {
    mockAsk = false;
    rememberFound({
      kind: 'photo',
      name: 'beach.jpg',
      ref: 'file:///p/beach.jpg',
      library: false,
      at: Date.now(),
    } as never);
    const p = approvals().gateTool('file_action', { do: 'share' }, {});
    await flush();
    const c = card()!;
    expect(c.approval).toMatchObject({
      risk: 'send',
      attachments: [{ uri: 'file:///p/beach.jpg', name: 'beach.jpg', kind: 'image' }],
    });
    // Not armed yet: a stray tap does nothing.
    expect(notices.act(c.key, 'allow', Date.now())).toBe(false);
    expect(await tap('allow')).toBe(true);
    expect(await p).toMatchObject({ ok: true });
    expect(rows.map((r) => r.tool)).toContain('approval');
    expect(rows.find((r) => r.tool === 'approval')).toMatchObject({ status: 'done' });
  });
  it('a snooze of every notification waits for a tap, with the setting off and after "Allow for this request"', async () => {
    mockAsk = false;
    // One app's: no card with the setting off.
    expect(
      await approvals().gateTool('missed', { do: 'snooze', from: 'Chatter', minutes: 30 }, {}),
    ).toMatchObject({ ok: true, request: null });
    expect(card()).toBeUndefined();
    mockAsk = true;
    // An earlier card of this request allowed "for this request".
    const read = approvals().gateTool('calls', {}, {});
    await flush();
    await tap('request');
    await read;
    const p = approvals().gateTool('missed', { do: 'snooze', minutes: 30 }, {});
    await flush();
    const c = card()!;
    expect(c.text).toContain('Snooze all notifications in Notifications');
    expect(c.text).toContain('from every app');
    expect(c.text).toContain('for 30 minutes');
    expect(c.actions!.map((a) => a.label)).toEqual(['OK', 'Cancel']);
    await tap('deny');
    expect(await p).toMatchObject({ ok: false });
    // And allowed only by the tap.
    const again = approvals().gateTool('missed', { do: 'clear' }, {});
    await flush();
    expect(card()!.text).toContain('Clear all notifications');
    await tap('allow');
    expect(await again).toMatchObject({ ok: true });
  });
  it('names Apple Home or the Home Assistant box on the smart home card', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const hk = require('@/integrations/homekit') as typeof import('@/integrations/homekit');
    mockAsk = true;
    hk.setHomeKitNative({ homeKitList: async () => '{}' });
    const p = approvals().gateTool('smart_home', { do: 'on', value: '' }, {});
    await flush();
    expect(card()!.approval).toMatchObject({ app: 'Apple Home', risk: 'app' });
    await tap('deny');
    expect(await p).toMatchObject({ ok: false });
    hk.setHomeKitNative(null);
  });
  it('says a card is waiting for a tap while it is up, and not once it is answered', async () => {
    // The answer's stall clock pauses while this is true (answer-watch.ts): a tool call that
    // waited on a card ended as "that took too long on this phone" (Pixel 5, 7 Dec 2026).
    expect(approvals().approvalWaiting()).toBe(false);
    const p = approvals().gateTool('smart_home', { do: 'on', value: '' }, {});
    await flush();
    expect(card()).toBeTruthy();
    expect(approvals().approvalWaiting()).toBe(true);
    await tap('deny');
    await p;
    expect(approvals().approvalWaiting()).toBe(false);
  });
  it('a reminder is a proposal: nothing runs until OK, with the setting off too', async () => {
    mockAsk = false;
    const p = approvals().gateTool('reminder', { what: 'call Jo', when: 'tomorrow at 9' }, {});
    await flush();
    expect(card()!.approval).toMatchObject({ tool: 'reminder', propose: true });
    expect(card()!.actions?.map((a) => a.label)).toEqual(['OK', 'Cancel']);
    expect(await tap('allow')).toBe(true);
    expect(await p).toMatchObject({ ok: true });
  });
  it('a declined proposal is not done', async () => {
    const p = approvals().gateTool('alarm', { do: 'set', time: '07:00' }, {});
    await flush();
    await tap('deny');
    expect(await p).toMatchObject({ ok: false, text: 'Okay, I didn’t do that.' });
  });
  it('a routine run and an allowed request go through a proposal', async () => {
    expect(await approvals().gateTool('reminder', { what: 'x' }, { routine: true })).toMatchObject({
      ok: true,
    });
    expect(card()).toBeFalsy();
  });
  it('directions to another person’s home wait for a tap, with a caution', async () => {
    const p = approvals().confirmHome('Sam', '12 Elm Road');
    await flush();
    const c = card()!;
    expect(c.approval).toMatchObject({ tool: 'navigate', propose: true, app: 'Maps' });
    expect(c.text).toContain('another person’s home');
    await tap('allow');
    expect(await p).toBe(true);
    const q = approvals().confirmHome('Sam', '12 Elm Road');
    await flush();
    await tap('deny');
    expect(await q).toBe(false);
  });
  it('a card taken away without a tap stops the waiting too', async () => {
    const p = approvals().gateTool('smart_home', { do: 'on', value: '' }, {});
    await flush();
    expect(approvals().approvalWaiting()).toBe(true);
    notices.dismiss(card()!.key);
    expect(await p).toMatchObject({ ok: false });
    expect(approvals().approvalWaiting()).toBe(false);
  });
  it('Cancel stops it and is recorded', async () => {
    const p = approvals().gateTool('file_action', { do: 'share' }, {});
    await flush();
    await tap('deny');
    expect(await p).toMatchObject({ ok: false });
    expect(rows.find((r) => r.tool === 'approval')).toMatchObject({ status: 'cancelled' });
  });
  it('a card taken away without a tap is a no', async () => {
    const p = approvals().gateTool('calendar', { when: 'today' }, {});
    await flush();
    notices.dismiss(card()!.key);
    expect(await p).toMatchObject({ ok: false });
  });
  it('allow for this request lets the other reads of the request through, not a send', async () => {
    approvals().beginApprovalRequest();
    const first = approvals().gateTool('calendar', {}, {});
    await flush();
    await tap('request');
    expect(await first).toMatchObject({ ok: true });
    expect(await approvals().gateTool('texts', {}, {})).toMatchObject({ ok: true });
    expect(notices.all.filter((n) => n.approval)).toHaveLength(0);
    const send = approvals().gateTool('file_action', { do: 'share' }, {});
    await flush();
    expect(card()).toBeTruthy();
    notices.dismiss(card()!.key);
    await send;
    // The next request starts over.
    approvals().beginApprovalRequest();
    const again = approvals().gateTool('calendar', {}, {});
    await flush();
    expect(card()).toBeTruthy();
    notices.dismiss(card()!.key);
    await again;
  });
  it('a routine’s read runs, its share is refused with no card', async () => {
    expect(await approvals().gateTool('calendar', {}, { routine: true })).toMatchObject({
      ok: true,
    });
    expect(
      await approvals().gateTool('file_action', { do: 'share' }, { routine: true }),
    ).toMatchObject({ ok: false });
    expect(card()).toBeUndefined();
  });
  it('with the setting off, a read runs with no card', async () => {
    mockAsk = false;
    expect(await approvals().gateTool('calendar', {}, {})).toMatchObject({ ok: true });
    expect(card()).toBeUndefined();
  });
});

describe('what is sent is what the card showed', () => {
  const att = { uri: 'file:///p/a.jpg', name: 'a.jpg', kind: 'image' as const };
  it('send gets exactly the recipients, text and attachments of the card', async () => {
    approvals().beginApprovalRequest([att.uri]);
    const req = requestFor(
      'share_photo',
      { to: 'Sam', text: 'Look' },
      { attachments: [att] },
      { risk: 'send', app: 'WhatsApp' },
    );
    const sent: unknown[] = [];
    const p = approvals().withApproval(req, async (a) => void sent.push(a));
    await flush();
    const shown = card()!.approval!;
    expect(shown.recipients).toEqual(['Sam']);
    expect(shown.content).toBe('Look');
    expect(shown.attachments).toEqual([att]);
    await tap('allow');
    await p;
    expect(sent).toEqual([
      { recipients: shown.recipients, content: shown.content, attachments: shown.attachments },
    ]);
  });
  it('an attachment the user did not name is never sent', async () => {
    approvals().beginApprovalRequest([]);
    const req = requestFor(
      'share_photo',
      { to: 'Sam' },
      { attachments: [att] },
      { risk: 'send', app: 'WhatsApp' },
    );
    const send = jest.fn();
    expect(await approvals().withApproval(req, send)).toEqual({ ok: false, reason: 'not-named' });
    expect(send).not.toHaveBeenCalled();
    expect(card()).toBeUndefined();
  });
  it('nothing is sent when the card is cancelled, or from a routine', async () => {
    approvals().beginApprovalRequest([att.uri]);
    const req = requestFor(
      'share_photo',
      { to: 'Sam' },
      { attachments: [att] },
      { risk: 'send', app: 'WhatsApp' },
    );
    const send = jest.fn();
    const p = approvals().withApproval(req, send);
    await flush();
    await tap('deny');
    expect(await p).toMatchObject({ ok: false });
    expect(await approvals().withApproval(req, send, { routine: true })).toMatchObject({
      ok: false,
    });
    expect(send).not.toHaveBeenCalled();
  });
  it('a payload that differs from the card is not the approved one', () => {
    const req = requestFor('message', { to: 'Sam', text: 'Hi' });
    expect(sameAsApproved(req, { recipients: ['Sam'], content: 'Hi', attachments: [] })).toBe(true);
    expect(
      sameAsApproved(req, { recipients: ['Sam', 'Ann'], content: 'Hi', attachments: [] }),
    ).toBe(false);
    expect(sameAsApproved(req, { recipients: ['Sam'], content: 'Hi', attachments: [att] })).toBe(
      false,
    );
    expect(sameAsApproved(req, { recipients: ['Sam'], content: 'Hi!', attachments: [] })).toBe(
      false,
    );
  });
});

describe('a draft card shows what runAction sends', () => {
  it('the recipient number and the words on the card are the message that goes', async () => {
    jest.resetModules();
    const sendMessage = jest.fn(async () => ({ note: 'Sent' }));
    jest.doMock('@/integrations/messages', () => ({
      ...jest.requireActual('@/integrations/messages'),
      sendMessage,
    }));
    jest.doMock('@/engine/llm', () => ({ askLlm: jest.fn() }));
    jest.doMock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
    jest.doMock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
    jest.doMock('@/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
    jest.doMock('@/integrations/native', () => ({
      integrationsNative: () => null,
      messageThreads: () => [],
      nowPlaying: () => null,
    }));
    jest.doMock('@/memory/outbox', () => ({ enqueue: jest.fn(), remove: jest.fn(async () => {}) }));
    /* eslint-disable @typescript-eslint/no-require-imports */
    const { drafts, runAction } = require('@/engine/actions') as typeof import('@/engine/actions');
    const { requestForDraft } =
      require('@/engine/approval-logic') as typeof import('@/engine/approval-logic');
    /* eslint-enable @typescript-eslint/no-require-imports */
    const d = {
      id: 'd1',
      kind: 'message',
      title: 'Message to Sam',
      fields: { name: 'Sam', to: '+440000', text: 'Running late', app: 'sms' },
      integration: 'messages',
      status: 'draft',
      at: 0,
    } as import('@/integrations/types').Draft;
    drafts.put(d);
    const card = requestForDraft(d);
    await runAction('d1');
    expect(sendMessage).toHaveBeenCalledTimes(1);
    const sent = (sendMessage.mock.calls[0] as unknown[])[0] as {
      name: string;
      to: string;
      text: string;
    };
    expect(card.recipients).toEqual([`${sent.name} (${sent.to})`]);
    expect(card.content).toBe(sent.text);
    expect(card).toMatchObject({ risk: 'send' });
  });
});
