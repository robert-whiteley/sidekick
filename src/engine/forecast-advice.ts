/**
 * Advice whose right answer depends on the weather to come (what to wear in a named town, whether
 * Sunday suits a party in the garden; decide.ts `advice`): the forecast is looked up like any
 * other (location.ts), and the model writes the advice from it, in the person's language. With no
 * forecast to go by the reply starts by saying so, by code: it is never left to the model, which
 * at times wrote a likely one. Pure; tested in __tests__/forecast-advice-test.ts.
 */
import type { ResultCard } from './cards';

/** Put before the reason there is no forecast (Online lookup off, no place, no internet). */
export const NOT_CHECKED = "I haven't checked the forecast, so I can't say yet.";

/**
 * The forecast as rows for the answer prompt: its own words (place, day, sky, temperatures, rain,
 * wind) and the hours across the time asked about, then how the advice is written from them.
 */
export function forecastRows(text: string, card: ResultCard): string {
  const hours =
    card.type === 'weather'
      ? card.hours
          .map((h) => `${h.at} ${h.temp}°${card.unit}${h.rainMm ? `, rain ${h.rainMm} mm` : ''}`)
          .join('; ')
      : '';
  return (
    `The forecast, looked up for this question:\n${text}\n` +
    (hours ? `By the hour: ${hours}\n` : '') +
    'Answer from this forecast, in two to four sentences: first the advice they asked for (what to wear or take, yes or no, or which part of the day), then the forecast it rests on, with its place and day. Give no other weather than the rows do, and do not tell them to check a forecast.\n'
  );
}
