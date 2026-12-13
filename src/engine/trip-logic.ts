/**
 * The `trip` tool, the pure part: links for one leg of a journey or errand. No account, no key and
 * no request is made here: every link is a web address that opens in the browser or the Maps app
 * when it is tapped, and nothing is booked or sent from the phone. A trip with several legs (to
 * the airport, the flight, from the airport to the place) is several calls of this tool that the
 * agent loop (agent-logic.ts) writes; the model chooses the legs and the mode of each, no word
 * list does. Tested in __tests__/trip-test.ts.
 *
 * Addresses used (all public pages, opened by the user's tap): google.com/maps/dir (Google's
 * documented Maps URLs), google.com/travel/flights (its search takes the trip as words),
 * rome2rio.com/s (all the ways between two places) and, when the model gave airport codes,
 * skyscanner.net. docs/research/integrations-strategy.md lists them.
 */

export const TRIP_BY = [
  'any',
  'flight',
  'train',
  'coach',
  'drive',
  'transit',
  'walk',
  'cycle',
  'quickest',
] as const;
export type TripBy = (typeof TRIP_BY)[number];

export type TripArgs = { to: string; from?: string; by?: string; when?: string };

const enc = encodeURIComponent;
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** A day said as today, tomorrow or a written date: the date and how it reads in the plan. */
export function tripDay(
  when: string | undefined,
  now: Date,
): { iso: string | null; label: string } {
  const w = clean(when).toLowerCase();
  if (!w || /^(now|today|tonight|right now|asap)\b/.test(w))
    return { iso: iso(now), label: 'today' };
  if (/^tomorrow\b/.test(w)) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return { iso: iso(d), label: 'tomorrow' };
  }
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(w);
  if (m) return { iso: w, label: w };
  // A full written date ("Sat Nov 28 2026 10:00", as the date line of a request reads): its day.
  if (/\b(19|20)\d\d\b/.test(w) && /[a-z]{3}/.test(w)) {
    const t = Date.parse(clean(when));
    if (!Number.isNaN(t)) {
      const d = new Date(t);
      return {
        iso: iso(d),
        label: d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }),
      };
    }
  }
  // Any other wording ("next Friday", "on the 20th") goes to the flight search as it was said.
  return { iso: null, label: clean(when) };
}

const IATA = /^[A-Z]{3}$/;

const MODES: Record<string, { travelmode: string; words: string }> = {
  drive: { travelmode: 'driving', words: 'Drive' },
  transit: { travelmode: 'transit', words: 'Public transport' },
  walk: { travelmode: 'walking', words: 'Walk' },
  cycle: { travelmode: 'bicycling', words: 'Cycle' },
};

/** Google Maps directions; no start means the phone's own position. */
export function mapsUrl(from: string, to: string, by: 'drive' | 'transit' | 'walk' | 'cycle') {
  const o = clean(from);
  return (
    'https://www.google.com/maps/dir/?api=1' +
    (o ? `&origin=${enc(o)}` : '') +
    `&destination=${enc(clean(to))}&travelmode=${MODES[by].travelmode}`
  );
}

/** Google Flights, one way, on a day (or the words said); no start means near the phone. */
export function flightsUrl(from: string, to: string, day: { iso: string | null; label: string }) {
  const o = clean(from);
  const on = day.iso ?? day.label;
  return `https://www.google.com/travel/flights?q=${enc(
    `Flights ${o ? `from ${o} ` : ''}to ${clean(to)} on ${on} one way`,
  )}`;
}

/** Skyscanner: only with airport codes (its addresses are made of them). */
export function skyscannerUrl(from: string, to: string, isoDay: string | null): string | null {
  const [a, b] = [clean(from).toUpperCase(), clean(to).toUpperCase()];
  if (!IATA.test(a) || !IATA.test(b)) return null;
  const day = isoDay ? `${isoDay.slice(2, 4)}${isoDay.slice(5, 7)}${isoDay.slice(8, 10)}/` : '';
  return `https://www.skyscanner.net/transport/flights/${a.toLowerCase()}/${b.toLowerCase()}/${day}?adultsv2=1`;
}

