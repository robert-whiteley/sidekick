/**
 * Apple Home (HomeKit) behind the smart_home tool, against a fake phone module that returns the
 * list ios/HomeKit.swift returns and records the writes. No HomeKit accessories were available:
 * this is the only test of the feature; the Swift side is untested until a phone is used.
 */
import { answerCard, resetContinue, waitingCard } from '@/engine/continue-request';
import { notices } from '@/engine/notices';
import { smartHomeTool } from '@/engine/smart-home';
import { forgetHomeAssistant, setHomeAssistantDeps } from '@/integrations/home-assistant';
import { needsConfirm, serviceFor } from '@/integrations/home-assistant-logic';
import { setHomeKitNative } from '@/integrations/homekit';
import { homeKitSteps, homeKitStates } from '@/integrations/homekit-logic';

const mockSettings = { smartHome: true };
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, open: `href:${href}` }),
}));

const LIST = {
  entities: [
    {
      id: 'L1',
      domain: 'light',
      name: 'Light',
      room: 'Kitchen',
      values: { power: false, brightness: 40 },
    },
    {
      id: 'L2',
      domain: 'light',
      name: 'Hall light',
      room: 'Hall',
      values: { power: true, brightness: 100 },
    },
    {
      id: 'T1',
      domain: 'climate',
      name: 'Thermostat',
      room: 'Living room',
      values: { current_temperature: 19.5, target_temperature: 21, heating_cooling: 1 },
    },
    { id: 'K1', domain: 'lock', name: 'Front door', room: '', values: { lock: 1 } },
    {
      id: 'G1',
      domain: 'cover',
      name: 'Garage door',
      room: '',
      deviceClass: 'garage',
      values: { door: 1 },
    },
    {
      id: 'B1',
      domain: 'cover',
      name: 'Blind',
      room: 'Bedroom',
      deviceClass: 'blind',
      values: { position: 100 },
    },
    { id: 'A1', domain: 'alarm_control_panel', name: 'Alarm', room: '', values: { alarm: 1 } },
    { id: 'S1', domain: 'scene', name: 'Movie night', room: '' },
    {
      id: 'X1',
      domain: 'sensor',
      name: 'Temperature',
      room: 'Garden',
      deviceClass: 'temperature',
      values: { current_temperature: 7.2 },
    },
    {
      id: 'C1',
      domain: 'binary_sensor',
      name: 'Window',
      room: 'Bedroom',
      deviceClass: 'door',
      values: { contact: 1 },
    },
  ],
};

let writes: [string, string, number][] = [];
let scenes: string[] = [];
let denied = false;
let accept = true;
const phone = {
  homeKitStatus: () => 'ok',
  homeKitList: async () => JSON.stringify(denied ? { entities: [], denied: true } : LIST),
  homeKitWrite: async (id: string, name: string, value: number) => {
    writes.push([id, name, value]);
    return accept;
  },
  homeKitRunScene: async (id: string) => {
    scenes.push(id);
    return accept;
  },
};

const model =
  (words: string[], answer = 'ANSWER') =>
  async (prompt: string, system: string) => {
    if (!system.startsWith('You match')) return answer;
    const items = [...prompt.matchAll(/^(\d+)\. (.+)$/gm)]
      .filter((m) => words.some((w) => m[2].includes(w)))
      .map((m) => Number(m[1]));
    return JSON.stringify({ items });
  };
const text = (p: Awaited<ReturnType<typeof smartHomeTool>>) => (p.kind === 'reply' ? p.text : '');
const now = new Date(2026, 11, 5, 10, 0);

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  writes = [];
  scenes = [];
  denied = false;
  accept = true;
  mockSettings.smartHome = true;
  resetContinue();
  setHomeAssistantDeps({
    secure: {
      getItemAsync: async () => null,
      setItemAsync: async () => {},
      deleteItemAsync: async () => {},
    },
  });
  await forgetHomeAssistant();
  setHomeKitNative(phone);
});

describe('the accessory list', () => {
  const { states } = homeKitStates(JSON.stringify(LIST));
  const by = (id: string) => states.find((s) => s.entity_id.endsWith(`.${id}`))!;

  it('becomes states the tool already understands, rooms in the names', () => {
    expect(by('L1')).toMatchObject({
      entity_id: 'light.L1',
      state: 'off',
      attributes: { friendly_name: 'Kitchen Light', brightness: 102 },
    });
    // The room is not repeated when the name has it.
    expect(by('L2').attributes?.friendly_name).toBe('Hall light');
    expect(by('T1')).toMatchObject({
      state: 'heat',
      attributes: { temperature: 21, current_temperature: 19.5 },
    });
    expect(by('K1').state).toBe('locked');
    expect(by('G1')).toMatchObject({ state: 'closed', attributes: { device_class: 'garage' } });
    expect(by('A1').state).toBe('armed_away');
    expect(by('X1')).toMatchObject({ state: '7.2', attributes: { unit_of_measurement: '°C' } });
    expect(by('C1').state).toBe('on');
  });

  it('is empty for anything unreadable and says when Apple refused', () => {
    expect(homeKitStates('nonsense')).toEqual({ states: [], denied: false });
    expect(homeKitStates('{"entities":[],"denied":true}').denied).toBe(true);
  });
});

