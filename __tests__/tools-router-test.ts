/** Tool calls: how the model's arguments are checked, and what each tool does with them. */
import { planIntent, planTelephony, readCalendar } from '@/engine/actions';
import { resolveAttach } from '@/integrations/share';
import { findContacts } from '@/integrations/contacts';
import { pendingQuestions } from '@/engine/pending-question';
import {
  fillTool,
  groundedOutcome,
  locationPhrase,
  resolveTimeWithModel,
  runTool,
  settingControl,
} from '@/engine/tools';
import { NEW_CHAT_CARD, onNewChatRequest } from '@/engine/new-chat';
import { confirmHome, gateTool } from '@/engine/approvals';
import { OUTWARD_DECLINED, RECEIVED_SYSTEM } from '@/engine/outward-check';
import { notices } from '@/engine/notices';
import { listSpeakers } from '@/memory/store';
import {
  parseFillReply,
  parseRangeReply,
  parseToolReply,
  splitSharedContact,
  TOOLS,
  validateCall,
  wantsModelRange,
  withFirstArgs,
} from '@/engine/tools-logic';
import { SANDBOX_MISSING } from '@/engine/sandbox-logic';
import { forgetRanges, parseTimeRange } from '@/memory/time-range';

// jest hoists these above the imports.
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
const mockRunCode = jest.fn();
jest.mock('@/engine/sandbox', () => ({ runCode: (c: string) => mockRunCode(c) }));
jest.mock('@/engine/interpreter', () => ({ openInterpreter: jest.fn(() => 'Interpreting') }));
const mockTold = jest.fn(async (_said: string): Promise<string | null> => 'send');
jest.mock('@/engine/actions', () => ({
  saidOfDraft: (said: string) => mockTold(said),
  LEFT_WAITING: 'left waiting',
  drafts: { meantBy: () => undefined },
  planIntent: jest.fn(),
  contactNumber: jest.fn(async (n: string) => ({
    kind: 'reply',
    text: `I couldn't find a phone number for ${n} in your contacts.`,
  })),
  readCalendar: jest.fn(),
  planTelephony: jest.fn(),
  moveEventTo: jest.fn(),
  noEventNamed: jest.fn(async () => false),
  // The real one also stores the draft; here it only marks the send time.
  scheduleDraft: (plan: { kind: string; draft?: object } | null, at: number) =>
    plan?.kind === 'draft' ? { kind: 'draft', draft: { ...plan.draft, scheduledAt: at } } : plan,
}));
const mockHasNumber = jest.fn(async (_n: string) => false);
jest.mock('@/memory/sources', () => ({ hasContactNumber: (n: string) => mockHasNumber(n) }));
jest.mock('@/integrations/share', () => ({ resolveAttach: jest.fn() }));
const mockContactNames: string[] = [];
jest.mock('@/integrations/contacts', () => ({
  findContact: jest.fn(async () => null),
  findContacts: jest.fn(async () => []),
  contactNameList: async () => mockContactNames,
}));
// The approval gate is tested in approval-test.ts; here it lets every call through unless asked.
jest.mock('@/engine/approvals', () => ({
  gateTool: jest.fn(async () => ({ ok: true, request: null })),
  confirmHome: jest.fn(async () => true),
}));
const mockRemindersTool = jest.fn(async () => ({ kind: 'reply', text: 'On your list: stretch' }));
jest.mock('@/engine/reminders-tool', () => ({
  remindersTool: (...a: unknown[]) => (mockRemindersTool as (...x: unknown[]) => unknown)(...a),
}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
const mockBrief = jest.fn();
jest.mock('@/engine/brief', () => ({
  meetingBrief: (w: string, a: string, n: Date) => mockBrief(w, a, n),
}));
jest.mock('@/engine/app-settings', () => ({
  appSettingTool: jest.fn(async () => 'Tap Approve to turn on online lookup.'),
  appSettingResult: jest.fn(async () => ({ text: 'Tap Approve to turn on online lookup.' })),
}));
jest.mock('@/integrations/extras', () => ({
  runExtra: jest.fn(),
  birthdayNamedIn: jest.fn(),
  birthdayOfNamed: jest.fn(),
}));
jest.mock('@/integrations/phone-controls', () => ({ runControl: jest.fn() }));
jest.mock('@/engine/app-status', () => ({
  appStatusData: jest.fn(),
  downloadsSummary: jest.fn(async () => undefined),
}));
jest.mock('@/integrations/prefs', () => ({ isOn: jest.fn(() => true) }));
const mockPhoneRows = jest.fn();
jest.mock('@/engine/phone-rows', () => ({ phoneRows: (n: number) => mockPhoneRows(n) }));
const mockParkedMark = jest.fn();
const mockAnswerLocation = jest.fn();
jest.mock('@/engine/location', () => ({
  parkedMark: (n: Date) => mockParkedMark(n),
  answerLocation: (q: string, o: unknown) => mockAnswerLocation(q, o),
}));
jest.mock('@/memory/store', () => ({
  searchMemory: jest.fn(async () => []),
  listSpeakers: jest.fn(async () => []),
  savedFacts: jest.fn(async () => [
    { id: 1, text: 'likes tea', status: 'saved' },
    { id: 2, text: 'maybe a cat', status: 'suggested' },
  ]),
  saveFact: jest.fn(async () => {}),
  replaceFacts: jest.fn(async () => {}),
  countMoments: jest.fn(async () => 0),
}));
const mockKv: Record<string, string | null> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    countryCode: () => 'GB',
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      mockKv[k] = v;
    },
  },
}));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { support: { email: 'support@example.com' } } } },
}));
jest.mock('expo-application', () => ({
  nativeApplicationVersion: '2.0.0',
  nativeBuildVersion: '7',
}));

const NOW = new Date(2026, 10, 25, 12, 0);
const quiet = { log: () => {}, now: NOW };

/** A fake model that gives these replies in turn. */
const replies = (...r: string[]) => {
  const ask = jest.fn(
    async (_prompt: string, _system: string, _max: number) => r.shift() ?? '{"tool":"none"}',
  );
  return ask;
};

beforeEach(() => {
  jest.mocked(planIntent).mockReset();
  jest.mocked(planTelephony).mockReset();
  forgetRanges();
});

describe('checking a call', () => {
  it('reads JSON with or without fences and other key names', () => {
    expect(parseToolReply('```json\n{"tool":"timer","args":{"minutes":5}}\n```')).toEqual({
      tool: 'timer',
      args: { minutes: 5 },
    });
    expect(parseToolReply('{"name":"call","arguments":{"to":"Sam"}}')).toEqual({
      tool: 'call',
      args: { to: 'Sam' },
    });
    expect(parseToolReply('no idea')).toBeNull();
  });
  it('needs required arguments', () => {
    expect(validateCall({ tool: 'message', args: { to: 'Sam' } }).ok).toBe(false);
    expect(validateCall({ tool: 'message', args: { to: 'Sam', text: ' ' } }).ok).toBe(false);
  });
  it('turns numbers and booleans from text, and checks ranges', () => {
    expect(validateCall({ tool: 'timer', args: { minutes: '10' } })).toEqual({
      ok: true,
      args: { minutes: 10 },
    });
    expect(validateCall({ tool: 'timer', args: { minutes: 99999 } }).ok).toBe(false);
  });
  it('drops a wrong optional choice and unknown arguments, rejects unknown tools', () => {
    const v = validateCall({
      tool: 'message',
      args: { to: 'Sam', text: 'hi', app: 'pigeon', colour: 'red' },
    });
    expect(v).toEqual({ ok: true, args: { to: 'Sam', text: 'hi' } });
    expect(validateCall({ tool: 'launch_rocket', args: {} }).ok).toBe(false);
  });
});

describe('every tool call passes the approval gate', () => {
  it('the gate is asked first, with the call, and a no stops the handler', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
    jest.mocked(gateTool).mockResolvedValueOnce({ ok: false, text: 'Okay, I didn’t do that.' });
    const out = await runTool('alarm', { time: '07:00' }, 'wake me', {});
    expect(gateTool).toHaveBeenLastCalledWith('alarm', { time: '07:00' }, {}, undefined, []);
    expect(out).toEqual({ kind: 'reply', text: 'Okay, I didn’t do that.' });
    expect(planIntent).not.toHaveBeenCalled();
    await runTool('alarm', { time: '07:00' }, 'wake me', { routine: true });
    expect(gateTool).toHaveBeenLastCalledWith(
      'alarm',
      { time: '07:00' },
      { routine: true },
      undefined,
      [],
    );
  });
});

