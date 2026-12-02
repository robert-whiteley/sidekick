/**
 * The routine tool has its own handler (phone, vc13: "Every weekday at 8am, tell me the weather"
 * went through the rules, which answered it as a weather question), and Off the record something
 * to remember goes to the answer, so the off-the-record chat holds it.
 */
import { runTool } from '@/engine/tools';
import { routineTool } from '@/engine/routines-tool';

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
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn(async () => null) }));
jest.mock('@/memory/store', () => ({ saveFact: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
jest.mock('@/engine/routines-tool', () => ({
  routineTool: jest.fn(async () => ({ kind: 'reply', text: 'card' })),
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

const NOW = new Date(2026, 10, 30, 9, 0);

it('a routine goes to the routine tool with what the model filled in, never to the rules', async () => {
  const out = await runTool(
    'routine',
    { do: 'add', when: 'every weekday at 8am', instruction: 'tell me the weather' },
    'Every weekday at 8am, tell me the weather',
    { now: NOW, offRecord: true },
    NOW,
  );
  expect(out).toEqual({ kind: 'plan', plan: { kind: 'reply', text: 'card' } });
  expect(jest.mocked(routineTool).mock.calls[0]).toEqual([
    { do: 'add', when: 'every weekday at 8am', instruction: 'tell me the weather' },
    'Every weekday at 8am, tell me the weather',
    expect.any(Function),
    NOW,
    true,
  ]);
  // Not from a routine's own run.
  expect(await runTool('routine', { do: 'show' }, 'x', { routine: true }, NOW)).toBeNull();
});

it('Off the record, something to remember is answered in the chat, not refused', async () => {
  const q = 'Remember my test locker code is 4321';
  expect(
    await runTool(
      'remember',
      { do: 'remember', fact: 'my locker code is 4321' },
      q,
      { offRecord: true },
      NOW,
    ),
  ).toBeNull();
});
