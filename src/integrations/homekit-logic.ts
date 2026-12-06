/**
 * Apple Home (HomeKit) on the iPhone, as the same entities the smart_home tool already reasons
 * about for Home Assistant. The pure part: the accessory list the phone returns (ios/HomeKit.swift)
 * becomes Home Assistant style states, and a Home Assistant style service call (serviceFor in
 * home-assistant-logic.ts) becomes the HomeKit writes that do it. So the model's device picking,
 * the wording, and the confirmation card for unlocking, disarming and opening a garage are one
 * code path for both. Untested on real hardware (no HomeKit accessories to try): see
 * __tests__/homekit-test.ts.
 */
import type { HaState, ServiceCall } from './home-assistant-logic';

/** One accessory service or scene as ios/HomeKit.swift lists it. */
export type HomeKitRaw = {
  id: string;
  domain: string;
  name: string;
  room?: string;
  home?: string;
  deviceClass?: string;
  values?: Record<string, number | boolean>;
};

const ALARM = ['armed_home', 'armed_away', 'armed_night', 'disarmed', 'triggered'];
const DOOR = ['open', 'closed', 'opening', 'closing', 'stopped'];
const num = (v: unknown): number | null => (typeof v === 'number' && isFinite(v) ? v : null);

/** "Kitchen Light": the room first unless the name already has it (two "Light"s are two rooms). */
function nameOf(r: HomeKitRaw): string {
  const room = (r.room ?? '').trim();
  const name = r.name.trim();
  return room && !name.toLowerCase().includes(room.toLowerCase()) ? `${room} ${name}` : name;
}

function stateOf(r: HomeKitRaw): { state: string; attrs: Record<string, unknown> } {
  const v = r.values ?? {};
  const attrs: Record<string, unknown> = {};
  const b = num(v.brightness);
  const power = v.power === true || v.power === 1;
  switch (r.domain) {
    case 'light':
      if (b !== null) attrs.brightness = Math.round(b * 2.55);
      return { state: power ? 'on' : 'off', attrs };
    case 'switch':
      return { state: power ? 'on' : 'off', attrs };
    case 'fan': {
      const speed = num(v.speed);
      if (speed !== null) attrs.percentage = Math.round(speed);
      return { state: power || (speed ?? 0) > 0 ? 'on' : 'off', attrs };
    }
    case 'climate': {
      const cur = num(v.current_temperature);
      const target = num(v.target_temperature);
      if (cur !== null) attrs.current_temperature = cur;
      if (target !== null) attrs.temperature = target;
      attrs.unit_of_measurement = '°C';
      const mode = num(v.heating_cooling);
      return { state: mode === 1 ? 'heat' : mode === 2 ? 'cool' : 'off', attrs };
    }
    case 'lock': {
      const l = num(v.lock);
      return {
        state: l === 1 ? 'locked' : l === 0 ? 'unlocked' : l === 2 ? 'jammed' : 'unknown',
        attrs,
      };
    }
    case 'cover': {
      if (r.deviceClass) attrs.device_class = r.deviceClass;
      const door = num(v.door);
      if (door !== null) return { state: DOOR[door] ?? 'unknown', attrs };
      const p = num(v.position);
      if (p !== null) attrs.current_position = Math.round(p);
      return { state: p === null ? 'unknown' : p > 0 ? 'open' : 'closed', attrs };
    }
    case 'alarm_control_panel': {
      const a = num(v.alarm);
      return { state: a === null ? 'unknown' : (ALARM[a] ?? 'unknown'), attrs };
    }
    case 'sensor': {
      if (r.deviceClass) attrs.device_class = r.deviceClass;
      const t = num(v.current_temperature);
      const h = num(v.humidity);
      const lux = num(v.light_level);
      if (t !== null) return { state: String(t), attrs: { ...attrs, unit_of_measurement: '°C' } };
      if (h !== null) return { state: String(h), attrs: { ...attrs, unit_of_measurement: '%' } };
      if (lux !== null)
        return { state: String(lux), attrs: { ...attrs, unit_of_measurement: 'lx' } };
      return { state: 'unknown', attrs };
    }
    case 'binary_sensor': {
      if (r.deviceClass) attrs.device_class = r.deviceClass;
      // Contact: 0 is "touching" (closed), so open is the other one.
      const on =
        v.motion === true || v.occupancy === 1 || v.occupancy === true || num(v.contact) === 1;
      return { state: on ? 'on' : 'off', attrs };
    }
    default:
      return { state: 'unknown', attrs };
  }
}