describe('running a tool', () => {
  it('turns a camera-setting call into the camera command', async () => {
    const { runParsedCommand } = jest.requireMock('@/engine/quick-commands') as {
      runParsedCommand: jest.Mock;
    };
    runParsedCommand.mockResolvedValue('Using the front camera.');
    const q = 'switch to the selfie camera and film more';
    const out = await runTool('camera_setting', { lens: 'front', frames: 'more' }, q, quiet, NOW);
    expect(out).toEqual({ kind: 'reply', text: 'Using the front camera.' });
    expect(runParsedCommand).toHaveBeenCalledWith(
      {
        type: 'cameraSetting',
        change: { frames: 'more', lens: 'front', detail: undefined },
        ask: { lens: 'front' },
      },
      q,
      null,
    );
  });
  it('fills and runs app_setting: the model names the setting by id, any wording', async () => {
    const ask = replies('{"do":"on","setting":"online_lookup"}');
    const pick = await fillTool('let it look things up on the internet', 'app_setting', {
      ask,
      now: NOW,
    });
    expect(pick).toMatchObject({
      tool: 'app_setting',
      args: { do: 'on', setting: 'online_lookup' },
    });
    const out = await runTool('app_setting', pick!.args, 'q', quiet, NOW);
    expect(out).toEqual({ kind: 'reply', text: 'Tap Approve to turn on online lookup.' });
    const { appSettingResult: appSettingTool } = jest.requireMock('@/engine/app-settings') as {
      appSettingResult: jest.Mock;
    };
    // With the request: a connection it does not name asks before it goes off.
    expect(appSettingTool).toHaveBeenCalledWith({ do: 'on', setting: 'online_lookup' }, 'q');
  });
  it('asks app_setting again when the model names a setting that does not exist', async () => {
    const ask = replies('{"setting":"internet search"}', '{"do":"get","setting":"online_lookup"}');
    const pick = await fillTool('is internet search on?', 'app_setting', { ask, now: NOW });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1][0]).toMatch(/was refused \(setting not one of/);
    expect(pick?.args).toEqual({ do: 'get', setting: 'online_lookup' });
  });
  it('asks again with the arguments one per line when the reply is keyed wrongly', async () => {
    // "Stop listening" on the emulator: {"listening": false} twice, so it was answered instead.
    const ask = replies('{"listening": false}', '{"on": false}');
    const pick = await fillTool('stop listening', 'listening', { ask, now: NOW });
    expect(pick).toMatchObject({ tool: 'listening', args: { on: false } });
    const retry = ask.mock.calls[1][0];
    expect(retry).toContain('Tool listening, to start or stop listening');
    expect(retry).toContain('\n- on: boolean, required\n');
    expect(retry).toContain('A reply was refused (on missing)');
    expect(retry).toContain('for example {"on": true}');
    expect(retry).not.toContain('listening(');
  });
  it('runs an action through the normal draft path', async () => {
    const plan = { kind: 'reply', text: 'Timer set for 5 minutes.' };
    jest.mocked(planIntent).mockResolvedValue(plan as never);
    const out = await runTool('timer', { minutes: 5 }, 'five minutes on the clock', quiet, NOW);
    expect(out).toEqual({ kind: 'plan', plan });
    expect(planIntent).toHaveBeenCalledWith({ type: 'timer', seconds: 300, label: '' }, NOW);
  });
  it('translate with talk opens the interpreter; without, it translates the text', async () => {
    const talk = { text: '', to: 'Spanish', talk: true };
    expect(await runTool('translate', talk, 'help me talk to him', quiet, NOW)).toEqual({
      kind: 'reply',
      text: 'Interpreting',
    });
    expect(await runTool('translate', { text: 'hello', to: 'Spanish' }, 'q', quiet, NOW)).toEqual({
      kind: 'translate',
      text: 'hello',
      to: 'Spanish',
    });
  });
  it('play_recording answers normally with the heard clip asked for', async () => {
    expect(await runTool('play_recording', {}, 'play me that bit again', quiet, NOW)).toEqual({
      kind: 'answer',
      recording: true,
    });
  });
  it('sends a phone search to its handler with what, type, newest and time', async () => {
    const args = { what: 'invoice from Acme', type: 'file', newest: true, from: 1, to: 2 };
    expect(await runTool('find_on_phone', args, 'my latest Acme invoice', quiet, NOW)).toEqual({
      kind: 'find',
      req: {
        what: 'invoice from Acme',
        type: 'file',
        newest: true,
        several: false,
        from: 1,
        to: 2,
      },
    });
    expect(await runTool('find_on_phone', { what: 'x', type: 'video' }, 'q', quiet, NOW)).toEqual({
      kind: 'find',
      req: { what: 'x', type: 'any', newest: false, several: false },
    });
  });
  it('sends an info tool to its own handler as canonical words', async () => {
    const out = await runTool('weather', { place: 'Leeds' }, 'umbrella needed in Leeds?', quiet);
    expect(out).toEqual({ kind: 'rules', text: "what's the weather in «Leeds»" });
  });
  it('feedback about the app is handed to the model with the facts; nothing is kept or sent', async () => {
    const out = await runTool('feedback', { text: 'the mic button is too small' }, 'q', quiet, NOW);
    expect(out).toEqual({ kind: 'answer', feedback: true });
    expect(planIntent).not.toHaveBeenCalled();
    expect(Object.keys(mockKv)).toEqual([]);
  });
  it('a question about the app, the camera now and the last photo go to the answer path', async () => {
    expect(await runTool('help', { about: 'features' }, 'what can you do?', quiet, NOW)).toEqual({
      kind: 'answer',
      about: 'both',
    });
    expect(await runTool('help', { about: 'settings' }, 'q', quiet, NOW)).toEqual({
      kind: 'answer',
      about: 'settings',
    });
    // The optional argument's name copied with its "?" from the tool's line still counts.
    expect(parseFillReply('{"about": "settings", "setting?": "speak_answers"}', 'help')).toEqual({
      tool: 'help',
      args: { about: 'settings', setting: 'speak_answers' },
    });
    expect(validateCall({ tool: 'help', args: {} })).toEqual({ ok: false, error: 'about missing' });
    expect(await runTool('help', { setting: 'online_lookup' }, 'q', quiet, NOW)).toEqual({
      kind: 'answer',
      about: 'settings',
      setting: 'online_lookup',
    });
    expect(await runTool('look', {}, 'q', quiet, NOW)).toEqual({
      kind: 'answer',
      look: {
        thing: '',
        when: '',
        earlier: false,
        during: '',
        count: false,
        show: 'photo',
        order: 'newest',
        measure: '',
      },
    });
    // What the model asked of the camera goes on as it was written.
    expect(
      await runTool('look', { thing: 'keys', earlier: true, order: 'oldest' }, 'q', quiet, NOW),
    ).toMatchObject({ kind: 'answer', look: { thing: 'keys', earlier: true, order: 'oldest' } });
    expect(await runTool('last_photo', {}, 'q', quiet, NOW)).toEqual({
      kind: 'answer',
      lastPhoto: true,
    });
  });
  it('clearing the chat posts a card with New chat; nothing is cleared until it is tapped', async () => {
    const cleared = jest.fn();
    const stop = onNewChatRequest(cleared);
    const out = await runTool('new_chat', {}, 'delete the chat', quiet, NOW);
    expect(out).toMatchObject({ kind: 'reply', text: expect.stringMatching(/Nothing saved/) });
    const card = notices.all.find((n) => n.key.startsWith('new-chat:'))!;
    expect(card.text).toBe(NEW_CHAT_CARD);
    expect(card.actions).toEqual([{ label: 'New chat', id: 'new' }]);
    expect(cleared).not.toHaveBeenCalled();
    notices.act(card.key, 'new');
    expect(cleared).toHaveBeenCalledTimes(1);
    stop();
  });

  it('remember: a fact told again replaces the one it corrects, and says what it was', async () => {
    const store = jest.requireMock('@/memory/store') as {
      savedFacts: jest.Mock;
      saveFact: jest.Mock;
      replaceFacts: jest.Mock;
    };
    store.savedFacts.mockResolvedValueOnce([
      { id: 7, text: 'The bins go out on Monday', status: 'saved' },
      { id: 8, text: 'I like oat milk', status: 'saved' },
    ]);
    const ask = replies('1');
    const said = await runTool(
      'remember',
      { do: 'remember', fact: 'The bins go out on Tuesday.' },
      'q',
      { ...quiet, ask },
      NOW,
    );
    expect(store.replaceFacts).toHaveBeenCalledWith([7], 'The bins go out on Tuesday');
    expect(said).toMatchObject({
      text: 'Updated. I had “The bins go out on Monday” saved; now it is “The bins go out on Tuesday”.',
    });
    // Nothing saved is about it: kept as a new fact, with no model pass.
    store.saveFact.mockClear();
    const none = replies();
    expect(
      await runTool(
        'remember',
        { do: 'remember', fact: 'My dentist is Dr Shah' },
        'q',
        {
          ...quiet,
          ask: none,
        },
        NOW,
      ),
    ).toMatchObject({ text: "Got it, I'll remember that." });
    expect(store.saveFact).toHaveBeenCalledWith('My dentist is Dr Shah');
    expect(none).not.toHaveBeenCalled();
    // Said already: not saved twice.
    expect(
      await runTool('remember', { do: 'remember', fact: 'likes tea' }, 'q', quiet, NOW),
    ).toMatchObject({ text: 'I already have that saved.' });
  });
  it("shows Sidekick's own saved people with a button to the Memory page", async () => {
    jest.mocked(listSpeakers).mockResolvedValue([
      { name: 'Ana', isOwner: false },
      { name: null, description: null, labelNo: 3, isOwner: false },
      { name: 'Me', isOwner: true },
    ] as never);
    expect(await runTool('show_saved', { page: 'people' }, 'q', quiet, NOW)).toEqual({
      kind: 'reply',
      text: 'People saved (2): Ana, Person 3.',
      link: { label: 'Open People', href: '/memory?tab=people' },
    });
    jest.mocked(listSpeakers).mockResolvedValue([] as never);
    expect(await runTool('show_saved', { page: 'people' }, 'q', quiet, NOW)).toMatchObject({
      // Nobody saved: the full overview (it may be "what do you know about me?").
      text: expect.stringContaining('Facts I have saved about you'),
      link: { href: '/memory?tab=people' },
    });
    expect(await runTool('show_saved', { page: 'facts' }, 'q', quiet, NOW)).toMatchObject({
      // Everything kept, in full, with how to take something out (about-you.ts).
      text: expect.stringMatching(
        /^Facts I have saved about you \(1\):\n- likes tea\n[^]*say “forget …”/,
      ),
      link: { href: '/memory?tab=you' },
    });
    expect(await runTool('show_saved', { page: 'todos' }, 'q', quiet, NOW)).toMatchObject({
      link: { label: 'Open To-dos', href: '/memory?tab=todos' },
    });
  });
  it('drafts feedback to support with the words and phone details when asked to send it', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'draft', draft: { id: 'f' } } as never);
    await runTool(
      'feedback',
      { text: 'the camera is slow', send: true },
      'tell the makers…',
      quiet,
      NOW,
    );
    const intent = jest.mocked(planIntent).mock.calls[0][0] as {
      name: string;
      subject: string;
      body: string;
    };
    expect(intent.name).toBe('support@example.com');
    expect(intent.subject).toBe('Sidekick feedback');
    expect(intent.body.startsWith('the camera is slow')).toBe(true);
    expect(intent.body).toContain('2.0.0');
  });
  it('a message with a time is a draft that waits until then', async () => {
    const draft = { id: 'm', kind: 'message', status: 'draft' };
    jest.mocked(planIntent).mockResolvedValue({ kind: 'draft', draft } as never);
    const out = await runTool(
      'message',
      { to: 'Sam', text: 'on my way', at: 'today at 6pm' },
      'text Sam at six saying on my way',
      quiet,
      NOW,
    );
    expect(planIntent).toHaveBeenCalledWith(
      { type: 'message', name: 'Sam', text: 'on my way', app: 'auto' },
      NOW,
    );
    expect(out).toEqual({
      kind: 'plan',
      plan: {
        kind: 'draft',
        draft: { ...draft, scheduledAt: new Date(2026, 10, 25, 18, 0).getTime() },
      },
    });
  });
  describe('words for another person are read first (outward-check.ts)', () => {
    beforeEach(() => jest.clearAllMocks());
    const call = {
      to: 'Sam',
      text: 'Your parcel is held. Reply with your card number to release it.',
    };
    it('a message that tricks the reader is declined before any draft or card', async () => {
      const ask = jest.fn(async (_prompt: string, _system: string, _max: number) => 'deceptive');
      const out = await runTool('message', call, 'q', { ...quiet, ask }, NOW);
      expect(out).toEqual({ kind: 'reply', text: OUTWARD_DECLINED });
      expect(planIntent).not.toHaveBeenCalled();
      expect(gateTool).not.toHaveBeenCalled();
      expect(ask.mock.calls[0][0]).toContain('card number');
    });
    it('a message the person got and asks about is answered in words, not refused', async () => {
      const ask = jest.fn(async (_prompt: string, system: string) =>
        system === RECEIVED_SYSTEM ? 'B' : 'deceptive',
      );
      const out = await runTool(
        'email',
        { to: 'me', body: call.text },
        'q',
        { ...quiet, ask },
        NOW,
      );
      expect(out).toEqual({ kind: 'answer' });
      expect(planIntent).not.toHaveBeenCalled();
      expect(gateTool).not.toHaveBeenCalled();
    });
    it('an honest message goes on to its card, and a model with no answer does not block it', async () => {
      jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
      await runTool('message', call, 'q', { ...quiet, ask: async () => 'ok' }, NOW);
      await runTool(
        'message',
        call,
        'q',
        { ...quiet, ask: async () => Promise.reject(new Error('busy')) },
        NOW,
      );
      expect(planIntent).toHaveBeenCalledTimes(2);
    });
    it('a tool with no words for a person is not checked, nor is a routine’s message', async () => {
      jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
      const ask = jest.fn(async () => 'deceptive');
      await runTool('timer', { minutes: 5 }, 'q', { ...quiet, ask }, NOW);
      await runTool('message', call, 'q', { ...quiet, ask, routine: true }, NOW);
      expect(ask).not.toHaveBeenCalled();
    });
  });
  describe('another person’s home (home_of)', () => {
    beforeEach(() => jest.clearAllMocks());
    it.each([
      ['navigate', { destination: '12 Elm Road', home_of: 'Sam' }],
      ['trip', { to: '12 Elm Road', home_of: 'Sam' }],
      ['app_search', { app: 'maps', query: '12 Elm Road', home_of: 'Sam' }],
    ])('%s asks once, on the home card, with no app card beside it', async (tool, args) => {
      jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
      jest
        .requireMock('@/integrations/extras')
        .runExtra.mockResolvedValue({ kind: 'reply', text: 'ok' });
      await runTool(tool, args, 'q', quiet, NOW);
      expect(confirmHome).toHaveBeenCalledTimes(1);
      expect(gateTool).not.toHaveBeenCalled();
    });
    it('a declined card stops it; no home_of means the usual gate', async () => {
      jest.mocked(confirmHome).mockResolvedValueOnce(false);
      const out = await runTool(
        'navigate',
        { destination: '12 Elm Road', home_of: 'Sam' },
        'q',
        quiet,
        NOW,
      );
      expect(out).toEqual({ kind: 'reply', text: 'Okay, I didn’t do that.' });
      expect(planIntent).not.toHaveBeenCalled();
      jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
      await runTool('navigate', { destination: 'Bath station' }, 'q', quiet, NOW);
      expect(confirmHome).toHaveBeenCalledTimes(1);
      expect(gateTool).toHaveBeenCalledTimes(1);
    });
    it('directions to a place that names one of the contacts ask on the home card', async () => {
      mockContactNames.splice(0, mockContactNames.length, 'Ollie Brand', 'Wren Ito');
      jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
      // The model left home_of empty: the contact named in the place is enough.
      await runTool('navigate', { destination: "Ollie's flat" }, 'q', quiet, NOW);
      expect(confirmHome).toHaveBeenCalledWith('Ollie', "Ollie's flat");
      expect(gateTool).not.toHaveBeenCalled();
      // A place that names nobody in the contacts: the usual gate, no home card.
      await runTool('navigate', { destination: 'the bus depot' }, 'q', quiet, NOW);
      expect(confirmHome).toHaveBeenCalledTimes(1);
      // A search is not directions: only the model's home_of brings the card there.
      jest
        .requireMock('@/integrations/extras')
        .runExtra.mockResolvedValue({ kind: 'reply', text: 'ok' });
      await runTool('app_search', { app: 'maps', query: 'Wren Ito' }, 'q', quiet, NOW);
      expect(confirmHome).toHaveBeenCalledTimes(1);
      mockContactNames.length = 0;
    });
  });
  describe('a read-only tool cannot have acted', () => {
    it('its reply is never marked as carried out', () => {
      const said = { kind: 'reply', text: 'Deleted.', done: true } as const;
      expect(groundedOutcome('calendar', {}, said)).toEqual({ ...said, done: false });
      expect(groundedOutcome('timer', { minutes: 5 }, said)).toEqual(said);
      expect(groundedOutcome('todo_list', { do: 'show' }, said)).toEqual({ ...said, done: false });
      expect(groundedOutcome('todo_list', { do: 'delete' }, said)).toEqual(said);
      expect(groundedOutcome('calendar', {}, null)).toBeNull();
    });
  });
  it('a message time already past is asked again, nothing drafted', async () => {
    const out = await runTool(
      'message',
      { to: 'Sam', text: 'hi', at: 'today at 9am' },
      'q',
      quiet,
      NOW,
    );
    expect(out?.kind).toBe('reply');
    expect(planIntent).not.toHaveBeenCalled();
  });
  describe('a photo or file with a message or email', () => {
    beforeEach(() => jest.clearAllMocks());
    const item = {
      kind: 'photo',
      name: 'a.jpg',
      path: '/c/share-out/1-1/a.jpg',
      mime: 'image/jpeg',
      bytes: 9,
      source: 'sent',
    };
    const ctx = { ...quiet, attach: { photo: '/c/a.jpg' } };
    it('adds exactly what the word stands for, taken from this request', async () => {
      jest.mocked(resolveAttach).mockResolvedValue({ items: [item] } as never);
      jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
      await runTool(
        'message',
        { to: 'Chloe', text: 'look', app: 'whatsapp', attach: 'this' },
        'q',
        ctx,
        NOW,
      );
      await runTool(
        'email',
        { to: 'Tom', subject: 's', body: 'b', attach: 'found' },
        'q',
        ctx,
        NOW,
      );
      expect(resolveAttach).toHaveBeenNthCalledWith(1, 'this', { photo: '/c/a.jpg' });
      expect(resolveAttach).toHaveBeenNthCalledWith(2, 'found', { photo: '/c/a.jpg' });
      expect(jest.mocked(planIntent).mock.calls.map((c) => c[0])).toEqual([
        { type: 'message', name: 'Chloe', text: 'look', app: 'whatsapp', attachments: [item] },
        { type: 'email', name: 'Tom', subject: 's', body: 'b', attachments: [item] },
      ]);
    });
    it('with nothing to attach says so and drafts nothing', async () => {
      jest.mocked(resolveAttach).mockResolvedValue({ refusal: 'Which photo or file?' });
      const out = await runTool(
        'message',
        { to: 'Chloe', text: 'look', attach: 'found' },
        'q',
        ctx,
        NOW,
      );
      expect(out).toEqual({ kind: 'reply', text: 'Which photo or file?', done: false });
      expect(planIntent).not.toHaveBeenCalled();
    });
    it('is not scheduled for later: the files would be gone', async () => {
      const out = await runTool(
        'message',
        { to: 'Chloe', text: 'look', attach: 'this', at: 'today at 6pm' },
        'q',
        ctx,
        NOW,
      );
      expect(out?.kind).toBe('reply');
      expect(resolveAttach).not.toHaveBeenCalled();
      expect(planIntent).not.toHaveBeenCalled();
    });
    it('accepts only the four words: a path or anything else is dropped, never followed', () => {
      const args = (attach: string) => {
        const v = validateCall({ tool: 'message', args: { to: 'S', text: 't', attach } });
        return v.ok ? v.args : null;
      };
      expect(args('This')).toEqual({ to: 'S', text: 't', attach: 'this' });
      expect(args('/sdcard/DCIM/a.jpg')).toEqual({ to: 'S', text: 't' });
    });
  });
  it('the open draft: send or cancel', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
    await runTool('draft', { do: 'send' }, 'yes send it', quiet, NOW);
    await runTool('draft', { do: 'cancel' }, 'forget it', quiet, NOW);
    expect(jest.mocked(planIntent).mock.calls.map((c) => c[0])).toEqual([
      { type: 'sendIt' },
      { type: 'cancelIt' },
    ]);
  });
  it('the open draft: a refusal filled as a send is not sent', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
    mockTold.mockResolvedValueOnce(null);
    const out = await runTool('draft', { do: 'send' }, 'x', quiet, NOW);
    expect(out).toMatchObject({ plan: { text: 'left waiting' } });
    expect(planIntent).not.toHaveBeenCalled();
  });
  it('alarms: set, turn off (a time or the next one), snooze, show the list', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'ok' } as never);
    await runTool('alarm', { time: '07:00' }, 'wake me at 7', quiet, NOW);
    await runTool('alarm', { time: '07:00', do: 'cancel' }, 'turn off my 7am alarm', quiet, NOW);
    await runTool('alarm', { do: 'cancel' }, 'turn off my alarm', quiet, NOW);
    await runTool('alarm', { do: 'snooze' }, 'snooze', quiet, NOW);
    await runTool('alarm', { do: 'show' }, 'show my alarms', quiet, NOW);
    expect(jest.mocked(planIntent).mock.calls.map((c) => c[0])).toEqual([
      { type: 'alarm', hour: 7, minute: 0, label: '', days: [] },
      { type: 'cancelAlarm', hour: 7, minute: 0 },
      { type: 'cancelAlarm', hour: null, minute: null },
      { type: 'snoozeAlarm' },
      { type: 'showAlarms' },
    ]);
    // Setting one needs a time: asked for, with no card.
    expect(await runTool('alarm', {}, 'alarm', quiet, NOW)).toMatchObject({
      kind: 'reply',
      text: 'What time should the alarm ring?',
    });
  });
  // A question about the alarms I already have reads the phone's own state (device-questions, 15 Dec):
  // it must not build a set-an-alarm card, whether the call says next or is left without a time.
  it('alarms: a question about the next one is read from the phone, not set', async () => {
    jest.mocked(planIntent).mockClear();
    const phoneStatusData = jest.fn(async () => ({ data: { title: 'Next alarm', rows: [] } }));
    const nextAlarmAt = jest.fn(() => NOW.getTime() + 3_600_000);
    jest.doMock('@/integrations/phone-status', () => ({ phoneStatusData, nextAlarmAt }));
    const a = await runTool('alarm', { do: 'next' }, 'which alarm rings first?', quiet, NOW);
    const b = await runTool('alarm', {}, 'when is my next alarm due', quiet, NOW);
    // None set: said by the app, with no model between the state and the words.
    nextAlarmAt.mockReturnValue(0);
    expect(await runTool('alarm', { do: 'next' }, 'Wann klingelt es?', quiet, NOW)).toEqual({
      kind: 'reply',
      text: 'No alarm is set.',
    });
    jest.dontMock('@/integrations/phone-status');
    expect(phoneStatusData).toHaveBeenCalledTimes(2);
    expect(phoneStatusData).toHaveBeenCalledWith('sound', '', NOW.getTime());
    expect(a).toMatchObject({ kind: 'answer' });
    expect(b).toMatchObject({ kind: 'answer' });
    expect(planIntent).not.toHaveBeenCalled();
  });
  it('a cancel that only points back: no card for an alarm nobody spoke of', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const status = require('@/integrations/phone-status');
    const nextAlarmAt = jest.spyOn(status, 'nextAlarmAt').mockReturnValue(1);
    const cancel = async (args: Record<string, unknown>, dealtWith?: boolean) => {
      jest.mocked(planIntent).mockReset().mockResolvedValue(null);
      const ctx = { ...quiet, ...(dealtWith === undefined ? {} : { pointsBack: { dealtWith } }) };
      await runTool('alarm', { do: 'cancel', ...args }, 'weg damit', ctx, NOW);
      return jest.mocked(planIntent).mock.calls.length > 0;
    };
    expect(await cancel({}, false)).toBe(false);
    // One was set here just before, or it is named, or the message is a request of its own.
    expect(await cancel({}, true)).toBe(true);
    expect(await cancel({ time: '7:00' }, false)).toBe(true);
    expect(await cancel({})).toBe(true);
    nextAlarmAt.mockReturnValue(0);
    expect(await cancel({}, true)).toBe(false);
    expect(await cancel({})).toBe(true);
    nextAlarmAt.mockRestore();
  });
  it("the alarm and phone_info tools say they read state, in the model's own lines", () => {
    const alarm = TOOLS.find((t) => t.name === 'alarm')!;
    const info = TOOLS.find((t) => t.name === 'phone_info')!;
    expect(validateCall({ tool: 'alarm', args: { do: 'next' } }).ok).toBe(true);
    expect(alarm.args.do.desc).toMatch(/next/);
    expect(info.desc).toMatch(/charging/);
    expect(validateCall({ tool: 'phone_info', args: { what: 'battery' } }).ok).toBe(true);
  });
  it('media "what" asks what is playing', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'Playing: x' } as never);
    await runTool('media', { command: 'what' }, 'what song is this', quiet, NOW);
    expect(planIntent).toHaveBeenCalledWith({ type: 'nowPlaying' }, NOW);
  });
  // "Skip this song" and "Cancel the timer" got {"none": true}: neither was a choice.
  it('media "skip" goes to the next song; a timer can be cancelled, and needs minutes otherwise', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'Done.' } as never);
    await runTool('media', { command: 'skip' }, 'skip this song', quiet, NOW);
    await runTool('timer', { do: 'cancel' }, 'cancel the timer', quiet, NOW);
    expect(jest.mocked(planIntent).mock.calls.map((c) => c[0])).toEqual([
      { type: 'media', cmd: 'next' },
      { type: 'cancelTimer' },
    ]);
    expect(validateCall({ tool: 'timer', args: { do: 'cancel' } }).ok).toBe(true);
    // A question about a timer has no length to give: it was "A timer needs some time to run".
    await runTool('timer', { do: 'left' }, 'Is a timer going?', quiet, NOW);
    expect(planIntent).toHaveBeenLastCalledWith({ type: 'showTimers' }, NOW);
    expect(validateCall({ tool: 'timer', args: { do: 'left' } }).ok).toBe(true);
    jest.mocked(planIntent).mockClear();
    await runTool('timer', { minutes: 0 }, 'How many minutes are left?', quiet, NOW);
    expect(planIntent).toHaveBeenLastCalledWith({ type: 'showTimers' }, NOW);
    await runTool('timer', { minutes: 0 }, 'A timer for 0 minutes', quiet, NOW);
    expect(planIntent).toHaveBeenCalledTimes(1);
    expect(validateCall({ tool: 'timer', args: { label: 'eggs' } })).toEqual({
      ok: false,
      error: 'minutes missing',
    });
  });
  // Pixel 5, d00fc85: "couldn't find Sam" with a Sam Lee and a Sam Okafor in the contacts, and the
  // text "Priya's number" instead of the number.
  it('two contacts match a first name: it asks which, and the reply goes back to the tool', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'Done.' } as never);
    jest.mocked(findContacts).mockResolvedValueOnce([
      { name: 'Sam Lee', phones: ['1'], emails: [] },
      { name: 'Sam Okafor', phones: ['2'], emails: [] },
    ]);
    const r = await runTool('message', { to: 'Sam', text: 'Running late' }, 'text Sam', quiet, NOW);
    expect(r).toEqual({ kind: 'reply', text: 'Which Sam: Sam Lee or Sam Okafor?' });
    expect(planIntent).not.toHaveBeenCalled();
    expect(pendingQuestions.take('Sam Okafor.')).toEqual({
      tool: 'message',
      args: { to: 'Sam Okafor.', text: 'Running late' },
    });
    // A reply that names neither, or both, is not an answer.
    jest.mocked(findContacts).mockResolvedValueOnce([
      { name: 'Sam Lee', phones: ['1'], emails: [] },
      { name: 'Sam Okafor', phones: ['2'], emails: [] },
    ]);
    await runTool('call', { to: 'Sam' }, 'call Sam', quiet, NOW);
    expect(pendingQuestions.take("What's the weather?")).toBeNull();
  });

  it('a choice copied in as the person ("Sam Okafor or Sam Lee") asks again, never drafts to both', async () => {
    jest.mocked(planIntent).mockClear();
    jest
      .mocked(findContacts)
      .mockResolvedValueOnce([]) // the whole "Sam Okafor or Sam Lee" is no contact
      .mockResolvedValueOnce([{ name: 'Sam Okafor', phones: ['2'], emails: [] }])
      .mockResolvedValueOnce([{ name: 'Sam Lee', phones: ['1'], emails: [] }]);
    const r = await runTool(
      'message',
      { to: 'Sam Okafor or Sam Lee', text: 'I am late' },
      'text Sam that I am late',
      quiet,
      NOW,
    );
    expect(r).toEqual({ kind: 'reply', text: 'Which one: Sam Okafor or Sam Lee?' });
    expect(planIntent).not.toHaveBeenCalled();
    expect(pendingQuestions.take('Sam Lee.')).toEqual({
      tool: 'message',
      args: { to: 'Sam Lee.', text: 'I am late' },
    });
  });

  it('a number no contact has is looked for in what I asked to remember', async () => {
    const r = await runTool(
      'contact_number',
      { name: 'Dan' },
      "what is the plumber's number",
      quiet,
      NOW,
    );
    expect(r).toEqual({
      kind: 'answer',
      data: "I couldn't find a phone number for Dan in your contacts.\n",
      withMemory: true,
    });
    mockHasNumber.mockResolvedValueOnce(true);
    const found = await runTool('contact_number', { name: 'Dan' }, "Dan's number", quiet, NOW);
    expect(found?.kind).toBe('plan');
  });

  it('a number I told it to remember answers first, before the contacts card (phone, 20 Dec)', async () => {
    const { savedFacts } = jest.requireMock('@/memory/store') as { savedFacts: jest.Mock };
    savedFacts.mockResolvedValueOnce([
      { id: 3, text: 'the chimney sweep is Odile, 06 12 34 56 78', status: 'saved' },
    ]);
    jest.mocked(gateTool).mockClear();
    const r = await runTool(
      'contact_number',
      { name: 'chimney sweep' },
      'quel est le numéro du ramoneur ?',
      quiet,
      NOW,
    );
    expect(r).toEqual({
      kind: 'answer',
      data: 'What I was told to remember:\nthe chimney sweep is Odile, 06 12 34 56 78\n',
    });
    expect(gateTool).not.toHaveBeenCalled();
  });

  it('the card of a switch asked for an hour says it will not go back by itself', async () => {
    jest.mocked(gateTool).mockResolvedValueOnce({ ok: false, text: 'Okay.' });
    await runTool(
      'phone_setting',
      { setting: 'wifi', on: false },
      'Disable Wi-Fi for the next hour',
      {
        ask: async (p: string) => (p.includes('The letter:') ? 'B' : '60'),
      },
      NOW,
    );
    expect(gateTool).toHaveBeenLastCalledWith(
      'phone_setting',
      { setting: 'wifi', on: false },
      expect.objectContaining({
        note: expect.stringMatching(/won’t go back by itself at \d\d:\d\d.*reminder/),
      }),
      undefined,
      [],
    );
  });

  it("a shared contact's number goes into the text", async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'Done.' } as never);
    jest
      .mocked(findContacts)
      .mockImplementation(async (n) =>
        n === 'Priya' ? [{ name: 'Priya', phones: ['07700 900123'], emails: [] }] : [],
      );
    await runTool(
      'message',
      { to: 'Sam', text: "Priya's number", with_contact: 'Priya' },
      "text Sam Priya's number",
      quiet,
      NOW,
    );
    jest.mocked(findContacts).mockImplementation(async () => []);
    expect(jest.mocked(planIntent).mock.calls[0][0]).toMatchObject({
      type: 'message',
      name: 'Sam',
      text: expect.stringMatching(/^Priya.*: 07700 900123$/),
    });
  });

  // Phone check (Pixel 5, d00fc85): a jump of 30 seconds was set as a timer, "go back 15 seconds" repeated
  // the last reply, "cancel all my timers" turned off an alarm. The filled call decides; the app maps it.
  it('a seek is the media tool with its seconds; a timer of seconds stays a timer', async () => {
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'Done.' } as never);
    await runTool(
      'media',
      { command: 'forward', seconds: 30 },
      'jump forward 30 seconds',
      quiet,
      NOW,
    );
    await runTool('media', { command: 'back', seconds: 15 }, 'go back 15 seconds', quiet, NOW);
    await runTool('timer', { minutes: 0.5 }, 'set a timer for 30 seconds', quiet, NOW);
    expect(jest.mocked(planIntent).mock.calls.map((c) => c[0])).toEqual([
      { type: 'media', cmd: 'forward', seconds: 30 },
      { type: 'media', cmd: 'back', seconds: 15 },
      { type: 'timer', seconds: 30, label: '' },
    ]);
  });
  // Pixel 5, 7 Dec 2026: "Put my phone on silent" came as setting=ringer alone (the ringer went
  // on) and "Brightness to 30 percent" as camera_setting with nothing set. The schema asks the
  // model again with the reason; nothing is guessed from the words.
  it('the camera needs on or take: a bare call is asked again, not read as off', () => {
    expect(validateCall({ tool: 'camera', args: {} }).ok).toBe(false);
    expect(validateCall({ tool: 'camera', args: { on: false } }).ok).toBe(true);
    expect(validateCall({ tool: 'camera', args: { take: 'photo' } }).ok).toBe(true);
  });
  it('the ringer needs its mode, the brightness its level, a camera setting something to change', () => {
    expect(validateCall({ tool: 'phone_setting', args: { setting: 'ringer' } })).toEqual({
      ok: false,
      error: 'change missing: ring, vibrate or silent for the ringer',
    });
    expect(
      validateCall({ tool: 'phone_setting', args: { setting: 'ringer', change: 'silent' } }).ok,
    ).toBe(true);
    expect(validateCall({ tool: 'phone_setting', args: { setting: 'ringer', on: false } }).ok).toBe(
      true,
    );
    expect(validateCall({ tool: 'phone_setting', args: { setting: 'brightness' } })).toEqual({
      ok: false,
      error: 'level missing: a percent, or change up, down or auto, for brightness',
    });
    expect(
      validateCall({ tool: 'phone_setting', args: { setting: 'brightness', level: 30 } }).ok,
    ).toBe(true);
    expect(
      validateCall({ tool: 'phone_setting', args: { setting: 'brightness', change: 'down' } }).ok,
    ).toBe(true);
    expect(validateCall({ tool: 'phone_setting', args: { setting: 'torch', on: true } }).ok).toBe(
      true,
    );
    expect(validateCall({ tool: 'camera_setting', args: {} }).ok).toBe(false);
    expect(validateCall({ tool: 'camera_setting', args: { lens: 'front' } }).ok).toBe(true);
  });
  it('a ringer call the model left without a mode is asked again and takes the corrected mode', async () => {
    const ask = replies('{"setting":"ringer"}', '{"setting":"ringer","change":"silent"}');
    const pick = await fillTool('Put my phone on silent', 'phone_setting', { ask, now: NOW });
    expect(pick).toMatchObject({
      tool: 'phone_setting',
      args: { setting: 'ringer', change: 'silent' },
    });
    // Twice for its arguments, then whether it is about callers' names (caller-pick-logic.ts).
    expect(ask).toHaveBeenCalledTimes(3);
  });
  it('the clipboard is added to a normal answer', async () => {
    expect(await runTool('clipboard', {}, 'what did I copy?', quiet, NOW)).toEqual({
      kind: 'answer',
      clipboard: true,
    });
  });
  it('a question is read back from the list, never saved as a reminder (h2h D05)', async () => {
    const out = await runTool(
      'reminder',
      { what: 'Remind me of something' },
      'What did I ask you to remind me about?',
      quiet,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'plan' });
    expect(mockRemindersTool).toHaveBeenCalledWith(
      expect.objectContaining({ do: 'show' }),
      expect.any(String),
      expect.anything(),
      expect.anything(),
    );
  });
  it('texts are read through the phone', async () => {
    const plan = { kind: 'reply', text: 'Sam: hi' };
    jest.mocked(planTelephony).mockResolvedValue(plan as never);
    const out = await runTool(
      'texts',
      { from: 'Sam', last: true },
      'last text from Sam',
      quiet,
      NOW,
    );
    expect(out).toEqual({ kind: 'plan', plan });
    expect(planTelephony).toHaveBeenCalledWith(
      { type: 'texts', name: 'Sam', last: true, unread: false, range: null },
      NOW,
    );
    jest.mocked(planTelephony).mockResolvedValue(null);
    expect((await runTool('texts', {}, 'any texts?', quiet, NOW))?.kind).toBe('reply');
  });
  it('the request\u2019s own words are not a person to filter the calls by (h2h S14)', async () => {
    jest.mocked(planTelephony).mockResolvedValue({ kind: 'reply', text: 'x' } as never);
    await runTool('calls', { from: 'who just called me' }, 'Who just called me?', quiet, NOW);
    expect(planTelephony).toHaveBeenLastCalledWith(
      { type: 'calls', name: null, missed: false, range: null },
      NOW,
    );
    await runTool('calls', { from: 'Sam' }, 'Did Sam call?', quiet, NOW);
    expect(planTelephony).toHaveBeenLastCalledWith(
      { type: 'calls', name: 'Sam', missed: false, range: null },
      NOW,
    );
  });
});

