/** "Say who is calling" read after the picks it strays to (src/engine/caller-pick-logic.ts). */
import {
  CALLER_STRAYS,
  CALLER_SYSTEM,
  callerArgs,
  mayBeCallerCall,
  parseCaller,
  PAST_SYSTEM,
  readCaller,
} from '@/engine/caller-pick-logic';
import { fillCall } from '@/engine/fill-call';
import { settingById } from '@/engine/settings-registry';
import { TOOLS, validateCall } from '@/engine/tools-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

/** The argument step with [filled] as its reply and [letter] as the narrow question's. */
const run = (tool: string, filled: string, letter: string, contacts = 0) => {
  const asked: string[] = [];
  return fillCall('(a request)', tool, {
    now: new Date(2026, 10, 28, 10, 0),
    contacts: async () => contacts,
    ask: async (_p, system) => {
      asked.push(system === CALLER_SYSTEM ? 'caller' : 'fill');
      return system === CALLER_SYSTEM ? letter : filled;
    },
  }).then((g) => ({ tool: g?.tool, args: g?.args, narrow: asked.includes('caller') }));
};

it('reads one letter, and nothing else', () => {
  expect(parseCaller('A')).toBe('on');
  expect(parseCaller(' "B"')).toBe('off');
  for (const r of ['C.', 'D', 'E']) expect(parseCaller(r)).toBe(false);
  expect(parseCaller('Announce')).toBeNull();
  expect(parseCaller('')).toBeNull();
});

it('an on is read once more: a question about what has happened turns nothing on', async () => {
  const read = async (first: string, second: string) => {
    let asked = 0;
    const to = await readCaller('zzz', async (_p, system) => {
      asked++;
      return system === PAST_SYSTEM ? second : first;
    });
    return [to, asked];
  };
  expect(await read('A', 'A')).toEqual([null, 2]);
  expect(await read('A', 'B')).toEqual(['on', 2]);
  expect(await read('A', '')).toEqual(['on', 2]);
  expect(await read('B', 'A')).toEqual(['off', 1]);
  expect(await read('C', 'A')).toEqual([null, 1]);
});

it('its call is the setting’s own, as the schema takes it', () => {
  for (const to of ['on', 'off'] as const)
    expect(validateCall({ tool: 'app_setting', args: callerArgs(to) })).toEqual({
      ok: true,
      args: callerArgs(to),
    });
  expect(settingById('say_who_is_calling')?.type).toBe('boolean');
});

it('another setting of Sidekick’s own is looked at only when it speaks or is about calls', async () => {
  const speak = '{"do": "off", "setting": "speak_answers"}';
  expect(await run('app_setting', speak, 'B')).toMatchObject({ args: callerArgs('off') });
  expect(await run('app_setting', speak, 'C')).toMatchObject({
    args: { do: 'off', setting: 'speak_answers' },
  });
  expect(await run('app_setting', '{"do": "off", "setting": "online_lookup"}', 'B')).toMatchObject({
    narrow: false,
  });
});

it('every stray is a tool', () => {
  const names = TOOLS.map((t) => t.name);
  expect([...CALLER_STRAYS].filter((t) => !names.includes(t))).toEqual([]);
});

it('a ringer made silent is Sidekick’s setting when the request is about the names', async () => {
  const ringer = '{"setting": "ringer", "change": "silent"}';
  expect(await run('phone_setting', ringer, 'B')).toEqual({
    tool: 'app_setting',
    args: callerArgs('off'),
    narrow: true,
  });
  for (const letter of ['C', ''])
    expect(await run('phone_setting', ringer, letter)).toMatchObject({
      tool: 'phone_setting',
      args: { setting: 'ringer', change: 'silent' },
    });
});

it('a setting that makes no sound and a call to someone known take no pass', async () => {
  expect(await run('phone_setting', '{"setting": "torch", "on": true}', 'B')).toMatchObject({
    tool: 'phone_setting',
    narrow: false,
  });
  expect(await run('call', '{"to": "Mia"}', 'A', 1)).toMatchObject({ tool: 'call', narrow: false });
  expect(await run('call', '{"to": "whoever calls me"}', 'A')).toMatchObject({
    tool: 'app_setting',
    args: callerArgs('on'),
  });
  // Nobody named: it would ring the last caller back.
  expect(await run('call', '{"none": true}', 'A')).toMatchObject({ tool: 'app_setting' });
  expect(await run('call', '{"none": true}', 'C')).toMatchObject({ tool: 'call_back' });
  expect(mayBeCallerCall('call', { tool: 'call', args: { to: '01632 960001' } }, false)).toBe(
    false,
  );
});

it('looks again at a routine only when it says no when', () => {
  const add = { do: 'add', instruction: 'x' };
  expect(mayBeCallerCall('routine', { tool: 'routine', args: add })).toBe(true);
  expect(mayBeCallerCall('routine', { tool: 'routine', args: { ...add, when: 'at 6pm' } })).toBe(
    false,
  );
  expect(mayBeCallerCall('routine', { tool: 'routine', args: { do: 'list' } })).toBe(false);
});
