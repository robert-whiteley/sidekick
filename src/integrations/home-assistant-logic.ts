/**
 * Smart home through the user's own Home Assistant box on their home network (opt-in, off by
 * default; home-assistant.ts makes the calls). The pure part, written against Home Assistant's
 * documented REST API (developers.home-assistant.io/docs/api/rest): `Authorization: Bearer
 * <long-lived access token>`, `GET /api/` (is it there), `GET /api/states` (every entity with
 * its state and attributes) and `POST /api/services/<domain>/<service>` with `{"entity_id": …}`.
 *
 * Here: the address as typed made into the one base address requests may go to, the entities
 * written out as raw lines for the model, the service a request becomes for each kind of
 * device, and which actions need the confirmation card (anything that opens up the home:
 * unlocking, disarming, opening a garage, door or gate).
 *
 * Untested on real hardware: tested against a fake server in __tests__/home-assistant-test.ts.
 */
import { tx } from '@/i18n';

export type HaConfig = { url: string; token: string };

export type HaState = {
  entity_id: string;
  state: string;
  attributes?: Record<string, unknown>;
};

/**
 * The address as typed ("homeassistant.local:8123", "http://ha.lan:8123/") as the base
 * address: scheme and host (and port) only, http when none was typed (a box on the home network
 * usually has no certificate). Null when it is not an address.
 */
export function normaliseAddress(typed: string): string | null {
  let t = typed.trim();
  if (!t) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(t)) t = `http://${t}`;
  const m = /^(https?):\/\/([a-z0-9.-]+|\[[0-9a-f:]+\])(?::(\d{1,5}))?(?:\/.*)?$/i.exec(t);
  if (!m) return null;
  const port = m[3] ? Number(m[3]) : null;
  if (port !== null && (port < 1 || port > 65535)) return null;
  return `${m[1].toLowerCase()}://${m[2].toLowerCase()}${port ? `:${port}` : ''}`;
}

/** The full address of an API path on the user's box: always under the base address. */
export function apiUrl(base: string, path: string): string {
  return `${base}/api/${path.replace(/^\/+/, '')}`;
}

export const domainOf = (entityId: string) => entityId.slice(0, entityId.indexOf('.'));

/** The kinds of entity a home has; the rest (updates, zones, people, the sun…) is left out. */
export const HOME_DOMAINS = [
  'light',
  'switch',
  'climate',
  'cover',
  'lock',
  'fan',
  'media_player',
  'sensor',
  'binary_sensor',
  'alarm_control_panel',
  'scene',
  'script',
  'vacuum',
  'humidifier',
  'water_heater',
  'valve',
  'siren',
  'input_boolean',
  'input_number',
  'input_select',
  'number',
  'select',
  'button',
  'input_button',
  'weather',
] as const;

/** Entities that can be read but not acted on. */
const READ_ONLY = new Set(['sensor', 'binary_sensor', 'weather']);

export const friendlyName = (s: HaState) => {
  const n = s.attributes?.friendly_name;
  return typeof n === 'string' && n.trim() ? n.trim() : s.entity_id;
};

/** The home's entities that answer now. [control]: only those that can be acted on. */
export function homeEntities(states: HaState[], control = false): HaState[] {
  return states.filter((s) => {
    const d = domainOf(s.entity_id);
    if (!(HOME_DOMAINS as readonly string[]).includes(d)) return false;
    if (control && READ_ONLY.has(d)) return false;
    return s.state !== 'unavailable';
  });
}

/** Attributes worth giving the model with a state (the rest is plumbing). */
const SHOWN = [
  'unit_of_measurement',
  'device_class',
  'brightness',
  'color_name',
  'current_temperature',
  'temperature',
  'target_temp_high',
  'target_temp_low',
  'hvac_action',
  'humidity',
  'current_humidity',
  'current_position',
  'percentage',
  'preset_mode',
  'volume_level',
  'media_title',
  'source',
  'battery_level',
];

/** One entity as a short line to pick from: its name and kind. */
export const nameLine = (s: HaState) => `${friendlyName(s)} (${domainOf(s.entity_id)})`;

/** One entity with its state and attributes, as raw data for the model. */
export function stateLine(s: HaState): string {
  const a = s.attributes ?? {};
  const extra = SHOWN.filter((k) => a[k] !== undefined && a[k] !== null && a[k] !== '').map(
    (k) => `${k} ${String(a[k])}`,
  );
  return `${friendlyName(s)} (${domainOf(s.entity_id)}): ${s.state}${extra.length ? `, ${extra.join(', ')}` : ''}`;
}

export const HOME_ACTIONS = [
  'state',
  'on',
  'off',
  'open',
  'close',
  'lock',
  'unlock',
  'arm',
  'disarm',
  'set',
  'run',
] as const;
export type HomeAction = (typeof HOME_ACTIONS)[number];

export type ServiceCall = { domain: string; service: string; data: Record<string, unknown> };

const ON_OFF = new Set([
  'light',
  'switch',
  'fan',
  'climate',
  'media_player',
  'humidifier',
  'water_heater',
  'siren',
  'input_boolean',
]);

/** The first number in the value as said ("21 degrees", "50%"), or null. */
export function numberIn(value: string): number | null {
  const m = /-?\d+(?:[.,]\d+)?/.exec(value);
  return m ? Number(m[0].replace(',', '.')) : null;
}

/**
 * The Home Assistant service that does [action] on [entity], or null when that kind of device
 * has no such action (said plainly, never tried).
 */
