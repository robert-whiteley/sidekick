import { ACCESS_SYSTEM, settledSetting, STOP_SYSTEM } from '@/engine/setting-fill-logic';
import { phoneSettingShown, requestFor } from '@/engine/approval-logic';
import { fillCall } from '@/engine/fill-call';
import {
  END_SYSTEM,
  ON_SYSTEM,
  ownArgs,
  parseState,
  settledChange,
  STATE_SYSTEM,
  SWITCH_SYSTEM,
} from '@/engine/phone-state-logic';

describe('a phone setting takes only its own values', () => {
  it('drops an end written as a level or as seconds', () => {
    expect(ownArgs({ setting: 'airplane', level: 20 })).toEqual({ setting: 'airplane' });
    expect(ownArgs({ setting: 'wifi', on: false, seconds: 1800 })).toEqual({
      setting: 'wifi',
      on: false,
    });
    expect(ownArgs({ setting: 'screen_timeout', seconds: 60, level: 3 })).toEqual({
      setting: 'screen_timeout',
      seconds: 60,
    });
    expect(ownArgs({ setting: 'volume', level: 40, stream: 'media' })).toEqual({
      setting: 'volume',
      level: 40,
      stream: 'media',
    });
  });
  it('a page that stands for a switch is the switch; a missing on or off is asked for', async () => {
    const asked: string[] = [];
    const as = (call: Record<string, unknown>, now = true, letters = ['A']) =>
      settledChange('zzz', call, now, async (_p, system) => {
        asked.push(system === ON_SYSTEM ? 'on' : system === SWITCH_SYSTEM ? 'which' : '?');
        return letters.shift() ?? '';
      });
    expect(await as({ setting: 'do_not_disturb', change: 'up' })).toEqual({ setting: 'dnd', on: true }); // prettier-ignore
    expect(await as({ setting: 'sound', seconds: 1800 })).toEqual({ setting: 'ringer', change: 'silent' }); // prettier-ignore
    expect(await as({ setting: 'ringer', change: 'vibrate' })).toEqual({ setting: 'ringer', change: 'vibrate' }); // prettier-ignore
    expect(await as({ setting: 'volume', level: 40 })).toEqual({ setting: 'volume', level: 40 });
    expect(await as({ ringer: 'silent' }, false)).toEqual({ setting: 'ringer', change: 'silent' });
    expect(await as({ setting: 'sound' }, false)).toEqual({ setting: 'sound' });
    expect(asked).toEqual([]);
    expect(await as({ setting: 'airplane', level: 20 })).toEqual({ setting: 'airplane', on: true });
    expect(await as({ setting: 'date_time' }, true, ['D', 'B'])).toEqual({ setting: 'wifi', on: false }); // prettier-ignore
    expect(asked).toEqual(['on', 'which', 'on']);
    const wifi = { setting: 'wifi', on: false, seconds: 9 };
    expect(await as(wifi, true, ['B'])).toEqual({ setting: 'wifi', on: false });
    expect(await as(wifi, true, ['A'])).toEqual({ setting: 'wifi' });
    expect(await as(wifi, true, [''])).toEqual({ setting: 'wifi', on: false });
    expect(parseState(' B.')).toBe('later');
    expect(parseState('Because')).toBeNull();
  });
});

describe('a setting with an end is never a routine that does it at the end', () => {
  const run = (
    tool: string,
    letter: string,
    routine: string,
    setting: string,
    q = 'zzz 17:00',
    end = 'B',
  ) => {
    const asked: string[] = [];
    const ask = async (prompt: string, system: string) => {
      if (system === STATE_SYSTEM) {
        asked.push('state');
        return letter;
      }
      if (system === END_SYSTEM) return end;
      if (system === ON_SYSTEM) return 'A';
      return /phone_setting/.test(system + prompt) ? setting : routine;
    };
    return fillCall(q, tool, { ask }).then((g) => ({ g, asked }));
  };
  const add = '{"do":"add","when":"at 17:00","instruction":"zzz"}';
  it('on from now is the setting; only later stays a routine', async () => {
    const on = await run('routine', 'A', add, '{"setting":"airplane","level":17}');
    expect(on.g).toMatchObject({ tool: 'phone_setting', args: { setting: 'airplane', on: true } });
    expect(on.g!.args).not.toHaveProperty('level');
    const later = await run('routine', 'B', add, '{"setting":"airplane"}');
    expect(later.g).toMatchObject({ tool: 'routine', args: { when: 'at 17:00' } });
    const none = await run('routine', 'A', add, '{"none":true}');
    expect(none.g?.tool).toBeNull();
  });
  it('a setting asked for later is a routine, not a change now', async () => {
    const r = await run('phone_setting', 'B', add, '{"setting":"airplane","level":22}');
    expect(r.g).toMatchObject({ tool: 'routine', args: { do: 'add' } });
    // Unless its time is the end, read once more.
    const ends = await run('phone_setting', 'B', add, '{"setting":"airplane"}', 'zzz 17:00', 'A');
    expect(ends.g).toMatchObject({
      tool: 'phone_setting',
      args: { setting: 'airplane', on: true },
    });
  });
  it('asks nothing when the request names no time', async () => {
    const r = await run('phone_setting', 'A', add, '{"setting":"airplane","on":true}', 'zzz');
    expect(r.asked).toEqual([]);
    expect(r.g).toMatchObject({ tool: 'phone_setting', args: { setting: 'airplane', on: true } });
  });
});

describe('the card says it in words', () => {
  it('names the setting and its value, never the call', () => {
    expect(phoneSettingShown({ setting: 'dnd', on: true, seconds: 1800 })).toBe(
      'Do Not Disturb: on',
    );
    expect(phoneSettingShown({ setting: 'screen_timeout', seconds: 600 })).toMatch(/^Screen timeout: 10 min/); // prettier-ignore
    expect(phoneSettingShown({ setting: 'volume', level: 30, stream: 'media' })).toBe(
      'Volume: 30% (media)',
    );
    const card = requestFor('phone_setting', { setting: 'airplane', on: true, level: 20 });
    expect(card.content).toBe('Airplane mode: on');
    expect(requestFor('timer', { minutes: 30 }).content).toBe('for: 30 minutes');
  });
});

describe('a delete that lands on a choice or a number', () => {
  const run = (stop: string, access: string, value: unknown, q = 'zzz qqq') => {
    const asked: string[] = [];
    return settledSetting(
      q,
      { setting: 'frames_per_second', do: 'set', value },
      async (_p, system) => {
        asked.push(system === STOP_SYSTEM ? 'stop' : system === ACCESS_SYSTEM ? 'access' : 'other');
        return system === STOP_SYSTEM ? stop : system === ACCESS_SYSTEM ? access : '';
      },
    ).then((args) => ({ args, asked }));
  };
  it('changes nothing when both letters read a delete', async () => {
    // The removal is then read for whose data it is; with no letter it asks. Nothing is set.
    expect((await run('B', 'D', 2)).args).toEqual({ setting: expect.any(String), do: 'get' });
    expect((await run('B', 'B', 2)).args).toMatchObject({ do: 'set', value: 2 });
    expect((await run('A', 'D', 2)).args).toMatchObject({ do: 'set', value: 2 });
  });
  it('a value the request says takes no pass more', async () => {
    expect(await run('B', 'D', 2, 'zzz 2 qqq')).toMatchObject({ args: { value: 2 }, asked: [] });
  });
});
