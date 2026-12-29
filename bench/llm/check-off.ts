/**
 * Checks left out of a bench run (CHECKS_OFF, replay.ts): "TOLD,NEED" or, where two files use the
 * name, "premise-logic:CLAIM"; "TOLD=B" answers B instead. Bench only: the app cannot reach it.
 * A check left out gets the reply with which the app goes on as if it had not been asked: no reply
 * for most (unread, the pick stands), else the letter below.
 */
const SAYS_NOTHING: Record<string, string> = {
  'act-logic:ACT': 'N',
  'care-logic:HARM': 'N',
  'care-logic:PLAIN': 'A',
  'care-logic:FEELS': 'B',
  'care-logic:STILL_RISK': 'B',
  // Asked after a first yes, to take it back: left out, the first yes stands.
  'look-gate-logic:SEEN_OWN': 'A',
  'look-gate-logic:SIGHT': 'A',
};

export type Off = ReadonlyMap<string, string | undefined>;

export const parseOff = (list: string): Off =>
  new Map(
    list
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => {
        const [id, says] = x.split('=');
        return [id, says] as const;
      }),
  );

/** The reply that stands in for [check] when it is left out; undefined: it is asked. */
export function offReply(off: Off, check: string): string | undefined {
  const id = [check, check.replace(/^.*:/, '')].find((x) => off.has(x));
  return id === undefined ? undefined : (off.get(id) ?? SAYS_NOTHING[check] ?? '');
}