describe('the writes', () => {
  const steps = (domain: string, service: string, data: Record<string, unknown> = {}) =>
    homeKitSteps({ domain, service, data: { entity_id: `${domain}.ID`, ...data } });

  it('do what the Home Assistant style call says, on that accessory only', () => {
    expect(steps('light', 'turn_on', { brightness_pct: 40 })).toEqual([
      { id: 'ID', name: 'power', value: 1 },
      { id: 'ID', name: 'brightness', value: 40 },
    ]);
    expect(steps('light', 'turn_on', { color_name: 'blue' })).toEqual([
      { id: 'ID', name: 'power', value: 1 },
      { id: 'ID', name: 'hue', value: 240 },
      { id: 'ID', name: 'saturation', value: 100 },
    ]);
    expect(steps('light', 'turn_on', { color_name: 'chartreuse' })).toBeNull();
    expect(steps('light', 'turn_off')).toEqual([{ id: 'ID', name: 'power', value: 0 }]);
    expect(steps('lock', 'unlock')).toEqual([{ id: 'ID', name: 'lock_target', value: 0 }]);
    expect(steps('cover', 'open_cover')).toEqual([{ id: 'ID', name: 'position', value: 100 }]);
    expect(steps('climate', 'set_temperature', { temperature: 21.5 })).toEqual([
      { id: 'ID', name: 'target_temperature', value: 21.5 },
    ]);
    expect(steps('alarm_control_panel', 'alarm_disarm')).toEqual([
      { id: 'ID', name: 'alarm_target', value: 3 },
    ]);
    expect(steps('scene', 'turn_on')).toEqual([{ id: 'ID', scene: true }]);
    expect(steps('vacuum', 'start')).toBeNull();
  });

  it('keep the confirmation for unlocking, disarming and opening a garage', () => {
    const { states } = homeKitStates(JSON.stringify(LIST));
    const by = (id: string) => states.find((s) => s.entity_id.endsWith(`.${id}`))!;
    expect(needsConfirm(by('K1'), serviceFor(by('K1'), 'unlock')!)).toBe(true);
    expect(needsConfirm(by('G1'), serviceFor(by('G1'), 'open')!)).toBe(true);
    expect(needsConfirm(by('A1'), serviceFor(by('A1'), 'disarm')!)).toBe(true);
    expect(needsConfirm(by('L1'), serviceFor(by('L1'), 'on')!)).toBe(false);
  });
});

describe('the smart_home tool on Apple Home', () => {
  it('switches the accessory the model picked, saying it is Apple Home', async () => {
    const p = await smartHomeTool(
      { do: 'set', value: '40%' },
      'Dim the kitchen light to 40%',
      model(['Kitchen Light']),
      now,
    );
    expect(text(p)).toBe('Asked Apple Home to set Kitchen Light to 40%.');
    expect(writes).toEqual([
      ['L1', 'power', 1],
      ['L1', 'brightness', 40],
    ]);
  });

  it('runs a scene', async () => {
    await smartHomeTool({ do: 'run', value: '' }, 'Movie night', model(['Movie night']), now);
    expect(scenes).toEqual(['S1']);
  });

  it('answers a state question from the raw states and writes nothing', async () => {
    const seen: string[] = [];
    const ask = async (prompt: string, system: string) => {
      seen.push(prompt);
      return model(['Thermostat'], 'It is 19.5 degrees.')(prompt, system);
    };
    const p = await smartHomeTool({ do: 'state', value: '' }, 'How warm is it?', ask, now);
    expect(text(p)).toBe('It is 19.5 degrees.');
    expect(seen.at(-1)).toContain('Living room Thermostat (climate): heat');
    expect(writes).toEqual([]);
  });

  it('unlocking waits for a card that says it goes to Apple Home', async () => {
    const p = await smartHomeTool(
      { do: 'unlock', value: '' },
      'Unlock the front door',
      model(['Front door']),
      now,
    );
    expect(text(p)).toMatch(/tap Unlock on the card below/);
    expect(writes).toEqual([]);
    const card = notices.all.find((n) => n.key.startsWith('continue:smart-home'))!;
    expect(card.text).toBe(
      'Unlock Front door? This is sent to Apple Home on this iPhone and happens at once.',
    );
    expect(waitingCard(Date.now() + 5000)).toBeNull();
    expect(await answerCard(true, Date.now() + 5000)).toBeNull();
    notices.act(card.key, 'go', Date.now() + 5000);
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(writes).toEqual([['K1', 'lock_target', 0]]);
  });

  it('says plainly when the accessory refuses or Apple Home was not allowed', async () => {
    accept = false;
    expect(
      text(await smartHomeTool({ do: 'on', value: '' }, 'Hall light', model(['Hall light']), now)),
    ).toBe('Apple Home refused to turn on Hall light.');
    denied = true;
    expect(
      text(await smartHomeTool({ do: 'on', value: '' }, 'Hall light', model(['Hall light']), now)),
    ).toMatch(/Settings → Privacy & Security → HomeKit/);
  });

  it('is not offered on a phone without it, and honours the switch', async () => {
    setHomeKitNative(null);
    expect(
      text(await smartHomeTool({ do: 'on', value: '' }, 'Hall light', model([]), now)),
    ).toMatch(/isn’t set up/);
    setHomeKitNative(phone);
    mockSettings.smartHome = false;
    expect(
      text(await smartHomeTool({ do: 'on', value: '' }, 'Hall light', model([]), now)),
    ).toMatch(/Smart home is off/);
    expect(writes).toEqual([]);
  });
});