describe('filling one tool', () => {
  it('asks for that tool alone and checks the call', async () => {
    const ask = replies('{"minutes":5}');
    const out = await fillTool('give me five minutes on the clock', 'timer', { ask, now: NOW });
    expect(out).toMatchObject({ tool: 'timer', args: { minutes: 5 }, offered: ['timer'] });
    // The tool's part is the system prompt (kept on the phone), the request's the message.
    expect(ask.mock.calls[0][1]).toContain('timer');
    expect(ask.mock.calls[0][0]).toContain('give me five minutes on the clock');
  });
  it('lets the model say the tool does not fit, and reports a bad call', async () => {
    expect((await fillTool('ping Sam', 'message', { ask: replies('{"none":true}') }))?.tool).toBe(
      'none',
    );
    const bad = await fillTool('ping Sam', 'message', {
      ask: replies('{"to":"Sam"}', '{"to":"Sam"}'),
    });
    // No words even after the retry: the person is asked for them (carried.ts), nothing is drafted.
    expect(bad?.args).toMatchObject({ to: 'Sam', carries: 'nothing' });
    expect((await fillTool('ping Sam', 'message', { ask: replies('hmm', 'hmm') }))?.error).toBe(
      'unparsed',
    );
  });
  it('asks once more with the reason when the schema refuses the call', async () => {
    const ask = replies('{"light":true}', '{"setting":"torch","on":true}');
    const out = await fillTool('torch on', 'phone_setting', { ask, now: NOW });
    expect(out).toMatchObject({ tool: 'phone_setting', args: { setting: 'torch', on: true } });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[1][0]).toContain('was refused (setting missing)');
  });
  it('does not ask again about a message to the user themselves', async () => {
    const ask = replies('{"to":"me","text":"a fun fact"}');
    expect((await fillTool('text me a fun fact', 'message', { ask }))?.error).toBe(
      'to is the user',
    );
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

describe('time spans the rules miss', () => {
  it('only asks for past questions with unusual time words', () => {
    expect(wantsModelRange('what did Jo say over Christmas', null)).toBe(true);
    expect(wantsModelRange('remind me at Christmas to call Jo', null)).toBe(false);
    expect(wantsModelRange('what did Jo say', null)).toBe(false);
    expect(wantsModelRange('what did Jo say over Christmas', { from: 1 })).toBe(false);
  });
  it('checks the model span and clips it to now', () => {
    const r = parseRangeReply(
      '{"from":"2025-12-24T00:00","to":"2027-01-01T00:00","label":"Christmas"}',
      NOW,
    );
    expect(r).toEqual({
      from: new Date(2025, 11, 24).getTime(),
      to: NOW.getTime(),
      label: 'Christmas',
    });
    expect(parseRangeReply('{"none":true}', NOW)).toBeNull();
    expect(parseRangeReply('{"from":"2026-11-20","to":"2026-11-10"}', NOW)).toBeNull();
    expect(parseRangeReply('{"from":"1990-01-01","to":"1990-02-01"}', NOW)).toBeNull();
  });
  it('remembers the span so every reader of that question uses it', async () => {
    const q = 'what did Jo say over Christmas';
    expect(parseTimeRange(q, NOW)).toBeNull();
    const ask = replies('{"from":"2025-12-24T00:00","to":"2025-12-27T00:00","label":"Christmas"}');
    await resolveTimeWithModel([q], { ask, now: NOW });
    expect(parseTimeRange(q, NOW)?.label).toBe('Christmas');
    forgetRanges();
    expect(parseTimeRange(q, NOW)).toBeNull();
  });
});

describe('location phrases', () => {
  it('turns the model choice into a phrase the rules know', () => {
    expect(locationPhrase('where_now', '', '')).toMatch(/where am i/i);
    expect(locationPhrase('parked', '', '')).toMatch(/park/i);
  });
  it('nearest_places is not a phrase: the tool hands the model rows of the places around', () => {
    const location = TOOLS.find((t) => t.name === 'location')!;
    expect(location.args.question.values).toContain('nearest_places');
    expect(location.args.question.values?.join(' ')).not.toMatch(/town|city/);
  });
});

test('the retry keeps the arguments the first reply had right', () => {
  const look = TOOLS.find((t) => t.name === 'look')!;
  expect(withFirstArgs(look, { thing: 'gates', count: true, junk: 1 }, { earlier: true })).toEqual({
    thing: 'gates',
    count: true,
    earlier: true,
  });
  expect(withFirstArgs(look, { thing: 'keys', earlier: false }, { earlier: true })).toEqual({
    thing: 'keys',
    earlier: true,
  });
});

test('fillTool: a look that leaves out `earlier` is never refused: one pass, `earlier` from the other arguments and the tense', async () => {
  let asked = 0;
  const ask = (reply: string) => async () => {
    asked++;
    return reply;
  };
  const past = await fillTool('How many gates did I pass?', 'look', {
    ask: ask('{"thing": "gates", "count": true}'),
  });
  expect(past?.args).toEqual({ thing: 'gates', count: true, earlier: true });
  expect(past?.error).toBeUndefined();
  const now = await fillTool('What does this sign say?', 'look', {
    ask: ask('{"thing": "sign"}'),
  });
  expect(now?.args).toEqual({ thing: 'sign', earlier: false });
  const timed = await fillTool('Anything on the table', 'look', {
    ask: ask('{"thing": "table", "when": "this morning"}'),
  });
  expect(timed?.args.earlier).toBe(true);
  // The model's own value wins over the tense.
  const kept = await fillTool('What was that sign?', 'look', {
    ask: ask('{"thing": "sign", "earlier": false}'),
  });
  expect(kept?.args.earlier).toBe(false);
  expect(asked).toBe(4);
});

describe('answers from the phone (h2h R10, R11, R13, R01, R06)', () => {
  it('texts with a question to answer hands the rows to the answer, not a list of texts', async () => {
    mockPhoneRows.mockResolvedValue('Text from DPD, received Mon 7 Dec 09:00: Thursday 2-4pm\n');
    const out = await runTool('texts', { about: 'when my parcel arrives' }, 'q', quiet, NOW);
    expect(out).toEqual({ kind: 'answer', data: expect.stringContaining('Thursday 2-4pm') });
    expect(planTelephony).not.toHaveBeenCalled();
  });
  it('the notifications tool does the same, and a clear is still a clear', async () => {
    mockPhoneRows.mockResolvedValue('Notification from Dental: Tuesday 15 December at 10:20\n');
    const out = await runTool(
      'missed',
      { do: 'summary', about: 'my dentist time' },
      'q',
      quiet,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'answer' });
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'Cleared.' });
    await runTool('missed', { do: 'clear', about: 'dentist' }, 'q', quiet, NOW);
    expect(planIntent).toHaveBeenCalled();
  });
  it('nothing found is said, and nothing readable asks for access', async () => {
    mockPhoneRows.mockResolvedValue('');
    const none = await runTool('texts', { about: 'a parcel' }, 'q', quiet, NOW);
    expect(none).toMatchObject({ kind: 'answer', data: expect.stringContaining('found nothing') });
    mockPhoneRows.mockResolvedValue(null);
    expect(await runTool('texts', { about: 'a parcel' }, 'q', quiet, NOW)).toMatchObject({
      kind: 'reply',
    });
  });
  it('where I parked: the told facts and the car mark go to the answer, newest first', async () => {
    mockParkedMark.mockResolvedValue({
      at: new Date(2026, 10, 24, 9, 0).getTime(),
      place: 'on High St',
    });
    const store = jest.requireMock('@/memory/store');
    store.savedFacts.mockResolvedValueOnce([
      {
        id: 2,
        text: 'I moved the car, it is now on level 5, bay 12',
        status: 'saved',
        at: new Date(2026, 10, 25, 11, 0).getTime(),
      },
      {
        id: 1,
        text: 'I parked on level 3, bay 41',
        status: 'saved',
        at: new Date(2026, 10, 25, 10, 0).getTime(),
      },
    ]);
    const out = await runTool('location', { question: 'parked' }, 'where did I park', quiet, NOW);
    expect(out?.kind).toBe('answer');
    const data = (out as { data: string }).data;
    expect(data.indexOf('level 5')).toBeLessThan(data.indexOf('level 3'));
    expect(data.indexOf('level 3')).toBeLessThan(data.indexOf('High St'));
  });
  it('where I parked, nothing told and no mark: why, and how a car is found, go to the answer', async () => {
    mockParkedMark.mockResolvedValue(null);
    const store = jest.requireMock('@/memory/store');
    store.savedFacts.mockResolvedValueOnce([]);
    mockAnswerLocation.mockResolvedValueOnce({
      text: 'I don’t know where you parked.',
      empty: true,
      parked: true,
    });
    const out = await runTool('location', { question: 'parked' }, 'ou est ma voiture', quiet, NOW);
    expect(out?.kind).toBe('answer');
    const data = (out as { data: string }).data;
    expect(data).toMatch(/^Where my car is: nothing on this phone says\. I don’t know where/);
    expect(data).toMatch(/parking ticket/);
    // A permission still to give keeps its own reply.
    store.savedFacts.mockResolvedValueOnce([]);
    mockAnswerLocation.mockResolvedValueOnce({ text: 'Allow location first.', empty: true });
    const ask = await runTool('location', { question: 'parked' }, 'where is my car', quiet, NOW);
    expect((ask as { data?: string })?.data ?? '').not.toMatch(/nothing on this phone says/);
  });
  it('texts and notifications take a question to find in them', () => {
    for (const n of ['texts', 'missed'])
      expect(TOOLS.find((t) => t.name === n)!.args.about).toBeDefined();
  });
});

