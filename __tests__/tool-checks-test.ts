/**
 * Checks in code after the model chose a tool and filled it (phone, Pixel 5, 30 Nov): a negative
 * timer is refused plainly, a made-up language isn't translated, a cooking conversion is
 * approximate, a named list keeps its name, and the date tool reads holidays.
 */
import { setActivitySink } from '@/engine/activity';
import { planIntent } from '@/engine/actions';
import { runTool } from '@/engine/tools';
import { validateCall } from '@/engine/tools-logic';
import { parseReminderRequest } from '@/memory/followup-logic';

jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Share: { share: jest.fn() },
  Linking: { openURL: async () => {} },
  PermissionsAndroid: { check: async () => true },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/interpreter', () => ({ openInterpreter: jest.fn(() => 'interpreting') }));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn(async () => null) }));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
jest.mock('@/engine/reminders-tool', () => ({
  addToAppleReminders: async () => null,
  remindersTool: jest.fn(),
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const NOW = new Date(2026, 10, 30, 9, 0);
const ctx = { log: () => {}, now: NOW };

beforeAll(() => setActivitySink(async () => {}));
afterAll(() => setActivitySink(null));
beforeEach(() => jest.mocked(planIntent).mockClear());

describe('timer', () => {
  it('keeps a negative length the model gave, and says plainly it cannot be set', async () => {
    const v = validateCall({ tool: 'timer', args: { minutes: -5 } });
    expect(v).toEqual({ ok: true, args: { minutes: -5 } });
    const out = await runTool(
      'timer',
      { minutes: -5 },
      'Set a timer for minus 5 minutes',
      ctx,
      NOW,
    );
    expect(out).toEqual({
      kind: 'reply',
      text: "I can't set a timer for a negative time. Say how long it should run, like 5 minutes.",
    });
    expect(planIntent).not.toHaveBeenCalled();
  });
  it('refuses when the request said minus and the model passed the number alone', async () => {
    const out = await runTool('timer', { minutes: 5 }, 'Set a timer for minus 5 minutes', ctx, NOW);
    expect(out).toMatchObject({ kind: 'reply', text: expect.stringMatching(/negative/) });
    expect(planIntent).not.toHaveBeenCalled();
  });
  it('sets a real timer as before', async () => {
    await runTool('timer', { minutes: 5 }, 'Set a 5-minute timer', ctx, NOW);
    expect(planIntent).toHaveBeenCalledWith({ type: 'timer', seconds: 300, label: '' }, NOW);
  });
});

describe('translate', () => {
  it('says it cannot translate into a made-up language', async () => {
    const out = await runTool(
      'translate',
      { text: 'hello', to: 'Klingon' },
      'Translate this into Klingon: hello',
      ctx,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'reply', text: expect.stringMatching(/made-up language/) });
  });
  it('translates into a real one', async () => {
    expect(await runTool('translate', { text: 'hello', to: 'French' }, 'q', ctx, NOW)).toEqual({
      kind: 'translate',
      text: 'hello',
      to: 'French',
    });
  });
});

describe('convert and date', () => {
  it('gives cups of flour in grams, approximately', async () => {
    const out = await runTool(
      'convert',
      { amount: 3, from: 'cups', to: 'grams' },
      'Convert 3 cups of flour to grams',
      ctx,
      NOW,
    );
    expect(out).toMatchObject({ text: expect.stringMatching(/about 380 grams.*approximate/) });
  });
  it('says why a volume to a weight needs a known ingredient; nonsense is still refused', async () => {
    expect(
      await runTool(
        'convert',
        { amount: 3, from: 'cups', to: 'grams' },
        'cups of gravel',
        ctx,
        NOW,
      ),
    ).toMatchObject({ text: expect.stringMatching(/depends on the ingredient/) });
    expect(
      await runTool('convert', { amount: 1, from: 'parsecs', to: 'teaspoons' }, 'q', ctx, NOW),
    ).toEqual({ kind: 'reply', text: "I can't convert between those units." });
  });
  it('works out the days until Christmas', async () => {
    expect(await runTool('date', { ask: 'days_until', date: 'Christmas' }, 'q', ctx, NOW)).toEqual({
      kind: 'reply',
      text: '25 days until Friday 25 December 2026.',
    });
  });
});

describe('a named list', () => {
  it('keeps the list in the item, so reading that list finds it (phone, 30 Nov)', async () => {
    const out = await runTool(
      'todo_list',
      { do: 'add', title: 'eggs' },
      'Add eggs to my shopping list',
      ctx,
      NOW,
    );
    expect(out).toEqual({ kind: 'rules', text: 'remind me to eggs (shopping list)' });
    expect(parseReminderRequest('remind me to eggs (shopping list)', NOW)?.title).toBe(
      'Eggs (shopping list)',
    );
  });
  it('adds to the to-do list itself unmarked', async () => {
    expect(
      await runTool(
        'todo_list',
        { do: 'add', title: 'stamps' },
        'Add stamps to my to-do list',
        ctx,
        NOW,
      ),
    ).toEqual({ kind: 'rules', text: 'remind me to stamps' });
  });
});
