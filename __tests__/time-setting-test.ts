/** Sidekick's own hours, set by a request a time pulled to a reminder (time-setting-logic.ts). */
import { settingById } from '@/engine/settings-registry';
import {
  parseTimeSetting,
  switchOfTime,
  timeSettingArgs,
  timeSettingsIn,
} from '@/engine/time-setting-logic';
import { namesInEveryLanguage } from '@/i18n/names';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const START = settingById('work_hours_start')!;
const END = settingById('work_hours_end')!;

it('looks only where such a setting is named, in every language of the app', () => {
  const names = namesInEveryLanguage('Working hours');
  expect(names.length).toBe(9);
  for (const n of names)
    expect({ n, ids: timeSettingsIn(`(${n}) 8:30`).map((d) => d.id) }).toEqual({
      n,
      ids: ['work_hours_start', 'work_hours_end'],
    });
  expect(timeSettingsIn('Remind me to leave at 8:30')).toEqual([]);
});

it('one letter names the setting, or something else', () => {
  expect(parseTimeSetting('A', [START, END])?.id).toBe('work_hours_start');
  expect(parseTimeSetting('B.', [START, END])?.id).toBe('work_hours_end');
  for (const r of ['C', '', 'Both']) expect(parseTimeSetting(r, [START, END])).toBeNull();
});

it('takes the one clock time written, and leaves the rest to the argument step', () => {
  expect(timeSettingArgs(START, 'start 7:45')).toEqual({
    do: 'set',
    setting: 'work_hours_start',
    value: '07:45',
  });
  expect(timeSettingArgs(END, 'end 5:15')?.value).toBe('17:15');
  expect(timeSettingArgs(END, 'end 18:00')?.value).toBe('18:00');
  expect(timeSettingArgs(START, 'from 9:00 to 17:00')).toBeNull();
  expect(timeSettingArgs(START, 'half eight')).toBeNull();
});

it('knows the switch the hours belong to', () => {
  expect(switchOfTime(START)?.id).toBe('work_hours');
  expect(switchOfTime(settingById('work_hours')!)).toBeUndefined();
});
