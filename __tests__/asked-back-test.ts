/**
 * A reply to what the app asked back finishes that request, in any language, and an alarm moved in
 * words has the alarm's own card (Pixel 5, 22 Dec, build 59f74444, section C rows 5 and 6).
 */
import { askedBack, askedField, finishAsked, onlyClock } from '@/engine/asked-back';
import { ASK_REMIND_WHEN, ASK_REMINDER_STOP, ASK_WHO } from '@/engine/clarify-logic';
import { QUESTION_WINDOW_MS } from '@/engine/pending-question';
import { ASK_ALARM_TIME } from '@/engine/tool-fit-logic';
import { runTool } from '@/engine/tools';

const mockGate = jest.fn();
const mockIntent = jest.fn();
let mockNext: number | undefined;
jest.mock('@/engine/approvals', () => ({ gateTool: (...a: unknown[]) => mockGate(...a) }));
jest.mock('react-native', () => ({ Platform: { OS: 'android' }, Linking: { openURL: async () => {} }, PermissionsAndroid: { check: async () => true } })); // prettier-ignore
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(async () => ({ text: '' })) }));
jest.mock('@/engine/interpreter', () => ({}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({
  planIntent: async (i: unknown) => {
    mockIntent(i);
    return { kind: 'reply', text: 'ok' };
  },
}));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/integrations/phone-status', () => ({ nextAlarmAt: () => mockNext }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
jest.mock('@/engine/location', () => ({ nearbyPlaces: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: { kvGet: () => null, kvSet: () => {} } })); // prettier-ignore
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const T = 1_000_000;
const NOW = new Date(2026, 11, 22, 18, 50);

describe('what the app asked back', () => {
  beforeEach(() => {
    askedBack.clear();
    mockGate.mockReset().mockResolvedValue({ ok: true, request: null });
  });

  test('is kept with its tool and what it asked for, once and for a few minutes', () => {
    askedBack.set('alarm', { days: 'weekdays' }, 'Svegliami domani', ASK_ALARM_TIME, T);
    expect(askedBack.take(T + 1000)).toMatchObject({ tool: 'alarm', field: 'time' });
    expect(askedBack.take(T + 1000)).toBeNull();
    askedBack.set('alarm', {}, 'q', ASK_ALARM_TIME, T);
    expect(askedBack.take(T + QUESTION_WINDOW_MS + 1)).toBeNull();
    askedBack.set('alarm', {}, 'q', 'Alarm set.', T);
    expect(askedBack.take(T)).toBeNull();
    expect(askedField('message', ASK_WHO)).toBe('to');
    expect(askedField('reminder', ASK_REMIND_WHEN)).toBe('when');
  });

  const alarm = { tool: 'alarm', args: { do: 'set', days: 'weekdays', label: '' }, question: 'Svegliami nei giorni feriali', ask: ASK_ALARM_TIME, field: 'time' }; // prettier-ignore

  test('a time in digits finishes the alarm with no pass asking whether it is a reply', async () => {
    const isReply = jest.fn(async () => false);
    const fill = jest.fn(async () => ({ do: 'set', time: '08:30', days: 'Mon' }));
    const done = await finishAsked(alarm, '8:30', { isReply, fill });
    expect(done?.args).toEqual({ do: 'set', time: '08:30', days: 'weekdays' });
    expect(isReply).not.toHaveBeenCalled();
    expect(fill).toHaveBeenCalledWith({ q: alarm.question, a: ASK_ALARM_TIME });
  });

  test('an answer in words is the model’s to recognise, another request is left alone', async () => {
    const fill = jest.fn(async () => ({ time: '08:30' }));
    const yes = { isReply: async () => true, fill };
    expect((await finishAsked(alarm, 'alle otto e mezza', yes))?.args.time).toBe('08:30');
    fill.mockClear();
    const no = { isReply: async () => false, fill };
    expect(await finishAsked(alarm, 'Che tempo fa domani?', no)).toBeNull();
    expect(fill).not.toHaveBeenCalled();
  });

  test('a last day given when asked ends the repeat, and never starts it', async () => {
    const r = await runTool('reminder', { what: 'stretch', when: '3pm', repeat: 'daily', until: 'whenever' }, 'Remind me to stretch every day at 3pm until whenever', {} as never, NOW); // prettier-ignore
    expect(r).toMatchObject({ text: ASK_REMINDER_STOP, asks: { tool: 'reminder' } });
    const asks = (r as { asks: { tool: string; args: Record<string, unknown> } }).asks;
    const w = { ...asks, question: 'q', ask: ASK_REMINDER_STOP, field: askedField('reminder', ASK_REMINDER_STOP)! }; // prettier-ignore
    const o = { isReply: async () => true, fill: async () => ({ what: '31 March', when: '31 March' }) }; // prettier-ignore
    expect((await finishAsked(w, '31 March', o))?.args).toEqual({ what: 'stretch', when: '3pm', repeat: 'daily', until: '31 March' }); // prettier-ignore
  });

  test('a reply that gives nothing for what was asked is sorted as usual', async () => {
    const o = { isReply: async () => true, fill: async () => ({ do: 'set' }) };
    expect(await finishAsked(alarm, 'lascia stare', o)).toBeNull();
  });

  test('the person named replaces the one that was not known, the rest stands', async () => {
    const w = { tool: 'message', args: { to: 'him', text: 'I am late' }, question: 'Text him I am late', ask: ASK_WHO, field: 'to' }; // prettier-ignore
    const o = { isReply: async () => true, fill: async () => ({ to: 'Noor', text: 'Noor' }) };
    expect((await finishAsked(w, 'Noor', o))?.args).toEqual({ to: 'Noor', text: 'I am late' });
  });

  test.each(['8:30', '8.30', '7', '20 Uhr', '8:30 pm', '午後8時', '8h30', 'at 8:30'])(
    'only a clock: %s',
    (s) => expect(onlyClock(s)).toBe(true),
  );
  test.each(['Set a timer for 8 minutes', 'What is 8:30 in Tokyo?', 'Friday at 8:30', '45', 'no'])(
    'not only a clock: %s',
    (s) => expect(onlyClock(s)).toBe(false),
  );
});

describe('an alarm changed in words', () => {
  const MOVE = 'If my next alarm is before 6, move it to 6:15';
  beforeEach(() => {
    mockGate.mockReset().mockResolvedValue({ ok: true, request: null });
    mockIntent.mockReset();
    mockNext = new Date(2026, 11, 23, 5, 0).getTime();
  });

  test('asks back with the call it stopped, for the reply to finish', async () => {
    const r = await runTool('alarm', { do: 'set' }, 'Set an alarm', {} as never, NOW);
    expect(r).toMatchObject({ text: ASK_ALARM_TIME, asks: { tool: 'alarm', args: { do: 'set' } } });
  });

  test.each(['answer', 'move_event', 'alarm'])(
    'a move the sorter sent to %s has one alarm card, with both times',
    async (tool) => {
      await runTool(tool, { do: 'set', time: '06:15' }, MOVE, {} as never, NOW);
      expect(mockGate).toHaveBeenCalledTimes(1);
      expect(mockGate.mock.calls[0].slice(0, 2)).toEqual([
        'alarm',
        { do: 'set', time: '06:15', replaces: '05:00' },
      ]);
      expect(mockIntent.mock.calls.map(([i]) => i.type)).toEqual(['cancelAlarm', 'alarm']);
    },
  );

  test('not tapped: neither alarm is touched', async () => {
    mockGate.mockResolvedValue({ ok: false, text: 'Okay, I didn’t do that.' });
    await runTool('move_event', {}, MOVE, {} as never, NOW);
    expect(mockIntent).not.toHaveBeenCalled();
  });

  test('none set, or not before that: said, with no card', async () => {
    mockNext = 0;
    await runTool('move_event', {}, MOVE, {} as never, NOW);
    mockNext = new Date(2026, 11, 23, 7, 0).getTime();
    await runTool('move_event', {}, MOVE, {} as never, NOW);
    expect(mockGate).not.toHaveBeenCalled();
    expect(mockIntent).not.toHaveBeenCalled();
  });

  test('a wake-up the sorter sent to the reminder list has the alarm’s card', async () => {
    await runTool('reminder', { what: 'x' }, 'Wake me up at 5:40 on weekdays', {} as never, NOW);
    expect(mockGate.mock.calls.map((c) => c[0])).toEqual(['alarm']);
    expect(mockIntent.mock.calls[0][0]).toMatchObject({ type: 'alarm', hour: 5, minute: 40 });
  });

  test('a call for nobody asks who, in a routine too, and shows no card', async () => {
    const run = (routine: boolean) => runTool('call', { to: '' }, 'Ring them', { routine });
    expect(await run(false)).toMatchObject({
      kind: 'reply',
      text: ASK_WHO,
      asks: { tool: 'call' },
    });
    expect(await run(true)).toEqual({ kind: 'reply', text: ASK_WHO });
    expect(mockGate).not.toHaveBeenCalled();
  });
});
