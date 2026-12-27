/**
 * Advice whose right answer depends on the weather to come (what to wear in a named town, whether
 * Sunday suits a party in the garden; decide.ts `advice`): the forecast is looked up like any
 * other (location.ts), and the model writes the advice from it, in the person's language. With no
 * forecast to go by the reply starts by saying so, by code: it is never left to the model, which
 * at times wrote a likely one. Pure; tested in __tests__/forecast-advice-test.ts.
 */
/** Put before the reason there is no forecast (Online lookup off, no place, no internet). */
export const NOT_CHECKED = "I haven't checked the forecast, so I can't say yet.";

/**
 * The forecast as rows for the answer prompt: its own words (place, day, sky, temperatures, rain
 * and its hours, wind), then how the advice is written from them. The temperatures by the hour
 * are left out: given them, half of the answers read them all out (advice bench).
 */
export const forecastRows = (text: string): string =>
  `The forecast for what they ask about, looked up just now:\n${text}\n` +
  'Answer from it in two or three sentences, in the language of their message. First your advice, plainly, in one choice that this weather bears out: what to wear or take; or yes or no to a plan outdoors, and no when it will be wet, stormy or bitterly cold then. Then the forecast it rests on, with its place and day. Give no other weather, and do not tell them to check a forecast.\n';
