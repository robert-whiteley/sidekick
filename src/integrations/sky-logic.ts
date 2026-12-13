/**
 * Sunrise, sunset, day length and the moon's phase, worked out on the phone from the position and
 * the date (the standard "sunrise equation", good to about a minute away from the poles; the moon
 * from its mean cycle, good to about half a day). No data file and no network. Pure; tested in
 * __tests__/sky-test.ts.
 */

const RAD = Math.PI / 180;
const J2000 = 2451545.0;

export type SunTimes =
  | { kind: 'times'; rise: Date; set: Date }
  /** The sun stays up all day. */
  | { kind: 'up' }
  /** The sun stays down all day. */
  | { kind: 'down' };

/** Sunrise and sunset for the calendar day [y, m (0-11), d] at a position. */
export function sunTimes(y: number, m: number, d: number, lat: number, lon: number): SunTimes {
  const jd = Date.UTC(y, m, d, 12) / 86_400_000 + 2440587.5;
  const n = Math.ceil(jd - J2000 + 0.0008);
  const jStar = n - lon / 360;
  const mean = (357.5291 + 0.98560028 * jStar) % 360;
  const center =
    1.9148 * Math.sin(mean * RAD) +
    0.02 * Math.sin(2 * mean * RAD) +
    0.0003 * Math.sin(3 * mean * RAD);
  const lambda = (mean + center + 180 + 102.9372) % 360;
  const transit =
    J2000 + jStar + 0.0053 * Math.sin(mean * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosH =
    (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec);
  if (cosH < -1) return { kind: 'up' };
  if (cosH > 1) return { kind: 'down' };
  const h = Math.acos(cosH) / RAD / 360;
  const at = (j: number) => new Date((j - 2440587.5) * 86_400_000);
  return { kind: 'times', rise: at(transit - h), set: at(transit + h) };
}

/** "6:42 AM" or "06:42" as the phone's clock shows it, in [zone] (the phone's own when empty). */
export function clock(d: Date, zone?: string): string {
  try {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone: zone });
  } catch {
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
}

export function dayLength(rise: Date, set: Date): string {
  const mins = Math.round((set.getTime() - rise.getTime()) / 60_000);
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')} min`;
}

const SYNODIC = 29.530588853;
/** A new moon: 6 January 2000, 18:14 UTC. */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);

/** Days into the moon's cycle at [t] (0 new, about 14.8 full). */
export function moonAge(t: Date): number {
  const days = (t.getTime() - NEW_MOON) / 86_400_000;
  return ((days % SYNODIC) + SYNODIC) % SYNODIC;
}

export const PHASES = [
  'new moon',
  'waxing crescent',
  'first quarter',
  'waxing gibbous',
  'full moon',
  'waning gibbous',
  'last quarter',
  'waning crescent',
];

export type Moon = { phase: string; lit: number; nextFull: Date; nextNew: Date };

/** The phase, the share lit (0 to 100) and the next full and new moon, about. */
export function moonOn(t: Date): Moon {
  const age = moonAge(t);
  const frac = age / SYNODIC;
  const lit = Math.round(((1 - Math.cos(2 * Math.PI * frac)) / 2) * 100);
  const phase = PHASES[Math.round(frac * 8) % 8];
  const until = (target: number) => (target - age + SYNODIC) % SYNODIC || SYNODIC;
  const plus = (days: number) => new Date(t.getTime() + days * 86_400_000);
  return { phase, lit, nextFull: plus(until(SYNODIC / 2)), nextNew: plus(until(0)) };
}
