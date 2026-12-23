import {
  cannotEndNote,
  namesAnEnd,
  phoneSettingByCode,
  settingEnd,
  settingEndAsked,
} from '../src/integrations/setting-end';

// Monday 14 December 2026, 14:10 local.
const now = new Date(2026, 11, 14, 14, 10);
const at = (h: number, m = 0, addDays = 0) => new Date(2026, 11, 14 + addDays, h, m).getTime();

describe('where a change ends, however it is said', () => {
  it.each([
    ['Silence the ringer until 5pm', at(17)],
    ['Disable Bluetooth until a quarter past nine tonight', at(21, 15)],
    ['Mute the phone until 9', at(21)],
    ['Mute the phone until 1:30', at(1, 30, 1)],
    ['Turn off sync until tomorrow morning at 8', at(8, 0, 1)],
    ['Mute it till midnight', at(23, 59)],
    ['Silence it until 7 tomorrow morning', at(7, 0, 1)],
    ['Silence it for the next two hours', now.getTime() + 2 * 3_600_000],
    ['Silence it for an hour', now.getTime() + 3_600_000],
    ['Silence it for half an hour', now.getTime() + 1_800_000],
    ['Silence it for ninety minutes', now.getTime() + 90 * 60_000],
    ['Silence it for a fortnight of minutes', null],
    ['Silence it for 45 minutes', now.getTime() + 45 * 60_000],
    ['Silence it for a couple of hours', now.getTime() + 2 * 3_600_000],
    ['Silence it for the rest of the evening', at(22)],
    ['Switch airplane mode on overnight', at(7, 0, 1)],
  ])('%s', (q, expected) => {
    expect(settingEnd(q, now)).toBe(expected);
  });

  it('no end, or one it cannot read, is null', () => {
    expect(settingEnd('Silence the ringer', now)).toBeNull();
    expect(settingEnd('Mute the ringer until I say so', now)).toBeNull();
    expect(namesAnEnd('Mute the ringer until I say so')).toBe(true);
    expect(namesAnEnd('Mute the ringer')).toBe(false);
  });
});

describe('the setting and its value, by code when plain', () => {
  it.each([
    ['Mute the ringer', { setting: 'ringer', change: 'silent' }],
    ['Unmute my phone', { setting: 'ringer', change: 'ring' }],
    ['Put the phone on vibrate', { setting: 'ringer', change: 'vibrate' }],
    ['Turn Wi-Fi off', { setting: 'wifi', on: false }],
    ['Enable Bluetooth', { setting: 'bluetooth', on: true }],
    ['Turn on do not disturb', { setting: 'dnd', on: true }],
    ['Switch off flight mode', { setting: 'airplane', on: false }],
    ['Turn the flashlight on', { setting: 'torch', on: true }],
    ['Disable auto-rotate', { setting: 'auto_rotate', on: false }],
  ])('%s', (q, args) => {
    expect(phoneSettingByCode(q)).toEqual(args);
  });

  it('none, two settings or no clear value are left to the model', () => {
    expect(phoneSettingByCode('Turn the kitchen lights off')).toBeNull();
    expect(phoneSettingByCode('Turn off Wi-Fi and Bluetooth')).toBeNull();
    expect(phoneSettingByCode('Do something with Bluetooth')).toBeNull();
    expect(phoneSettingByCode('Switch Bluetooth on and off')).toBeNull();
  });
});

describe('what is said when the change cannot be undone by Sidekick', () => {
  it('names the time and offers the reminder', () => {
    const note = cannotEndNote('Wi-Fi', at(18, 30));
    expect(note).toContain('18:30');
    expect(note).toContain('remind me at 18:30');
  });
  it('says nothing without an end', () => {
    expect(cannotEndNote('Wi-Fi', null)).toBe('');
  });
});

describe('an hour said with no number', () => {
  const model = (letter: string) => async (p: string) =>
    p.includes('The letter:') ? letter : '60';
  it.each([
    ['Mach das WLAN die nächste Stunde aus', 'B'],
    // Read as a part of the day: hours named with no number are still a length.
    ['Éteins le Bluetooth pour l’heure qui vient', 'C'],
  ])('%s', async (q, letter) => {
    expect(await settingEndAsked(q, now, model(letter))).toBe(now.getTime() + 3_600_000);
  });

  it('a part of the day with no hour named is not made a length', async () => {
    expect(await settingEndAsked('Schalte das WLAN für den Abend aus', now, model('C'))).toBeNull();
  });
});