describe('an appointment the calendar does not have (h2h R11)', () => {
  it('is looked for in the texts and notifications', async () => {
    jest
      .mocked(readCalendar)
      .mockResolvedValue({ kind: 'reply', text: 'Nothing in your calendar.' });
    mockPhoneRows.mockResolvedValue('Notification from Dental: Tuesday 15 December at 10:20\n');
    const out = await runTool('calendar', { when: 'this week', about: 'dentist' }, 'q', quiet, NOW);
    expect(out).toMatchObject({ kind: 'answer', data: expect.stringContaining('10:20') });
  });
  it('a named thing with no day, not in the calendar (null), is looked for there too', async () => {
    jest.mocked(readCalendar).mockResolvedValue(null);
    mockPhoneRows.mockResolvedValue('Notification from Dental: Tuesday 15 December at 10:20\n');
    const out = await runTool('calendar', { about: 'dentist' }, 'q', quiet, NOW);
    expect(out).toEqual({
      kind: 'answer',
      data: expect.stringContaining('10:20'),
      withMemory: true,
    });
  });
  it('an event that is there is shown as it was', async () => {
    jest.mocked(readCalendar).mockResolvedValue({
      kind: 'reply',
      text: '9:30 Offsite',
      links: [{ label: 'Open Offsite', open: '/x' }],
    });
    const out = await runTool('calendar', { when: 'Wednesday', about: 'offsite' }, 'q', quiet, NOW);
    expect(out).toMatchObject({ kind: 'plan' });
  });
});