export function serviceFor(entity: HaState, action: HomeAction, value = ''): ServiceCall | null {
  const domain = domainOf(entity.entity_id);
  const data: Record<string, unknown> = { entity_id: entity.entity_id };
  const call = (service: string, more: Record<string, unknown> = {}, d = domain): ServiceCall => ({
    domain: d,
    service,
    data: { ...data, ...more },
  });
  const n = numberIn(value);
  const text = value.trim();
  switch (action) {
    case 'on':
    case 'off':
      if (ON_OFF.has(domain)) return call(action === 'on' ? 'turn_on' : 'turn_off');
      if (domain === 'vacuum') return call(action === 'on' ? 'start' : 'return_to_base');
      return null;
    case 'open':
    case 'close':
      if (domain === 'cover') return call(action === 'open' ? 'open_cover' : 'close_cover');
      if (domain === 'valve') return call(action === 'open' ? 'open_valve' : 'close_valve');
      return null;
    case 'lock':
    case 'unlock':
      return domain === 'lock' ? call(action) : null;
    case 'arm':
    case 'disarm':
      if (domain !== 'alarm_control_panel') return null;
      return call(action === 'arm' ? 'alarm_arm_away' : 'alarm_disarm', text ? { code: text } : {});
    case 'run':
      if (domain === 'scene' || domain === 'script') return call('turn_on');
      if (domain === 'button' || domain === 'input_button') return call('press');
      return null;
    case 'set':
      switch (domain) {
        case 'light':
          if (n !== null) return call('turn_on', { brightness_pct: Math.max(0, Math.min(100, n)) });
          return text ? call('turn_on', { color_name: text.toLowerCase() }) : null;
        case 'climate':
        case 'water_heater':
          return n === null ? null : call('set_temperature', { temperature: n });
        case 'fan':
          return n === null ? null : call('set_percentage', { percentage: n });
        case 'cover':
          return n === null ? null : call('set_cover_position', { position: n });
        case 'humidifier':
          return n === null ? null : call('set_humidity', { humidity: n });
        case 'media_player':
          return n === null ? null : call('volume_set', { volume_level: Math.min(100, n) / 100 });
        case 'input_number':
        case 'number':
          return n === null ? null : call('set_value', { value: n });
        case 'input_select':
        case 'select':
          return text ? call('select_option', { option: text }) : null;
        default:
          return null;
      }
    default:
      return null;
  }
}

/** Covers that are a way into the home (Home Assistant's device classes). */
const ENTRY_COVERS = new Set(['garage', 'door', 'gate']);

/**
 * Actions that open up the home need the confirmation card: unlocking a lock, disarming an
 * alarm, opening a garage door, door or gate (and opening a cover or valve set to an entrance).
 */
export function needsConfirm(entity: HaState, call: ServiceCall): boolean {
  if (call.domain === 'lock') return call.service !== 'lock';
  if (call.domain === 'alarm_control_panel') return call.service === 'alarm_disarm';
  if (call.domain === 'cover') {
    const cls = String(entity.attributes?.device_class ?? '');
    const opens =
      call.service === 'open_cover' ||
      (call.service === 'set_cover_position' && Number(call.data.position) > 0);
    return opens && ENTRY_COVERS.has(cls);
  }
  return false;
}

const VERB: Record<HomeAction, string> = {
  state: 'read',
  on: 'turn on',
  off: 'turn off',
  open: 'open',
  close: 'close',
  lock: 'lock',
  unlock: 'unlock',
  arm: 'arm',
  disarm: 'disarm',
  set: 'set',
  run: 'run',
};

const names = (entities: HaState[], max = 6) => {
  const shown = entities.slice(0, max).map(friendlyName);
  const more = entities.length - shown.length;
  return `${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
};

/** "turn on Kitchen light, Hall light" / "set Thermostat to 21". */
export function actionWords(action: HomeAction, entities: HaState[], value = ''): string {
  const to = action === 'set' && value.trim() ? ` to ${value.trim()}` : '';
  return `${VERB[action]} ${names(entities)}${to}`;
}

/** The confirmation card for an action that opens up the home: what, how many, where it goes. */
export function confirmCard(
  action: HomeAction,
  entities: HaState[],
  /** Where the command goes: said on the card. */
  where = 'your Home Assistant box',
): { card: string; button: string } {
  const words = actionWords(action, entities);
  const n = entities.length;
  return {
    card: `${words.charAt(0).toUpperCase()}${words.slice(1)}${n > 1 ? ` (${n} devices)` : ''}? This is sent to ${where} and happens at once.`,
    button: VERB[action].replace(/^./, (c) => c.toUpperCase()),
  };
}

/** What went wrong, said plainly (home-assistant.ts HaError.kind). */
export type HaProblem = 'unreachable' | 'token' | 'refused' | 'not_ha' | 'no_home';

export function problemText(p: HaProblem, appleHome = false): string {
  if (appleHome && (p === 'unreachable' || p === 'refused'))
    return p === 'refused'
      ? tx('Apple Home refused that.')
      : tx(
          'I couldn’t reach Apple Home. Open the Home app and check the home and its hub (Apple TV or HomePod) are online.',
        );
  switch (p) {
    case 'unreachable':
      return tx(
        'I couldn’t reach your Home Assistant box. Check that the phone is on your home Wi-Fi and the address in Settings → Connections → Smart home is right.',
      );
    case 'token':
      return tx(
        'Your Home Assistant box refused the access token. Make a new long-lived access token there and enter it in Settings → Connections → Smart home.',
      );
    case 'refused':
      return tx('Your Home Assistant box refused that.');
    case 'no_home':
      return tx(
        'Apple Home didn’t give me your home. Allow Sidekick under Settings → Privacy & Security → HomeKit, and check the home is set up in the Home app.',
      );
    case 'not_ha':
      return tx(
        'That address answered, but not as Home Assistant. Check the address in Settings → Connections → Smart home.',
      );
  }
}
