/**
 * Smart home through the user's own Home Assistant box, against a fake server that speaks the
 * documented REST API (GET /api/, GET /api/states, POST /api/services/<domain>/<service>, Bearer
 * token). No real box was available: this is the only test of the feature.
 */
import { answerCard, resetContinue, waitingCard } from '@/engine/continue-request';
import { notices } from '@/engine/notices';
import { smartHomeTool } from '@/engine/smart-home';
import {
  callService,
  checkHomeAssistant,
  forgetHomeAssistant,
  homeAssistantConfig,
  homeStates,
  saveHomeAssistant,
  setHomeAssistantDeps,
} from '@/integrations/home-assistant';
import {
  apiUrl,
  confirmCard,
  type HaState,
  homeEntities,
  needsConfirm,
  normaliseAddress,
  numberIn,
  serviceFor,
  stateLine,
} from '@/integrations/home-assistant-logic';

const mockSettings = { smartHome: true };
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, open: `href:${href}` }),
}));

const TOKEN = 'long-lived-token';
const BASE = 'http://homeassistant.local:8123';

const STATES: HaState[] = [
  { entity_id: 'light.kitchen', state: 'off', attributes: { friendly_name: 'Kitchen light' } },
  {
    entity_id: 'light.hall',
    state: 'on',
    attributes: { friendly_name: 'Hall light', brightness: 128 },
  },
  {
    entity_id: 'climate.living_room',
    state: 'heat',
    attributes: {
      friendly_name: 'Living room heating',
      current_temperature: 19.5,
      temperature: 21,
    },
  },
  { entity_id: 'lock.front_door', state: 'locked', attributes: { friendly_name: 'Front door' } },
  {
    entity_id: 'cover.garage',
    state: 'closed',
    attributes: { friendly_name: 'Garage door', device_class: 'garage' },
  },
  {
    entity_id: 'cover.blind',
    state: 'open',
    attributes: { friendly_name: 'Bedroom blind', device_class: 'blind' },
  },
  { entity_id: 'scene.movie', state: 'unknown', attributes: { friendly_name: 'Movie night' } },
  {
    entity_id: 'sensor.outside',
    state: '7.2',
    attributes: { friendly_name: 'Outside temperature', unit_of_measurement: '°C' },
  },
  { entity_id: 'update.core', state: 'off', attributes: { friendly_name: 'Core update' } },
  { entity_id: 'switch.dead', state: 'unavailable', attributes: { friendly_name: 'Dead plug' } },
];

type Req = { url: string; method: string; auth: string; body?: unknown };
let requests: Req[] = [];

/** The fake box: answers only under BASE and only with the right token. */
const server = async (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => {
  requests.push({
    url,
    method: init.method,
    auth: init.headers.Authorization,
    body: init.body ? JSON.parse(init.body) : undefined,
  });
  const res = (status: number, body: unknown) => ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  });
  if (!url.startsWith(`${BASE}/api/`)) throw new Error('Network request failed');
  if (init.headers.Authorization !== `Bearer ${TOKEN}`) return res(401, { message: 'no' });
  const path = url.slice(`${BASE}/api/`.length);
  if (path === '' && init.method === 'GET') return res(200, { message: 'API running.' });
  if (path === 'states' && init.method === 'GET') return res(200, STATES);
  if (path.startsWith('services/') && init.method === 'POST') return res(200, []);
  return res(404, {});
};

const memory = () => {
  const m = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => m.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void m.set(k, v),
    deleteItemAsync: async (k: string) => void m.delete(k),
  };
};

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  requests = [];
  mockSettings.smartHome = true;
  resetContinue();
  setHomeAssistantDeps({ secure: memory(), send: server });
  await saveHomeAssistant('homeassistant.local:8123/', TOKEN);
});

describe('the address', () => {
  it('is made into one base address, http when no scheme was typed', () => {
    expect(normaliseAddress('homeassistant.local:8123')).toBe('http://homeassistant.local:8123');
    expect(normaliseAddress(' HTTP://HomeAssistant.local:8123/lovelace/0 ')).toBe(BASE);
    expect(normaliseAddress('https://ha.example.org')).toBe('https://ha.example.org');
    expect(normaliseAddress('ftp://box')).toBeNull();
    expect(normaliseAddress('not an address')).toBeNull();
    expect(normaliseAddress('box:99999')).toBeNull();
    expect(normaliseAddress('')).toBeNull();
    expect(apiUrl(BASE, '/states')).toBe(`${BASE}/api/states`);
  });

  it('is kept with the token in the keystore and can be removed', async () => {
    expect(await homeAssistantConfig()).toEqual({ url: BASE, token: TOKEN });
    expect(await saveHomeAssistant('nonsense address', TOKEN)).toBe(false);
    await forgetHomeAssistant();
    expect(await homeAssistantConfig()).toBeNull();
  });
});

