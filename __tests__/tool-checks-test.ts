/**
 * Checks in code after the model chose a tool and filled it (phone, Pixel 5, 30 Nov): a negative
 * timer is refused plainly, a made-up language isn't translated, a cooking conversion is
 * approximate, a named list keeps its name, and the date tool reads holidays.
 */
import { setActivitySink } from '@/engine/activity';
import { planIntent } from '@/engine/actions';
import { runTool } from '@/engine/tools';
import { TOOLS, validateCall } from '@/engine/tools-logic';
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
// The approval gate is tested in approval-test.ts; here every call passes it.
jest.mock('@/engine/approvals', () => ({ gateTool: async () => ({ ok: true, request: null }) }));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn(async () => null) }));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
const mockCurrencyReply = jest.fn(async () => ({ text: 'money answer' }));
jest.mock('@/web/currency', () => ({
  currencyResult: (...a: unknown[]) => mockCurrencyReply(...(a as [])),
}));
const mockAddItems = jest.fn(async () => ({ kind: 'reply', text: 'added' }));
jest.mock('@/engine/reminders-tool', () => ({
  addToAppleReminders: async () => null,
  addItems: (...a: unknown[]) => mockAddItems(...(a as [])),
  remindersTool: jest.fn(),
}));
const mockForget = jest.fn(async () => ({ kind: 'reply', text: 'card' }));
jest.mock('@/engine/forget-tool', () => ({
  forgetTool: (...a: unknown[]) => mockForget(...(a as [])),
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
  it("hands money to the day's rates, units to the unit table", async () => {
    const money = await runTool(
      'convert',
      { amount: 100, from: 'dollars', to: 'euros' },
      'How much is 100 dollars in euros?',
      ctx,
      NOW,
    );
    expect(mockCurrencyReply).toHaveBeenCalledWith(100, 'USD', 'EUR');
    expect(money).toEqual({ kind: 'reply', text: 'money answer' });
    mockCurrencyReply.mockClear();
    // Pounds with a weight are a weight; no rates are asked for.
    const weight = await runTool('convert', { amount: 2, from: 'pounds', to: 'kg' }, '', ctx, NOW);
    expect(weight).toMatchObject({ text: expect.stringMatching(/kilogram/) });
    expect(mockCurrencyReply).not.toHaveBeenCalled();
  });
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
  it('"How many grams is 3 cups of flour?" (phone, vc13): the filled call reaches the table', async () => {
    const q = 'How many grams is 3 cups of flour?';
    for (const args of [
      { amount: 3, from: 'cups', to: 'grams' },
      { amount: '3', from: 'cups of flour', to: 'grams' },
      { amount: 3, from: 'US cups', to: 'g' },
      { amount: 3, from: 'cup', to: 'gram' },
    ]) {
      const v = validateCall({ tool: 'convert', args });
      expect(v.ok).toBe(true);
      const out = await runTool('convert', v.ok ? v.args : {}, q, ctx, NOW);
      expect(out).toMatchObject({ text: expect.stringMatching(/about 380 grams.*approximate/) });
    }
  });
  it('the catalog offers cooking amounts under convert, so the model picks it for them', () => {
    const spec = TOOLS.find((t) => t.name === 'convert')!;
    expect(spec.desc).toMatch(/cooking/);
  });
  it('works out the days until Christmas', async () => {
    // Read as what was asked (calendar-fit.ts): said as worked out.
    const asked = { ...ctx, ask: async () => 'A' };
    const call = { ask: 'days_until', date: 'Christmas' };
    expect(await runTool('date', call, 'q', asked, NOW)).toEqual({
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
    expect(out).toMatchObject({ kind: 'rules', text: 'remind me to eggs (shopping list)' });
    expect(parseReminderRequest('remind me to eggs (shopping list)', NOW)?.title).toBe(
      'Eggs (shopping list)',
    );
  });
  it('several things in one request are each added (phone, vc13: only the last was kept)', async () => {
    const q = 'Add test apples, test bread and test cheese to my shopping list';
    for (const title of ['test apples, test bread and test cheese', 'test cheese']) {
      mockAddItems.mockClear();
      expect(await runTool('todo_list', { do: 'add', title }, q, ctx, NOW)).toEqual({
        kind: 'plan',
        plan: { kind: 'reply', text: 'added' },
      });
      expect(mockAddItems.mock.calls[0]).toEqual([
        expect.arrayContaining([expect.stringMatching(/^test bread$/i)]),
        'shopping',
        '',
        NOW,
        undefined,
        expect.arrayContaining([expect.objectContaining({ dueAt: null })]),
      ]);
      expect((mockAddItems.mock.calls[0] as unknown[])[0]).toHaveLength(3);
    }
  });
  it("a title that came with the request's command keeps only the thing (Pixel 5, 8 Dec)", async () => {
    expect(
      await runTool(
        'todo_list',
        { do: 'add', title: 'Add water the test plants' },
        'Add water the test plants to my to-do list',
        ctx,
        NOW,
      ),
    ).toMatchObject({ kind: 'rules', text: 'remind me to Water the test plants' });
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
    ).toMatchObject({ kind: 'rules', text: 'remind me to stamps' });
  });
});

describe('forgetting (phone, vc13: a plain answer said it had forgotten)', () => {
  it('goes to the card, never to "Got it"', async () => {
    const out = await runTool(
      'remember',
      { do: 'forget', fact: 'my test locker code' },
      'Forget my test locker code',
      ctx,
      NOW,
    );
    expect(out).toEqual({ kind: 'plan', plan: { kind: 'reply', text: 'card' } });
    expect(mockForget.mock.calls[0]).toEqual([
      'my test locker code',
      'Forget my test locker code',
      expect.any(Function),
      { judged: false, pointed: false, last: undefined },
    ]);
    // The sorter's step asked already whether the request forgets the fact (decide.ts).
    await runTool(
      'remember',
      { do: 'forget', fact: 'Forget my test locker code', judged: true },
      'Forget my test locker code',
      ctx,
      NOW,
    );
    expect((mockForget.mock.calls[1] as unknown[])[3]).toMatchObject({ judged: true });
  });
});
