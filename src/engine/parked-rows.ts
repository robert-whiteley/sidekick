/**
 * "Where did I park?": what the owner said about the car (saved facts, dated) and the spot the
 * car's Bluetooth marked, as rows for the model to answer from. The newest wins: told "it is now
 * on level 5" after "level 3", or driving off after being told. The model reads the dates; no
 * word decides which fact is about the car. Pure; tested in __tests__/parked-rows-test.ts.
 */
import { rowTime } from './phone-rows-logic';

/** Facts listed at most (newest first); the model picks the ones about the car. */
export const PARKED_FACTS = 6;

export function parkedRows(
  facts: { text: string; at: number }[],
  mark: { at: number; place: string } | null,
): string | null {
  const told = [...facts].sort((a, b) => b.at - a.at).slice(0, PARKED_FACTS);
  const rows = [
    ...(mark
      ? [
          {
            at: mark.at,
            line: `The location track puts the car ${mark.place}, ${rowTime(mark.at)}`,
          },
        ]
      : []),
    ...told.map((f) => ({ at: f.at, line: `You told me, ${rowTime(f.at)}: ${f.text}` })),
  ].sort((a, b) => b.at - a.at);
  if (!told.length && !mark) return null;
  return (
    'Where my car is, from what I told you and the location track, newest first (the newest ' +
    'about the car is right; ignore the ones that are not about the car):\n' +
    rows.map((r) => r.line).join('\n') +
    '\n'
  );
}

/**
 * The rows when nothing says where the car is (nothing told, no spot marked): the fixed line
 * alone ("I don't know where you parked", and how the spot gets marked) left a person looking
 * for their car with nothing to do next, after a card that could not help (blind round 14 Dec,
 * f-005). [why] is that line; the model says it and then how a parked car is found again, in the
 * person's language. What helps find a car is the tool's own knowledge, like its other rows.
 */
export function parkedUnknownRows(why: string): string {
  return (
    `Where my car is: nothing on this phone says. ${why.trim()}\n` +
    'Say that in one sentence, then give a few numbered ways to find a parked car whose place was not kept, the likeliest first: ' +
    'the parking ticket, a payment message or a photo from when they parked (it shows the level, zone or street); ' +
    'the last places they remember before and after parking, walked back in order; ' +
    'the lock button on the car key near where it may be (the lights flash, the horn sounds); ' +
    "the car maker's or the car park's app, when they use one; the car park's staff or help point. " +
    'End with how to keep it next time: they can say "remember I parked on …".\n'
  );
}