describe('the calls', () => {
  it('go only to the address the user entered, with the token', async () => {
    const cfg = (await homeAssistantConfig())!;
    expect(await checkHomeAssistant(cfg)).toBeNull();
    expect(await homeStates(cfg)).toHaveLength(STATES.length);
    await callService(cfg, {
      domain: 'light',
      service: 'turn_on',
      data: { entity_id: 'light.kitchen' },
    });
    expect(requests.map((r) => `${r.method} ${r.url}`)).toEqual([
      `GET ${BASE}/api/`,
      `GET ${BASE}/api/states`,
      `POST ${BASE}/api/services/light/turn_on`,
    ]);
    for (const r of requests) {
      expect(r.url.startsWith(`${BASE}/api/`)).toBe(true);
      expect(r.auth).toBe(`Bearer ${TOKEN}`);
    }
    expect(requests[2].body).toEqual({ entity_id: 'light.kitchen' });
  });

  it('say plainly what went wrong, never with the address or token', async () => {
    expect(await checkHomeAssistant({ url: BASE, token: 'wrong' })).toBe('token');
    expect(await checkHomeAssistant({ url: 'http://elsewhere.local:8123', token: TOKEN })).toBe(
      'unreachable',
    );
    const cfg = (await homeAssistantConfig())!;
    await expect(
      callService(cfg, { domain: 'light/../x', service: 'turn_on', data: {} }),
    ).rejects.toThrow('refused');
    const err = await homeStates({ url: BASE, token: 'wrong' }).catch((e: Error) => e);
    expect(String(err)).not.toContain('homeassistant');
    expect(String(err)).not.toContain('wrong');
  });
});

describe('devices and services', () => {
  const by = (id: string) => STATES.find((s) => s.entity_id === id)!;

  it('lists what a home has, and what can be acted on', () => {
    const all = homeEntities(STATES).map((s) => s.entity_id);
    expect(all).not.toContain('update.core');
    expect(all).not.toContain('switch.dead');
    expect(all).toContain('sensor.outside');
    expect(homeEntities(STATES, true).map((s) => s.entity_id)).not.toContain('sensor.outside');
    expect(stateLine(by('climate.living_room'))).toBe(
      'Living room heating (climate): heat, current_temperature 19.5, temperature 21',
    );
  });

  it('maps an action to the service of that kind of device', () => {
    expect(serviceFor(by('light.kitchen'), 'on')).toEqual({
      domain: 'light',
      service: 'turn_on',
      data: { entity_id: 'light.kitchen' },
    });
    expect(serviceFor(by('light.kitchen'), 'set', '40%')?.data).toEqual({
      entity_id: 'light.kitchen',
      brightness_pct: 40,
    });
    expect(serviceFor(by('light.kitchen'), 'set', 'Blue')?.data.color_name).toBe('blue');
    expect(serviceFor(by('climate.living_room'), 'set', '21.5 degrees')).toMatchObject({
      service: 'set_temperature',
      data: { temperature: 21.5 },
    });
    expect(serviceFor(by('cover.blind'), 'close')?.service).toBe('close_cover');
    expect(serviceFor(by('lock.front_door'), 'unlock')?.service).toBe('unlock');
    expect(serviceFor(by('scene.movie'), 'run')?.service).toBe('turn_on');
    // No such action for that device: never tried.
    expect(serviceFor(by('lock.front_door'), 'on')).toBeNull();
    expect(serviceFor(by('scene.movie'), 'set', '5')).toBeNull();
    expect(serviceFor(by('climate.living_room'), 'set', 'warm')).toBeNull();
    expect(numberIn('about 20,5 degrees')).toBe(20.5);
  });

  it('asks to confirm whatever opens up the home, and nothing else', () => {
    const confirm = (id: string, action: Parameters<typeof serviceFor>[1], value = '') =>
      needsConfirm(by(id), serviceFor(by(id), action, value)!);
    expect(confirm('lock.front_door', 'unlock')).toBe(true);
    expect(confirm('lock.front_door', 'lock')).toBe(false);
    expect(confirm('cover.garage', 'open')).toBe(true);
    expect(confirm('cover.garage', 'close')).toBe(false);
    expect(confirm('cover.garage', 'set', '50')).toBe(true);
    expect(confirm('cover.blind', 'open')).toBe(false);
    expect(confirm('light.kitchen', 'on')).toBe(false);
    const alarm: HaState = { entity_id: 'alarm_control_panel.home', state: 'armed_away' };
    expect(needsConfirm(alarm, serviceFor(alarm, 'disarm')!)).toBe(true);
    expect(needsConfirm(alarm, serviceFor(alarm, 'arm')!)).toBe(false);
    expect(confirmCard('unlock', [by('lock.front_door')])).toEqual({
      card: 'Unlock Front door? This is sent to your Home Assistant box and happens at once.',
      button: 'Unlock',
    });
  });
});

