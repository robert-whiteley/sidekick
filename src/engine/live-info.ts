/**
 * The live-information tools that reach the internet, on request only (no polling, no background
 * work): what is trending, severe-weather alerts and earthquakes. Online lookup must be on (the
 * same Approve card as every online tool). Only what the request needs leaves the phone: a day
 * for the trending list, a position rounded to about 1 km (alerts) or 11 km (quakes). The
 * answer is written by the model from the rows, with the source links under it.
 */
import { fetchJson, isOnline } from '@/web/lookup';
import {
  alertRows,
  alertSources,
  alertsUrl,
  daysBack,
  inUnitedStates,
  parseAlerts,
  parseQuakes,
  parseTrending,
  quakeRows,
  quakeSources,
  QUAKES_WORLD_URL,
  quakesNearUrl,
  trendingRows,
  trendingSources,
  trendingUrl,
} from '@/web/live-info-logic';
import type { WebSource } from '@/web/lookup-logic';
import { onlineAllowed } from './online-access';

/** Rows for the model and links for under its answer, or words to say instead. */
export type LiveResult = { data: string; web: WebSource[] } | { text: string; needsOnline?: true };

export const OFFLINE_TEXT =
  "There's no internet right now, so I can't get that. Ask again when you're back online.";
const FAILED = "I couldn't get that just now. Try again in a minute.";

/** Whether this request may go online: the setting, then the network. Else what to say. */
async function gate(what: string): Promise<LiveResult | null> {
  if (!onlineAllowed())
    return {
      text: `${what} needs Online lookup, which is off.`,
      needsOnline: true,
    };
  if (!(await isOnline())) return { text: OFFLINE_TEXT };
  return null;
}

/** The most-read Wikipedia articles of the last full day (the day before, else the one before). */
export async function trending(now: Date): Promise<LiveResult> {
  const blocked = await gate('Trending');
  if (blocked) return blocked;
  for (const back of [1, 2]) {
    const day = daysBack(now, back);
    const list = parseTrending(await fetchJson(trendingUrl(day)));
    if (list.length) return { data: trendingRows(list, day), web: trendingSources(list) };
  }
  return { text: FAILED };
}

type Where = { pos: { lat: number; lon: number }; label: string | null };

/** Active US weather alerts at a position. Outside the US nothing is asked. */
export async function weatherAlerts(where: Where): Promise<LiveResult> {
  const { lat, lon } = where.pos;
  if (!inUnitedStates(lat, lon))
    return {
      text: "I can only check official weather alerts for the United States. For anywhere else, your phone's weather app or the national weather service shows them.",
    };
  const blocked = await gate('Weather alerts');
  if (blocked) return blocked;
  const json = await fetchJson(alertsUrl(lat, lon));
  if (json == null) return { text: FAILED };
  return { data: alertRows(parseAlerts(json), where.label), web: alertSources(lat, lon) };
}

/** Earthquakes of the last week near a position, or anywhere in the world with none. */
export async function earthquakes(where: Where | null, now: Date): Promise<LiveResult> {
  const blocked = await gate('Earthquake news');
  if (blocked) return blocked;
  const json = await fetchJson(
    where ? quakesNearUrl(where.pos.lat, where.pos.lon, now) : QUAKES_WORLD_URL,
  );
  if (json == null) return { text: FAILED };
  const list = parseQuakes(json);
  return {
    data: quakeRows(list, where ? (where.label ?? 'here') : null, now),
    web: quakeSources(list),
  };
}
