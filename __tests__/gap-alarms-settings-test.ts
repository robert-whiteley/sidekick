/**
 * Head-to-head gaps (D09-D13, D20): brightness all the way up, the tool's own name as an app,
 * and the alarm tool's next-alarm read.
 */
import { runTool } from '@/engine/tools';
import { setIntegrationsNative } from '@/integrations/native';
import { toolByName, validateCall } from '@/engine/tools-logic';

jest.mock('@/engine/approvals', () => ({ gateTool: async () => ({ ok: true, request: null }) }));
jest.mock('react-native', () => ({
  Platform: { OS: 'android' },
  Linking: { openURL: async () => {} },
  PermissionsAndroid: { check: async () => true },
}));
jest.mock('expo', () => ({ requireOptionalNativeModule: () => null }));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/interpreter', () => ({}));
jest.mock('@/engine/quick-commands', () => ({ runParsedCommand: jest.fn() }));
jest.mock('@/engine/app-settings', () => ({}));
jest.mock('@/engine/actions', () => ({ planIntent: jest.fn() }));
jest.mock('@/engine/online-queue', () => ({ navigateOffline: async () => null }));
jest.mock('@/integrations/extras', () => ({ runExtra: jest.fn() }));
jest.mock('@/memory/store', () => ({}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/activity', () => ({ searchActivity: jest.fn(), addActivity: jest.fn() }));
jest.mock('@/engine/location', () => ({ nearbyPlaces: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { extra: {} } } }));
jest.mock('expo-application', () => ({ nativeApplicationVersion: '2', nativeBuildVersion: '1' }));

describe('gap alarms and settings', () => {
  it('max brightness is 100 percent, not one step up', async () => {
    const setBrightness = jest.fn(() => true);
    setIntegrationsNative({
      setBrightness,
      canWriteSettings: () => true,
      brightness: () => 50,
    } as never);
    await runTool(
      'phone_setting',
      { setting: 'brightness', change: 'max' },
      'q',
      {} as never,
      new Date(),
    );
    expect(setBrightness).toHaveBeenCalledWith(100);
  });

  it('an app named after the tool is asked again', () => {
    expect(validateCall({ tool: 'open_app', args: { name: 'open_app' } })).toMatchObject({
      ok: false,
    });
    expect(validateCall({ tool: 'open_app', args: { name: 'Clock' } })).toMatchObject({ ok: true });
  });

  it('the alarm tool can read the next alarm', () => {
    expect(validateCall({ tool: 'alarm', args: { do: 'next' } })).toMatchObject({ ok: true });
    expect(toolByName('alarm')?.desc).toMatch(/the next/);
  });

  it('Do Not Disturb until a time hands the native side its end', async () => {
    const setDnd = jest.fn(() => true);
    setIntegrationsNative({ dndAccess: () => true, setDnd } as never);
    const now = new Date(2026, 11, 7, 22, 0);
    // The code compares the end with the clock: with the real clock past 8:00 on 8 Dec 2026 the end
    // is "in the past" and the test fails (it did from 8 Dec 2026, 08:00).
    const clock = jest.spyOn(Date, 'now').mockReturnValue(now.getTime());
    await runTool(
      'phone_setting',
      { setting: 'dnd', on: true },
      'Turn on Do Not Disturb until 8 tomorrow morning',
      { log: () => {} } as never,
      now,
    );
    expect(setDnd).toHaveBeenCalledWith(true, new Date(2026, 11, 8, 8, 0).getTime());
    await runTool(
      'phone_setting',
      { setting: 'dnd', on: true },
      'Do not disturb',
      { log: () => {} } as never,
      now,
    );
    expect(setDnd).toHaveBeenLastCalledWith(true, 0);
    clock.mockRestore();
  });

  it('"When is my next alarm?" with time unknown reads the next alarm (Pixel D19)', async () => {
    const out = await runTool(
      'alarm',
      { time: 'unknown' },
      'When is my next alarm?',
      { log: () => {} } as never,
      new Date(),
    );
    expect(out).not.toBeNull();
    expect(JSON.stringify(out)).not.toContain('"intent"');
  });
});