describe('the smart_home tool', () => {
  const now = new Date(2026, 10, 29, 10, 0);
  /** A model that names the listed devices whose line contains one of [words]. */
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

  it('switches the device the model picked from the real list', async () => {
    const p = await smartHomeTool(
      { do: 'on', value: '' },
      'Turn on the kitchen light',
      model(['Kitchen light']),
      now,
    );
    expect(text(p)).toBe('Asked your Home Assistant box to turn on Kitchen light.');
    expect(requests.at(-1)).toMatchObject({
      url: `${BASE}/api/services/light/turn_on`,
      body: { entity_id: 'light.kitchen' },
    });
  });

  it('answers a state question from the raw states', async () => {
    const seen: string[] = [];
    const ask = async (prompt: string, system: string) => {
      seen.push(prompt);
      return model(['heating'], 'It is 19.5 degrees, set to 21.')(prompt, system);
    };
    const p = await smartHomeTool(
      { do: 'state', value: '' },
      'How warm is the living room?',
      ask,
      now,
    );
    expect(text(p)).toBe('It is 19.5 degrees, set to 21.');
    expect(seen.at(-1)).toContain('Living room heating (climate): heat, current_temperature 19.5');
    expect(requests.every((r) => r.method === 'GET')).toBe(true);
  });

  it('unlocking waits for the confirmation card', async () => {
    const p = await smartHomeTool(
      { do: 'unlock', value: '' },
      'Unlock the front door',
      model(['Front door']),
      now,
    );
    expect(text(p)).toMatch(/tap Unlock on the card below/);
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
    const card = notices.all.find((n) => n.key.startsWith('continue:smart-home'))!;
    expect(card.text).toBe(
      'Unlock Front door? This is sent to your Home Assistant box and happens at once.',
    );
    // Tap-only: opening up the home is never answered in words (no card tool for it).
    expect(waitingCard(Date.now() + 5000)).toBeNull();
    expect(await answerCard(true, Date.now() + 5000)).toBeNull();
    expect(requests.some((r) => r.method === 'POST')).toBe(false);
    notices.act(card.key, 'go', Date.now() + 5000);
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, 0));
    expect(requests.at(-1)).toMatchObject({ url: `${BASE}/api/services/lock/unlock` });
  });

  it('says so when it is off, not set up, unreachable, or nothing matches', async () => {
    const ask = model([]);
    expect(text(await smartHomeTool({ do: 'on', value: '' }, 'Lamp on', ask, now))).toMatch(
      /couldn’t tell which device/,
    );
    mockSettings.smartHome = false;
    expect(text(await smartHomeTool({ do: 'on', value: '' }, 'Lamp on', ask, now))).toMatch(
      /Smart home is off/,
    );
    mockSettings.smartHome = true;
    setHomeAssistantDeps({
      send: async () => {
        throw new Error('down');
      },
    });
    await saveHomeAssistant(BASE, TOKEN);
    expect(text(await smartHomeTool({ do: 'on', value: '' }, 'Lamp on', ask, now))).toMatch(
      /couldn’t reach your Home Assistant box/,
    );
    await forgetHomeAssistant();
    expect(text(await smartHomeTool({ do: 'on', value: '' }, 'Lamp on', ask, now))).toMatch(
      /isn’t set up/,
    );
  });

  it('a routine may read but not change', async () => {
    const p = await smartHomeTool({ do: 'on', value: '' }, 'x', model(['Kitchen']), now, true);
    expect(text(p)).toMatch(/read your smart home but not change/);
    expect(requests).toHaveLength(0);
  });
});
