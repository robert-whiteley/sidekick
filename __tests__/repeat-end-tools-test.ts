/**
 * A spoken request for a repeating reminder with an end ("until June") gets its end through the
 * reminder tool: the end goes with the request to the reminder reader, the start is read without
 * the end's words, words the time reader cannot read for the end are asked about, and on an
 * iPhone with Apple Reminders the repeat and the end go there (plan audit 21 Dec,
 * rm-monthly-recurrence).
 */
import { setActivitySink } from '@/engine/activity';
import { runTool } from '@/engine/tools';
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
const mockApple = jest.fn(async (..._a: unknown[]) => null);
jest.mock('@/engine/reminders-tool', () => ({
  addToAppleReminders: (...a: unknown[]) => mockApple(...a),
  remindersTool: jest.fn(),
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const NOW = new Date(2026, 11, 21, 12, 0);
const ctx = { log: () => {}, now: NOW };

beforeAll(() => setActivitySink(async () => {}));
afterAll(() => setActivitySink(null));

describe('reminder with an end', () => {
  it('the end goes with the request built from the arguments, not the request’s own words', async () => {
    const out = await runTool(
      'reminder',
      { what: 'pay rent', when: 'on the 1st at 9am', repeat: 'monthly', until: '30 June' },
      'Remind me to pay rent on the 1st of every month at 9am until 30 June',
      ctx,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'rules' });
    const r = out as { kind: 'rules'; text: string; until: number };
    expect(new Date(r.until)).toEqual(new Date(2027, 5, 30, 23, 59, 59, 999));
    expect(r.text).not.toMatch(/june/i);
    const parsed = parseReminderRequest(r.text, NOW)!;
    expect(parsed).toMatchObject({ title: 'Pay rent', repeat: 'monthly:1' });
    expect(new Date(parsed.dueAt!)).toEqual(new Date(2027, 0, 1, 9, 0));
  });

  it('end words the time reader cannot read are asked about', async () => {
    const out = await runTool(
      'reminder',
      { what: 'stretch', when: '3pm', repeat: 'daily', until: 'whenever I feel better' },
      'Remind me to stretch every day at 3pm until I feel better',
      ctx,
      NOW,
    );
    expect(out).toMatchObject({
      kind: 'reply',
      text: 'When should the reminder stop? Say a day, e.g. 31 March.',
    });
  });

  it('no end: the request’s own words are read, as before', async () => {
    const q = 'Remind me to pay rent on the 1st of every month at 9am';
    const out = await runTool(
      'reminder',
      { what: 'pay rent', when: 'on the 1st at 9am', repeat: 'monthly' },
      q,
      ctx,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'rules', text: q });
  });

  it('Apple Reminders gets the repeat and the end', async () => {
    await runTool(
      'reminder',
      { what: 'pay rent', when: 'on the 1st at 9am', repeat: 'monthly', until: '30 June' },
      'Remind me to pay rent on the 1st of every month at 9am until 30 June',
      ctx,
      NOW,
    );
    const call = mockApple.mock.calls.at(-1)!;
    expect(call.slice(0, 2)).toEqual(['pay rent', 'on the 1st at 9am']);
    expect(call[3]).toBe('monthly');
    expect(new Date(call[4] as number)).toEqual(new Date(2027, 5, 30, 23, 59, 59, 999));
  });
});