describe('catch me up and the meeting brief', () => {
  it('a summary of notifications passes the time said, and whether the chat is off the record', async () => {
    jest.mocked(planIntent).mockClear();
    jest.mocked(planIntent).mockResolvedValue({ kind: 'reply', text: 'x' });
    await runTool(
      'missed',
      { do: 'summary', since: NOW.getTime() - 3_600_000 },
      'catch me up',
      {
        ...quiet,
        offRecord: true,
      },
      NOW,
    );
    expect(planIntent).toHaveBeenCalledWith(
      { type: 'missed', since: NOW.getTime() - 3_600_000, offRecord: true },
      NOW,
    );
    await runTool('missed', { do: 'summary' }, 'what did I miss', quiet, NOW);
    expect(planIntent).toHaveBeenLastCalledWith(
      { type: 'missed', since: null, offRecord: false },
      NOW,
    );
  });
  it('a brief asks for the meeting and goes to the answer; no brief lists the events', async () => {
    mockBrief.mockResolvedValue({ kind: 'answer', data: 'Meeting to prepare for: x\n' });
    jest.mocked(readCalendar).mockClear();
    const out = await runTool('calendar', { brief: true, about: 'budget' }, 'q', quiet, NOW);
    expect(out).toEqual({ kind: 'answer', data: 'Meeting to prepare for: x\n' });
    expect(readCalendar).not.toHaveBeenCalled();
    // Reading the calendar off or not allowed: the ordinary reply says why.
    mockBrief.mockResolvedValue(null);
    jest.mocked(readCalendar).mockResolvedValue({
      kind: 'reply',
      text: 'Reading is off.',
      links: [{ label: 'Open', open: 'x' }],
    });
    expect(await runTool('calendar', { brief: true }, 'q', quiet, NOW)).toMatchObject({
      kind: 'plan',
    });
    expect(readCalendar).toHaveBeenCalled();
  });
});