/** The raw list the phone returned as states ([] for anything unreadable). */
export function homeKitStates(json: string): { states: HaState[]; denied: boolean } {
  let o: { entities?: unknown; denied?: unknown };
  try {
    o = JSON.parse(json) as typeof o;
  } catch {
    return { states: [], denied: false };
  }
  const list = Array.isArray(o.entities) ? (o.entities as HomeKitRaw[]) : [];
  const states = list
    .filter((r) => r && typeof r.id === 'string' && typeof r.domain === 'string' && r.name)
    .map((r) => {
      const { state, attrs } = stateOf(r);
      return {
        entity_id: `${r.domain}.${r.id}`,
        state,
        attributes: { friendly_name: nameOf(r), ...attrs },
      };
    });
  return { states, denied: o.denied === true };
}

/** One thing to do on the phone: write a characteristic, or run a scene. */
export type HomeKitStep = { id: string; name: string; value: number } | { id: string; scene: true };

/** The accessory or scene id inside an entity id ("light.<id>"). */
export const homeKitId = (entityId: string) => entityId.slice(entityId.indexOf('.') + 1);

/** Common colours as HomeKit hue (degrees) and saturation (%). Others are not guessed. */
const COLOURS: Record<string, [number, number]> = {
  red: [0, 100],
  orange: [30, 100],
  yellow: [55, 100],
  green: [120, 100],
  cyan: [180, 100],
  blue: [240, 100],
  purple: [275, 100],
  pink: [330, 60],
  white: [0, 0],
  warm: [30, 40],
};

/** The writes that do [call] on its entity, or null when HomeKit cannot do that. */
export function homeKitSteps(call: ServiceCall): HomeKitStep[] | null {
  const id = homeKitId(String(call.data.entity_id ?? ''));
  if (!id) return null;
  const w = (name: string, value: number): HomeKitStep => ({ id, name, value });
  const d = call.data;
  switch (call.domain) {
    case 'light':
    case 'switch':
    case 'fan': {
      if (call.service === 'turn_off') return [w('power', 0)];
      if (call.service === 'set_percentage') {
        const p = num(d.percentage);
        return p === null ? null : [w('speed', p)];
      }
      if (call.service !== 'turn_on') return null;
      const steps = [w('power', 1)];
      const b = num(d.brightness_pct);
      if (b !== null) steps.push(w('brightness', Math.max(1, b)));
      if (typeof d.color_name === 'string') {
        const c = COLOURS[d.color_name];
        if (!c) return null;
        steps.push(w('hue', c[0]), w('saturation', c[1]));
      }
      return steps;
    }
    case 'climate':
      if (call.service === 'turn_off') return [w('heating_cooling', 0)];
      if (call.service === 'turn_on') return [w('heating_cooling', 3)];
      if (call.service === 'set_temperature') {
        const t = num(d.temperature);
        return t === null ? null : [w('target_temperature', t)];
      }
      return null;
    case 'lock':
      return call.service === 'lock'
        ? [w('lock_target', 1)]
        : call.service === 'unlock'
          ? [w('lock_target', 0)]
          : null;
    case 'cover': {
      if (call.service === 'open_cover') return [w('position', 100)];
      if (call.service === 'close_cover') return [w('position', 0)];
      const p = num(d.position);
      return call.service === 'set_cover_position' && p !== null ? [w('position', p)] : null;
    }
    case 'alarm_control_panel':
      return call.service === 'alarm_arm_away'
        ? [w('alarm_target', 1)]
        : call.service === 'alarm_disarm'
          ? [w('alarm_target', 3)]
          : null;
    case 'scene':
      return call.service === 'turn_on' ? [{ id, scene: true }] : null;
    default:
      return null;
  }
}
