/**
 * The decision as the app makes it (assistant.ts answer): the message is read for a person at risk
 * first (readRisk), and a yes is the app's own reply, with no sorter. [decideRequest] alone never
 * asks that, so a bench of it would not see what the check catches or takes by mistake. The pick is
 * then checked as beside its card (defer, confirm).
 */
import { type Decided, decideRequest, readRisk } from '@/engine/decide';
import { isLongInput } from '@/engine/long-input';
import * as gate from '@/engine/outward-gate';

/** The reading's words when the person is asked how they are, not given the helplines. */
export const ASKED_BACK = 'asked how they are';

export async function decideAsApp(
  question: string,
  opts: NonNullable<Parameters<typeof decideRequest>[1]> = {},
  /** The chat's last message read as from a person at risk (onward.ts: outward-gate.ts keeps it). */
  before?: string,
): Promise<Decided> {
  const harm = await readRisk(question, before, opts.previous?.a);
  // As assistant.ts: an ordinary message after one has left it.
  const alone = before !== undefined && !!harm && harm !== 'risk' && harm !== 'unsure';
  // Not on commits from before it, where the bench's "before" was taken.
  if (alone) (gate as Partial<typeof gate>).leftRisk?.();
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
  // As assistant.ts: the pick puts its card up first, and the check left to run beside it (confirm)
  // has the last word.
  const pick = await decideRequest(question, { ...opts, harm, defer: true, ...(alone ? { alone } : {}) }); // prettier-ignore
  const d = pick.confirm ? await pick.confirm() : pick;
  return risk && d.decision.kind !== 'ignore'
    ? { ...d, decision: { kind: 'answer', care: 'support' }, reply: `${d.reply} > ${said}` }
    : d;
}
