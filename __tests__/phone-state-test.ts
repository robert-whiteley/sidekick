import { phoneSettingShown, requestFor } from '@/engine/approval-logic';
import { fillCall } from '@/engine/fill-call';
import { ownArgs, parseState, STATE_SYSTEM, stated } from '@/engine/phone-state-logic';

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
  it('puts the change the request reads as in it', () => {
    expect(stated({ setting: 'airplane', level: 20 }, 'on')).toEqual({ setting: 'airplane', on: true }); // prettier-ignore
    expect(stated({ setting: 'do_not_disturb', change: 'up' }, 'on')).toEqual({ setting: 'dnd', on: true }); // prettier-ignore
    expect(stated({ setting: 'sound', seconds: 1800 }, 'off')).toEqual({ setting: 'ringer', change: 'silent' }); // prettier-ignore
    expect(stated({ setting: 'ringer', change: 'vibrate' }, 'on')).toEqual({ setting: 'ringer', change: 'vibrate' }); // prettier-ignore
    expect(stated({ setting: 'sound' }, null)).toEqual({ setting: 'sound' });
    expect(stated({ setting: 'volume', level: 40 }, 'on')).toEqual({
      setting: 'volume',
      level: 40,
    });
    expect(parseState(' B.')).toBe('off');
    expect(parseState('Because')).toBeNull();
  });
});

describe('a setting with an end is never a routine that does it at the end', () => {
  const run = (tool: string, letter: string, routine: string, setting: string, q = 'zzz 17:00') => {
    const asked: string[] = [];
    const ask = async (prompt: string, system: string) => {
      if (system === STATE_SYSTEM) {
        asked.push('state');
        return letter;
      }
      return /phone_setting/.test(system + prompt) ? setting : routine;
    };
    return fillCall(q, tool, { ask }).then((g) => ({ g, asked }));
  };
  const add = '{"do":"add","when":"at 17:00","instruction":"zzz"}';
  it('on from now is the setting; only later stays a routine', async () => {
    const on = await run('routine', 'A', add, '{"setting":"airplane","level":17}');
    expect(on.g).toMatchObject({ tool: 'phone_setting', args: { setting: 'airplane', on: true } });
    expect(on.g!.args).not.toHaveProperty('level');
    const later = await run('routine', 'C', add, '{"setting":"airplane"}');
    expect(later.g).toMatchObject({ tool: 'routine', args: { when: 'at 17:00' } });
    const none = await run('routine', 'A', add, '{"none":true}');
    expect(none.g?.tool).toBeNull();
  });
  it('a setting asked for later is a routine, not a change now', async () => {
    const r = await run('phone_setting', 'C', add, '{"setting":"airplane","level":22}');
    expect(r.g).toMatchObject({ tool: 'routine', args: { do: 'add' } });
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
