/**
 * The `links` tool, the pure part: one generic link builder for the errands people hand an
 * assistant that end on a website or the Maps app: a table, a hotel, tickets, a price, a
 * plumber, takeaway, parking, a charger, a recipe, a film. The model picks the kind and fills the
 * words; this file only turns them into web addresses. No account, no key and no request is made
 * here: each link opens in the browser or the Maps app when it is tapped, and nothing is booked
 * or sent from the phone. A request with several parts (a hotel and a table) is several calls
 * the agent loop (agent-logic.ts) writes. Trains and flights are the `trip` tool (trip-logic.ts).
 * Tested in __tests__/links-test.ts.
 *
 * Addresses used (public search pages, opened by the user's tap; none is read back by the app):
 * google.com/maps/search (Google's documented Maps URLs), google.com/travel/hotels and
 * booking.com/searchresults.html (hotels), opentable.com/s (tables), ticketmaster.com/search
 * (tickets), google.com/search?tbm=shop (prices), ubereats.com/search (takeaway),
 * bbcgoodfood.com/search (recipes) and justwatch.com/search (where a film or show streams).
 * docs/research/integrations-strategy.md lists them.
 */
import { tripDay } from './trip-logic';

export const LINK_KINDS = [
  'restaurant',
  'hotel',
  'event',
  'shopping',
  'service',
  'takeaway',
  'parking',
  'charging',
  'recipe',
  'film',
] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export type LinksArgs = { kind: string; query?: string; near?: string; when?: string };

const enc = encodeURIComponent;
const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const link = (label: string, url: string) => `[${label}](${url})`;

/** Google Maps search for words ("pizza near Coventry"); with no place, around the phone. */
export function mapsSearchUrl(query: string, near?: string): string {
  const n = clean(near);
  const q = clean(query);
  return `https://www.google.com/maps/search/?api=1&query=${enc(n ? `${q} near ${n}` : `${q} near me`)}`;
}

/** Google Search with the words, for a page the user reads in the browser (never read back). */
export const googleSearchUrl = (q: string, shopping = false) =>
  `https://www.google.com/search?${shopping ? 'tbm=shop&' : ''}q=${enc(clean(q))}`;

/** A day and a nights count from the words, for a hotel: today, tomorrow or a date; one night. */
function stay(when: string | undefined, now: Date): { from: string; to: string } | null {
  const d = tripDay(when, now);
  if (!d.iso) return null;
  const [y, m, day] = d.iso.split('-').map(Number);
  const next = new Date(y, m - 1, day + 1);
  const p = (n: number) => String(n).padStart(2, '0');
  return {
    from: d.iso,
    to: `${next.getFullYear()}-${p(next.getMonth() + 1)}-${p(next.getDate())}`,
  };
}

const NOTHING_BOOKED = 'Prices and times show on those pages; nothing is booked from here.';

/**
 * The links for one kind of errand, as a bold title and a line of tappable links; null when the
 * kind is unknown or there is nothing to look for.
 */
export function linksLine(a: LinksArgs, now: Date): string | null {
  const kind = clean(a.kind).toLowerCase() as LinkKind;
  if (!(LINK_KINDS as readonly string[]).includes(kind)) return null;
  const q = clean(a.query);
  const near = clean(a.near);
  const place = near ? ` near ${near}` : ' near you';
  const day = clean(a.when) ? tripDay(a.when, now) : null;
  const on = day ? `, ${day.label}` : '';
  const subject = q || near;
  switch (kind) {
    case 'restaurant': {
      const term = q || 'restaurants';
      const time = day?.iso ? `&dateTime=${enc(`${day.iso}T19:00`)}` : '';
      return (
        `**${q ? q : 'Restaurants'}${place}${on}:** ` +
        [
          link(
            'Open in Google Maps (ratings, opening hours, call)',
            mapsSearchUrl(term + ' restaurant', near),
          ),
          link(
            'Book a table on OpenTable',
            `https://www.opentable.com/s?covers=2${time}&term=${enc(clean(`${term} ${near}`))}`,
          ),
        ].join(' · ')
      );
    }
    case 'hotel': {
      const where = near || q;
      if (!where) return null;
      const s = stay(a.when, now);
      const dates = s ? `&checkin=${s.from}&checkout=${s.to}` : '';
      return (
        `**Hotels in ${where}${on}:** ` +
        [
          link(
            'Google Hotels',
            `https://www.google.com/travel/search?q=${enc(`hotels in ${where}`)}${s ? `&checkin=${s.from}&checkout=${s.to}` : ''}`,
          ),
          link(
            'Booking.com',
            `https://www.booking.com/searchresults.html?ss=${enc(where)}${dates}`,
          ),
        ].join(' · ')
      );
    }
    case 'event': {
      if (!subject) return null;
      return (
        `**Tickets and events: ${subject}${on}:** ` +
        [
          link('Ticketmaster', `https://www.ticketmaster.com/search?q=${enc(subject)}`),
          link(
            'Search the web',
            googleSearchUrl(`${subject} tickets${near && q ? ` ${near}` : ''}`),
          ),
        ].join(' · ')
      );
    }
    case 'shopping': {
      if (!q) return null;
      return `**Prices for ${q}:** ${link('Compare prices on Google Shopping', googleSearchUrl(q, true))}`;
    }
    case 'service': {
      if (!q) return null;
      return `**${q}${place}:** ${link('Open in Google Maps (ratings, opening hours, call)', mapsSearchUrl(q, near))}`;
    }
    case 'takeaway': {
      const term = q || 'takeaway';
      return (
        `**${term === 'takeaway' ? 'Takeaway' : `${term} takeaway`}${place}:** ` +
        [
          link('Open in Google Maps', mapsSearchUrl(`${term} takeaway`, near)),
          link('Uber Eats', `https://www.ubereats.com/search?q=${enc(term)}`),
        ].join(' · ')
      );
    }
    case 'parking':
      return `**Parking${near ? ` near ${near}` : ' near you'}:** ${link('Open in Google Maps', mapsSearchUrl('car park', near))}`;
    case 'charging':
      return `**EV charging${near ? ` near ${near}` : ' near you'}:** ${link('Open in Google Maps', mapsSearchUrl('EV charging station', near))}`;
    case 'recipe': {
      if (!q) return null;
      return (
        `**Recipes for ${q}:** ` +
        [
          link('BBC Good Food', `https://www.bbcgoodfood.com/search?q=${enc(q)}`),
          link('Search the web', googleSearchUrl(`${q} recipe`)),
        ].join(' · ')
      );
    }
    case 'film': {
      if (!q) return null;
      return `**Where to watch ${q}:** ${link('JustWatch', `https://www.justwatch.com/search?q=${enc(q)}`)}`;
    }
  }
}

/** What the tool says: the line, and that nothing is booked for the kinds that take bookings. */
export function linksText(a: LinksArgs, now: Date): string | null {
  const line = linksLine(a, now);
  if (!line) return null;
  const k = clean(a.kind).toLowerCase();
  return ['restaurant', 'hotel', 'event', 'takeaway'].includes(k)
    ? `${line}\n${NOTHING_BOOKED}`
    : line;
}