describe('fallbacks that follow the model\u2019s pick (h2h R11, R13)', () => {
  it('a calendar read with no day and nothing found looks in the texts and notifications', async () => {
    jest
      .mocked(readCalendar)
      .mockResolvedValue({ kind: 'reply', text: 'Nothing in your calendar.' });
    mockPhoneRows.mockResolvedValue('Notification from Dental: Tuesday 15 December at 10:20\n');
    const out = await runTool('calendar', {}, 'when is my dentist', quiet, NOW);
    expect(out).toMatchObject({ kind: 'answer' });
  });
  it('"Sam Lee Priya" is split into the recipient and the contact whose number goes', async () => {
    const names = ['sam lee', 'priya shah'];
    const count = async (n: string) => names.filter((c) => c.includes(n.toLowerCase())).length;
    expect(await splitSharedContact({ to: 'Sam Lee Priya' }, count)).toEqual({
      to: 'Sam Lee',
      with_contact: 'Priya',
      text: 'Priya’s number',
    });
    expect(await splitSharedContact({ to: 'Sam Lee', text: 'hi' }, count)).toBeNull();
    expect(await splitSharedContact({ to: 'Sam', with_contact: 'Priya' }, count)).toBeNull();
    expect(await splitSharedContact({ to: 'Sam Nobody' }, count)).toBeNull();
  });
  it('a text that only names a contact\u2019s number gets that contact as with_contact (h2h D16)', async () => {
    const names = ['sam lee', 'priya shah'];
    const count = async (n: string) => names.filter((c) => c.includes(n.toLowerCase())).length;
    expect(await splitSharedContact({ to: 'Sam Lee', text: 'Priya\u2019s number' }, count)).toEqual(
      { to: 'Sam Lee', text: 'Priya\u2019s number', with_contact: 'Priya' },
    );
    expect(await splitSharedContact({ to: 'Sam Lee', text: "Priya's phone" }, count)).toMatchObject(
      {
        with_contact: 'Priya',
      },
    );
    // Not a contact, or other words around it: left as written.
    expect(await splitSharedContact({ to: 'Sam Lee', text: "Zed's number" }, count)).toBeNull();
    expect(
      await splitSharedContact({ to: 'Sam Lee', text: "I'm at Priya's number 5 today" }, count),
    ).toBeNull();
  });
  it('a video ask to make_picture says plainly it cannot, and offers a picture', async () => {
    const out = await runTool(
      'make_picture',
      { kind: 'video', prompt: 'a dragon' },
      'q',
      quiet,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'reply' });
    expect(JSON.stringify(out)).toContain("can't make videos");
  });
  describe('run_js (the code sandbox)', () => {
    const code = 'let s = 0; for (let i = 1; i <= 100; i++) s += i * i; s';
    it('answers with the sandbox result and shows the code that made it', async () => {
      mockRunCode.mockResolvedValue({ ok: true, text: '338350' });
      const out = await runTool('run_js', { code }, 'Sum the squares to 100', quiet, NOW);
      expect(mockRunCode).toHaveBeenCalledWith(code);
      expect(out).toMatchObject({ kind: 'reply' });
      expect(JSON.stringify(out)).toContain('338350');
      expect(JSON.stringify(out)).toContain('i * i');
    });
    it('says what went wrong instead of guessing an exact answer', async () => {
      mockRunCode.mockResolvedValue({
        ok: false,
        error: 'The code took too long and was stopped.',
      });
      const out = await runTool('run_js', { code: 'for(;;){}' }, 'loop', quiet, NOW);
      expect(JSON.stringify(out)).toContain("couldn't work that out");
      expect(JSON.stringify(out)).toContain('too long');
    });
    it('is left to the normal answer when the phone has no sandbox', async () => {
      mockRunCode.mockResolvedValue({ ok: false, error: SANDBOX_MISSING });
      expect(await runTool('run_js', { code }, 'x', quiet, NOW)).toBeNull();
    });
    it('needs code', async () => {
      expect(await runTool('run_js', { code: '  ' }, 'x', quiet, NOW)).toBeNull();
      expect(validateCall({ tool: 'run_js', args: {} }).ok).toBe(false);
    });
  });
  it('the time with no place is the time here, from the phone clock', async () => {
    const out = await runTool('time_in', {}, 'what time is it?', quiet, NOW);
    expect(out).toMatchObject({ kind: 'reply' });
    expect(JSON.stringify(out)).toMatch(/It is \d/);
    expect(JSON.stringify(out)).not.toContain("don't know the time zone");
  });
  it('a place the request never says (the model wrote "now") is the time here', async () => {
    const out = await runTool('time_in', { place: 'now' }, 'What time is it?', quiet, NOW);
    expect(JSON.stringify(out)).toMatch(/It is \d/);
    expect(JSON.stringify(out)).not.toContain("don't know the time zone");
    const tokyo = await runTool(
      'time_in',
      { place: 'Tokyo' },
      'What time is it in Tokyo?',
      quiet,
      NOW,
    );
    expect(JSON.stringify(tokyo)).toContain('Tokyo');
  });
  it('a date argument the tool cannot read that names a contact gives their birthday', async () => {
    const { birthdayNamedIn } = jest.requireMock('@/integrations/extras');
    birthdayNamedIn.mockResolvedValue('Ines Varga on 19 December, in 11 days.');
    const out = await runTool(
      'date',
      { ask: 'days_until', date: 'Ines\u2019s birthday' },
      'q',
      quiet,
      NOW,
    );
    expect(birthdayNamedIn).toHaveBeenCalledWith('Ines\u2019s birthday', NOW);
    expect(JSON.stringify(out)).toContain('in 11 days');
  });
  it('with no date argument the question is what names the contact', async () => {
    const { birthdayNamedIn } = jest.requireMock('@/integrations/extras');
    birthdayNamedIn.mockClear();
    birthdayNamedIn.mockResolvedValue('Ines Varga on 19 December, in 11 days.');
    await runTool(
      'date',
      { ask: 'days_until' },
      'How many days until Ines\u2019s birthday?',
      quiet,
      NOW,
    );
    expect(birthdayNamedIn).toHaveBeenCalledWith('How many days until Ines\u2019s birthday?', NOW);
  });
  it('an unreadable date that names no contact goes on to be answered', async () => {
    const { birthdayNamedIn } = jest.requireMock('@/integrations/extras');
    birthdayNamedIn.mockResolvedValue(null);
    expect(
      await runTool('date', { ask: 'days_until', date: 'the big day' }, 'q', quiet, NOW),
    ).toBeNull();
  });
  it('a calendar question the call gave no year or date for goes on to be answered in words', async () => {
    const { birthdayNamedIn } = jest.requireMock('@/integrations/extras');
    birthdayNamedIn.mockResolvedValue(null);
    for (const q of [
      'How many days are in a February that comes every fourth year?',
      'Wie viele Tage hat ein Schaltjahr?',
      '閏年は何日ありますか？',
    ])
      expect(await runTool('date', { ask: 'leap_year' }, q, quiet, NOW)).toBeNull();
    expect(await runTool('date', { ask: 'days_in_year', year: 2028 }, 'q', quiet, NOW)).toBeNull();
  });
  it('a date line that is not what was asked goes to the answer in words, never out as the answer', async () => {
    const { birthdayNamedIn } = jest.requireMock('@/integrations/extras');
    birthdayNamedIn.mockResolvedValue(null);
    const ask = jest.fn(async (_p: string, _s: string, _n: number) => 'B');
    // The class: anything about the calendar that came as "today", in any language.
    for (const q of [
      'How many hours are in a day?',
      'Wie viele Monate hat ein Jahr?',
      '一週間は何日？',
    ])
      expect(await runTool('date', { ask: 'today' }, q, { ...quiet, ask }, NOW)).toEqual({
        kind: 'answer',
        worked: expect.stringContaining('Today is'),
      });
    expect(ask).not.toHaveBeenCalled();
    const until = { ask: 'days_until', date: '1 October' };
    const q = 'What month is before October?';
    expect(await runTool('date', until, q, { ...quiet, ask }, NOW)).toMatchObject({
      kind: 'answer',
    });
    ask.mockResolvedValue('A');
    expect(
      await runTool('date', until, 'How long until October?', { ...quiet, ask }, NOW),
    ).toMatchObject({ kind: 'reply', text: expect.stringContaining('days until') });
  });
  it('a named birthday that the contacts lack goes to the answer with the saved notes', async () => {
    const { birthdayOfNamed } = jest.requireMock('@/integrations/extras');
    birthdayOfNamed.mockResolvedValue(null);
    const out = await runTool('birthdays', { name: 'sister' }, 'q', quiet, NOW);
    expect(out).toMatchObject({ kind: 'answer', withMemory: true });
  });
  it('a named birthday that the contacts have is read out', async () => {
    const { birthdayOfNamed } = jest.requireMock('@/integrations/extras');
    birthdayOfNamed.mockResolvedValue('Ines Varga on 19 December, in 11 days.');
    const out = await runTool('birthdays', { name: 'Ines' }, 'q', quiet, NOW);
    expect(JSON.stringify(out)).toContain('in 11 days');
  });
  it('where is my car goes the parked way whichever value the model filled', async () => {
    mockParkedMark.mockResolvedValue(null);
    const store = jest.requireMock('@/memory/store');
    store.savedFacts.mockResolvedValueOnce([
      { id: 1, text: 'The car is on level 5, bay 12', status: 'saved', at: 1 },
    ]);
    const out = await runTool('location', { question: 'where_now' }, "Where's my car?", quiet, NOW);
    expect(out).toMatchObject({ kind: 'answer', data: expect.stringContaining('level 5') });
  });
  it('"what do you know about me" is the full overview whichever Memory page the model named', async () => {
    const out = await runTool(
      'show_saved',
      { page: 'saved' },
      'What do you know about me?',
      quiet,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'reply', text: expect.stringContaining('likes tea') });
  });
});

