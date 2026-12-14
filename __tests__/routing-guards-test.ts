import { catchUpIsNotifications, oneOffStateIsSetting } from '../src/engine/decide-logic';

const routine = { kind: 'do', tool: 'routine' } as const;
const recap = { kind: 'do', tool: 'recap' } as const;
const answer = { kind: 'answer' } as const;
const missed = { kind: 'do', tool: 'missed' };

describe('screen brightness needs the screen named, or nothing named', () => {
  const phone = { kind: 'do', tool: 'phone_setting' } as const;
  it.each([
    'Switch off the bedroom lamp until seven',
    'Turn the study lights off for two hours',
    'Turn off the hallway lights until half past ten',
    'Put the garden spotlight off for the rest of the evening',
  ])('a named thing is the home, not the phone: %s', (q) => {
    expect(oneOffStateIsSetting(phone, q)).toEqual({ kind: 'do', tool: 'smart_home' });
  });
  it.each([
    'Turn off the screen until six',
    'Turn down the display brightness for an hour',
    'Turn it off until six',
  ])('screen named or nothing named stays the phone: %s', (q) => {
    expect(oneOffStateIsSetting(phone, q)).toBe(phone);
  });
});

describe('a one-off state change with an end time is a setting, not a routine', () => {
  it.each([
    ['Put my phone on vibrate for the next three hours', { setting: 'ringer', change: 'vibrate' }],
    ['Disable Bluetooth until a quarter past nine tonight', { setting: 'bluetooth', on: false }],
    ['Please enable airplane mode overnight', { setting: 'airplane', on: true }],
    ['Switch the hotspot off for forty minutes', { setting: 'hotspot', on: false }],
    ['Silence the ringer until lunchtime', { setting: 'ringer', change: 'silent' }],
    ['Turn off mobile data for the rest of the evening', { setting: 'internet', on: false }],
  ])('%s', (q, args) => {
    expect(oneOffStateIsSetting(routine, q)).toEqual({ kind: 'do', tool: 'phone_setting', args });
  });

  it.each([
    'Turn off the ringer every night at ten',
    'Silence my phone on weekdays until 9',
    'Switch on silent mode whenever I get to the office',
    'Mute my phone when a call comes from Sam until I say',
    'Turn on the torch and tell me the weather until five',
    'Remind me to switch off the oven until then',
    'Read me the headlines at 8 tonight',
  ])('stays a routine: %s', (q) => {
    expect(oneOffStateIsSetting(routine, q)).toBe(routine);
  });

  it('is rescued from every tool it strays to, when the request names the setting', () => {
    for (const d of [
      { kind: 'do', tool: 'reminder' },
      { kind: 'do', tool: 'smart_home' },
      { kind: 'do', tool: 'phone_setting' },
      { kind: 'do', tool: 'todo_list' },
      { kind: 'answer' },
    ] as const)
      expect(oneOffStateIsSetting(d, 'Disable Wi-Fi for the next ninety minutes')).toEqual({
        kind: 'do',
        tool: 'phone_setting',
        args: { setting: 'wifi', on: false },
      });
  });

  it('a smart-home or other pick that names no phone setting is left alone', () => {
    const home = { kind: 'do', tool: 'smart_home' } as const;
    expect(oneOffStateIsSetting(home, 'Turn off the kitchen lights until six')).toBe(home);
    expect(oneOffStateIsSetting(home, 'Mute the television for an hour')).toBe(home);
  });

  it('two settings named, or an unplain value: the model fills, the pick is the setting', () => {
    expect(oneOffStateIsSetting(routine, 'Turn off Wi-Fi and Bluetooth until noon')).toEqual({
      kind: 'do',
      tool: 'phone_setting',
    });
  });

  it('only changes the picks it knows to stray', () => {
    const photo = { kind: 'do', tool: 'edit_photo' } as const;
    expect(oneOffStateIsSetting(photo, 'Silence the ringer until noon')).toBe(photo);
  });
});

describe('a catch-up with no topic prefers the notifications summary', () => {
  it.each(['Bring me up to speed', 'Fill me in', 'Catch us up please', 'What have I missed?'])(
    'with no chat to recap: %s',
    (q) => {
      expect(catchUpIsNotifications(recap, q, false)).toEqual(missed);
      expect(catchUpIsNotifications(answer, q, false)).toEqual(missed);
    },
  );

  it('with a chat going, an evident away context still goes to the notifications', () => {
    expect(
      catchUpIsNotifications(recap, 'While I was on the plane, bring me up to speed', true),
    ).toEqual(missed);
    expect(catchUpIsNotifications(answer, "I'm back from lunch, catch me up", true)).toEqual(
      missed,
    );
  });

  it('with a chat going and nothing said of being away, the sorter stands', () => {
    expect(catchUpIsNotifications(recap, 'Bring me up to speed', true)).toBe(recap);
  });

  it.each([
    'Catch me up on the football',
    'Bring me up to speed about the budget talks',
    'Fill me in on our chat so far',
    'Get me up at seven',
    'Wake me up',
  ])('a topic, or no catch-up, is left alone: %s', (q) => {
    expect(catchUpIsNotifications(recap, q, false)).toBe(recap);
  });

  it('only changes a recap or an answer', () => {
    const tool = { kind: 'do', tool: 'calendar' } as const;
    expect(catchUpIsNotifications(tool, 'Bring me up to speed', false)).toBe(tool);
  });
});
