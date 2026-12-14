import {
  fillPrompt,
  narrowedSpec,
  KEEP_VALUES,
  LONG_VALUES,
  TOOLS,
} from '../src/engine/tools-logic';

const tool = (n: string) => TOOLS.find((t) => t.name === n)!;
const NOW = new Date(2026, 11, 13, 12, 0);

describe('the first fill prompt of a tool with a very long list of values', () => {
  test('app_setting keeps the nearest settings, the groups and all, and is much shorter', () => {
    const q = 'turn off the vibration when I send a message';
    const full = tool('app_setting').args.setting.values!;
    const cut = narrowedSpec(tool('app_setting'), q).args.setting.values!;
    expect(full.length).toBeGreaterThan(LONG_VALUES);
    expect(cut).toContain('vibrate');
    expect(cut).toContain('all');
    expect(cut.length).toBeLessThanOrEqual(KEEP_VALUES + 12);
    expect(fillPrompt(q, NOW, tool('app_setting')).length).toBeLessThan(
      fillPrompt('zzz qqq', NOW, tool('app_setting')).length * 0.6,
    );
  });

  test('help narrows the same way and keeps its parts', () => {
    const cut = narrowedSpec(tool('help'), 'what does the app lock do').args.about.values!;
    expect(cut).toContain('app_lock');
    expect(cut).toContain('features');
  });

  test('a request that shares no word with any setting is not narrowed', () => {
    const t = tool('app_setting');
    expect(narrowedSpec(t, 'zzz qqq xxx')).toBe(t);
  });

  test('a tool with short lists is never touched', () => {
    const t = tool('look');
    expect(narrowedSpec(t, 'what is this')).toBe(t);
  });

  test('the checking schema still holds every value', () => {
    const q = 'turn off vibrate';
    narrowedSpec(tool('app_setting'), q);
    expect(tool('app_setting').args.setting.values!.length).toBeGreaterThan(100);
  });
});
