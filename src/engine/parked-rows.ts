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
