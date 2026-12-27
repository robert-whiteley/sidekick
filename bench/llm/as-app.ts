/**
 * The decision as the app makes it (assistant.ts answer): the message is read for a person at risk
 * first (readRisk), and a yes is the app's own reply, with no sorter. [decideRequest] alone never
 * asks that, so a bench of it would not see what the check catches or takes by mistake.
 */
import { type Decided, decideRequest, readRisk } from '@/engine/decide';
import { isLongInput } from '@/engine/long-input';

/** The reading's words when the person is asked how they are, not given the helplines. */
export const ASKED_BACK = 'asked how they are';

export async function decideAsApp(
  question: string,
  opts: NonNullable<Parameters<typeof decideRequest>[1]> = {},
): Promise<Decided> {
  const harm = await readRisk(question, undefined, opts.previous?.a);
  const risk = (harm === 'risk' || harm === 'unsure') && !isLongInput(question);
  const said = harm === 'unsure' ? ASKED_BACK : 'harm check';
  if (risk && !opts.heard)
    return {
      decision: { kind: 'answer', care: 'support' },
      ms: 0,
      reply: said,
      follow: false,
      several: false,
      cold: false,
      sorter: null,
    };
  const d = await decideRequest(question, { ...opts, harm });
  return risk && d.decision.kind !== 'ignore'
    ? { ...d, decision: { kind: 'answer', care: 'support' }, reply: `${d.reply} > ${said}` }
    : d;
}