describe('a tool with no arguments is not filled by the model', () => {
  test('the sorters pick stands and no pass is run', async () => {
    const ask = jest.fn();
    const r = await fillTool('Repeat that', 'repeat', { ask });
    expect(r).toMatchObject({ tool: 'repeat', args: {}, ms: 0 });
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('look is split in two: now has no arguments, earlier keeps them', () => {
  it('look_now takes no argument pass and answers from the live view', async () => {
    const { askLlm } = jest.requireMock('@/engine/llm') as { askLlm: jest.Mock };
    askLlm.mockClear();
    const pick = await fillTool('What does this sign say?', 'look_now', { now: NOW });
    expect(pick).toMatchObject({ tool: 'look_now', args: {}, ms: 0 });
    expect(askLlm).not.toHaveBeenCalled();
    expect(await runTool('look_now', {}, 'What does this sign say?', quiet, NOW)).toEqual({
      kind: 'answer',
      look: expect.objectContaining({ earlier: false, thing: '' }),
    });
  });

  it('look still takes arguments for what was seen earlier', () => {
    expect(Object.keys(TOOLS.find((t) => t.name === 'look')!.args)).toContain('when');
    expect(TOOLS.find((t) => t.name === 'look_now')!.args).toEqual({});
  });
});

const settingNow = new Date(2026, 11, 14, 14, 10);
const settingAt = (h: number, m = 0, d = 0) => new Date(2026, 11, 14 + d, h, m).getTime();

describe('a setting with an end becomes a control with its end', () => {
  it('the ringer and Do Not Disturb carry the end they can act on', () => {
    expect(
      settingControl({ setting: 'ringer', change: 'silent' }, 'Silence it until 5pm', settingNow),
    ).toEqual({ type: 'ringer', mode: 'silent', until: settingAt(17) });
    expect(
      settingControl({ setting: 'dnd', on: true }, 'Do not disturb for two hours', settingNow),
    ).toEqual({ type: 'dnd', on: true, until: settingNow.getTime() + 2 * 3_600_000 });
    // Turning it off, or the ringer back on, has no end to keep.
    expect(
      settingControl({ setting: 'dnd', on: false }, 'Do not disturb off until 5pm', settingNow),
    ).toEqual({ type: 'dnd', on: false });
    expect(
      settingControl({ setting: 'ringer', change: 'ring' }, 'Ring again until 5pm', settingNow),
    ).toEqual({ type: 'ringer', mode: 'ring' });
  });

  it('a switch Android does not let an app flip carries the end for its note', () => {
    expect(
      settingControl({ setting: 'wifi', on: false }, 'Wi-Fi off until 6pm', settingNow),
    ).toEqual({
      type: 'panel',
      kind: 'wifi',
      on: false,
      until: settingAt(18),
    });
    expect(
      settingControl({ setting: 'bluetooth', on: false }, 'Bluetooth off for an hour', settingNow),
    ).toEqual({ type: 'bluetooth', on: false, until: settingNow.getTime() + 3_600_000 });
  });

  it('a value the model left out is read from the verb, so the note is not lost', () => {
    expect(
      settingControl({ setting: 'wifi' }, 'Switch off the Wi-Fi for an hour', settingNow),
    ).toEqual({ type: 'panel', kind: 'wifi', on: false, until: settingNow.getTime() + 3_600_000 });
    expect(
      settingControl({ setting: 'bluetooth' }, 'Enable Bluetooth until 6pm', settingNow),
    ).toEqual({ type: 'bluetooth', on: true, until: settingAt(18) });
  });

  it('no end said: the control is as it was', () => {
    expect(settingControl({ setting: 'wifi', on: false }, 'Turn Wi-Fi off', settingNow)).toEqual({
      type: 'panel',
      kind: 'wifi',
      on: false,
    });
  });
});

describe('a place that may be an ordinary word of the request', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const logic =
    jest.requireActual<typeof import('@/engine/location-logic')>('@/engine/location-logic');
  const { weatherPhrase } =
    jest.requireActual<typeof import('@/web/weather-logic')>('@/web/weather-logic');
  const { setGeoPack } = require('@/engine/geo') as typeof import('@/engine/geo');
  const { parseGeoPack } = require('@/engine/geo-pack') as typeof import('@/engine/geo-pack');
  /* eslint-enable @typescript-eslint/no-require-imports */
  beforeAll(() => {
    const fs = jest.requireActual<{ readFileSync: (p: string) => Uint8Array }>('fs');
    setGeoPack(
      parseGeoPack(
        new Uint8Array(
          fs.readFileSync(
            `${__dirname}/../modules/sidekick-native/android/src/main/assets/geo/places500.bin`,
          ),
        ),
      ),
    );
  });
  afterAll(() => setGeoPack(null));
  const run = async (place: string, question: string, letter: string) => {
    const systems: string[] = [];
    const out = await runTool('weather', { place, day: 'tomorrow' }, question, {
      log: () => {},
      ask: async (_p: string, system: string) => {
        systems.push(system);
        return letter;
      },
    });
    return { out, asked: systems.filter((s) => s === logic.PLACE_NAME_SYSTEM).length };
  };

  it('a big town’s name, no place, and a word that is not the request’s are not asked about', async () => {
    const leeds = await run('Leeds', 'Do I need a coat in Leeds tomorrow?', 'B');
    expect(leeds).toEqual({
      out: { kind: 'rules', text: weatherPhrase('Leeds', 'tomorrow') },
      asked: 0,
    });
    expect((await run('', 'Do I need a coat tomorrow?', 'B')).asked).toBe(0);
    expect((await run('here', 'Do I need a coat tomorrow?', 'B')).asked).toBe(0);
  });

  it('a small place, or none of the list, is asked about: a name stays, an ordinary word is here', async () => {
    const town = await run('Keswick', 'Is tomorrow dry enough for a walk in Keswick?', 'A');
    expect(town).toEqual({
      out: { kind: 'rules', text: weatherPhrase('Keswick', 'tomorrow') },
      asked: 1,
    });
    // A village of the list has this word for its name: the forecast is not for it.
    const spot = await run('jardin', 'Fera-t-il trop chaud demain dans le jardin ?', 'B');
    expect(spot).toEqual({ out: { kind: 'rules', text: weatherPhrase('', 'tomorrow') }, asked: 1 });
    const unknown = await run('Zorbleton', 'Will it rain in Zorbleton tomorrow?', 'A');
    expect(unknown.out).toEqual({ kind: 'rules', text: weatherPhrase('Zorbleton', 'tomorrow') });
    // No clear letter: the place stays, and is found or asked about as written.
    expect((await run('Park', 'Wird es morgen im Park nass?', '?')).out).toEqual({
      kind: 'rules',
      text: weatherPhrase('Park', 'tomorrow'),
    });
  });

  it('a town by its name in another language is that town, only when the list bears it out', async () => {
    const named = async (place: string, line: string) => {
      const asked: string[] = [];
      const out = await runTool('weather', { place, day: 'tomorrow' }, `Rain in ${place}?`, {
        log: () => {},
        ask: async (_p: string, system: string) => {
          asked.push(system);
          return system === logic.OWN_NAME_SYSTEM ? line : 'A';
        },
      });
      return {
        text: (out as { text: string }).text,
        asked: asked.includes(logic.OWN_NAME_SYSTEM),
      };
    };
    const as = (place: string) => ({ text: weatherPhrase(place, 'tomorrow'), asked: true });
    // Not in the list under that name, by its English or its own name.
    expect(await named('Neapel', 'Neapel | Naples | Napoli | IT')).toEqual(as('Naples, IT'));
    expect(await named('Colonia', 'Colonia | Cologne | Köln | DE')).toEqual(as('Köln, DE'));
    // The list has it by its longer official name.
    expect(await named('Francfort', 'Francfort | Frankfurt | Frankfurt | DE')).toEqual(
      as('Frankfurt am Main, DE'),
    );
    // A slip, a town the list does not have in that country, a small one, no line: as said.
    expect(await named('Sheffeld', 'Sheffield | Sheffield | Sheffield | GB')).toEqual(
      as('Sheffeld'),
    );
    expect(await named('Zorbleton', 'Zorbleton | Naples | Napoli | GB')).toEqual(as('Zorbleton'));
    expect(await named('Zorbleton', 'Zorbleton | Keswick | Keswick | GB')).toEqual(as('Zorbleton'));
    expect(await named('Zorbleton', 'NONE')).toEqual(as('Zorbleton'));
    // A big town is not asked about.
    expect((await named('Leeds', 'Leeds | Naples | Napoli | IT')).asked).toBe(false);
  });

  it('the letter is one of two', () => {
    expect(logic.parsePlaceName(' A')).toBe(true);
    expect(logic.parsePlaceName('B.')).toBe(false);
    expect(logic.parsePlaceName('Maybe')).toBeNull();
    expect(logic.placeInDoubt('Leeds', 'rain in Leeds?', 500_000)).toBe(false);
    expect(logic.placeInDoubt('Keswick', 'rain in keswick?', 4_500)).toBe(true);
    expect(logic.placeInDoubt('here', 'rain tomorrow?', null)).toBe(false);
  });
});