/** Rome2Rio: every way between two places (flights, trains, buses, driving) with times and prices. */
export const rome2rioUrl = (from: string, to: string) =>
  `https://www.rome2rio.com/s/${enc(clean(from))}/${enc(clean(to))}`;

/** Trainline's page of times between two towns (its addresses are the names with hyphens). */
export const trainlineUrl = (from: string, to: string) => {
  const slug = (s: string) =>
    clean(s)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  return `https://www.thetrainline.com/train-times/${slug(from)}-to-${slug(to)}`;
};

const link = (label: string, url: string) => `[${label}](${url})`;

/**
 * One leg as a line of tappable links, bold title first. The by: flight, drive, transit, walk,
 * cycle, or any (public transport, driving and every way). Null when there is nowhere to go.
 */
export function tripLeg(a: TripArgs, now: Date): string | null {
  const to = clean(a.to);
  if (!to) return null;
  const from = clean(a.from);
  const by = (TRIP_BY as readonly string[]).includes(a.by ?? '') ? (a.by as TripBy) : 'any';
  const route = `${from ? `from ${from} ` : ''}to ${to}`;
  if (by === 'quickest') {
    // A far place and no way said: the way to an airport, the flight for the day, the way on.
    const day = tripDay(a.when, now);
    const near = from ? `airport near ${from}` : 'nearest airport';
    return [
      `**To the airport${from ? ` from ${from}` : ''}:** ${link('Drive or transit in Google Maps', mapsUrl(from, near, 'drive'))} · ${link('Public transport', mapsUrl(from, near, 'transit'))}`,
      `**Flights ${route}, ${day.label}:** ${link('Google Flights', flightsUrl(from, to, day))}${from ? ` · ${link('All ways on Rome2Rio', rome2rioUrl(from, to))}` : ''}`,
      `**From the airport to ${to}:** ${link('Public transport', mapsUrl(`airport near ${to}`, to, 'transit'))} · ${link('Taxi or drive', mapsUrl(`airport near ${to}`, to, 'drive'))}`,
    ].join('\n');
  }
  if (by === 'flight') {
    const day = tripDay(a.when, now);
    const links = [
      link('Google Flights', flightsUrl(from, to, day)),
      ...(skyscannerUrl(from, to, day.iso)
        ? [link('Skyscanner', skyscannerUrl(from, to, day.iso)!)]
        : []),
      // Rome2Rio needs both ends: no "here" for it.
      ...(from ? [link('All ways on Rome2Rio', rome2rioUrl(from, to))] : []),
    ];
    return `**Flights ${route}, ${day.label}:** ${links.join(' · ')}`;
  }
  if (by === 'train' || by === 'coach') {
    const day = tripDay(a.when, now);
    const words = by === 'train' ? 'Trains' : 'Coaches';
    const links = [
      ...(by === 'train' && from ? [link('Trainline', trainlineUrl(from, to))] : []),
      link(`Public transport in Google Maps`, mapsUrl(from, to, 'transit')),
      ...(from ? [link('All ways on Rome2Rio', rome2rioUrl(from, to))] : []),
      link(
        `Search ${by} tickets`,
        `https://www.google.com/search?q=${enc(`${by} ${from ? `from ${from} ` : ''}to ${to} ${day.label}`)}`,
      ),
    ];
    return `**${words} ${route}, ${day.label}:** ${links.join(' · ')}`;
  }
  if (by === 'any') {
    return (
      `**Ways ${route}:** ${link('Public transport', mapsUrl(from, to, 'transit'))} · ` +
      link('Driving', mapsUrl(from, to, 'drive')) +
      (from
        ? ` · ${link('Every way, with flights and prices (Rome2Rio)', rome2rioUrl(from, to))}`
        : '')
    );
  }
  return `**${MODES[by].words} ${route}:** ${link('Open the route in Google Maps', mapsUrl(from, to, by))}`;
}

/** What the tool says: the leg; a flight or all-ways line also says nothing is booked from here. */
export function tripText(a: TripArgs, now: Date): string | null {
  const leg = tripLeg(a, now);
  if (!leg) return null;
  const search = ['flight', 'train', 'coach', 'quickest', 'any'].includes(a.by ?? 'any') || !a.by;
  return search
    ? `${leg}\nTimes and prices show on those pages; nothing is booked from here.`
    : leg;
}
