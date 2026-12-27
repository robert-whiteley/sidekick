/**
 * A request through the app's own path as assistant.ts runs it, from the words typed to what the
 * person gets, for the benches: the sorter with the chat's last exchange offered (decideRequest,
 * deferred as in the app), the check beside the card (confirm), a request in several parts planned
 * or split and each part run, the argument step (fillCall), then the gate: an action, a card, a
 * question back, or an answer in words. A bench that gives the argument step its tool, or stops
 * at the sorter's label, cannot see a request that never gets there (phone, 22 Dec 2026: one
 * app's notifications, and what Sidekick keeps of the last hour).
 */
import { continueSteps, firstStep } from '@/engine/agent';
import {
  ASK_TOOL,
  type Done,
  ERRAND_TOOLS,
  guessedTools,
  partsMayChain,
} from '@/engine/agent-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { decideRequest, type Decided } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { splitRequest } from '@/engine/multi';
import { ASK_WHICH, type Notifying } from '@/engine/notification-scope-logic';
import { toolByName } from '@/engine/tools-logic';

export type Args = Record<string, unknown>;

/** A state of the chat and the phone the request is written in. */
export type State = {
  name: string;
  previous?: { q: string; a: string };
  screen?: boolean;
  /** A text is being read aloud. */
  reading?: boolean;
  /** A draft waits, as it was read back. */
  draft?: string;
  photo?: boolean;
};

/** What the request came to: a call the app would run or put on a card, or no tool (words). */
export type End = {
  tool: string;
  args: Args;
  /** Runs, waits on a card for all of them, or asks which app. */
  how: 'call' | 'all card' | 'asked which' | 'words';
  /** Settled by a reading of the request itself: the pick's own check has nothing left to say. */
  settled?: true;
};

export type EndToEnd = {
  /** The model, for the request being asked now. */
  ask: () => (prompt: string, system: string, maxTokens: number) => Promise<string>;
  now: Date;
  phone: Notifying;
};

/** The parts of the path that a bench calls: one request, and the argument step alone. */
export function endToEnd({ ask, now, phone }: EndToEnd) {
  const wouldAsk = (tool: string, args: Args) =>
    gateFor(riskOf(tool, args, toolByName(tool)?.risk), {
      askBeforeApps: true,
      grantedForRequest: false,
      routine: false,
    }) === 'ask';

  /** The argument step for [tool], as tools.ts fillTool runs it, and what the call comes to. */
  const filled = async (
    q: string,
    tool: string,
    previous?: State['previous'],
    erase?: boolean,
    moved?: boolean,
  ): Promise<End> => {
    const g = await fillCall(q, tool, {
      ask: (p, system, max) => ask()(p, system, max),
      now,
      notifying: () => phone,
      ...(previous ? { previous } : {}),
      ...(erase ? { erase } : {}),
      ...(moved ? { moved } : {}),
    }).catch(() => null);
    if (!g?.tool || g.tool === 'none' || (g.error && tool === 'missed'))
      return { tool, args: g?.args ?? {}, how: 'words' };
    const args = g.args ?? {};
    const how =
      g.tool === 'missed' && args.from === ASK_WHICH
        ? 'asked which'
        : riskOf(g.tool, args).everything
          ? 'all card'
          : 'call';
    return { tool: g.tool, args, how, ...(g.settled ? { settled: true as const } : {}) };
  };

  /** One request (or a part of one) as assistant.ts answers it. */
  const one = async (
    q: string,
    st: State,
    part: State['previous'] | null | undefined,
    route: string[],
  ): Promise<End[]> => {
    const asPart = part !== undefined;
    const d = await decideRequest(q, {
      ...(!asPart && st.previous ? { previous: st.previous } : {}),
      device: {
        screen: !!st.screen,
        answer: !!st.previous,
        ...(st.reading ? { reading: true } : {}),
      },
      ...(!asPart && st.draft ? { draftOpen: true, draft: st.draft } : {}),
      ...(!asPart && st.photo ? { photo: true } : {}),
      part: asPart,
      offline: true,
      defer: true,
    });
    let decision = d.decision;
    let several = d.several;
    let confirm = d.confirm;
    const said = [d.reply];
    const checked = async () => {
      const f: Decided | undefined = await confirm?.();
      confirm = undefined;
      if (!f || decisionLabel(f.decision) === decisionLabel(decision)) return false;
      decision = f.decision;
      said.push(f.reply);
      return true;
    };
    const words = (): End[] => [{ tool: decisionLabel(decision), args: {}, how: 'words' }];
    const end = (ends: End[]) => {
      route.push(said.join(' | '));
      return ends;
    };
    const waits =
      decision.kind === 'do' &&
      !decision.args &&
      !ERRAND_TOOLS.has(decision.tool) &&
      wouldAsk(decision.tool, {});
    if (confirm && !waits) await checked();
    if (several && !asPart) {
      const guess = guessedTools(d.reply);
      const ends: End[] = [];
      if (partsMayChain(d.reply)) {
        const first = await firstStep(q, null, guess);
        if (first.plan) {
          const done: Done[] = [];
          let step: (typeof first.plan)[number] | null = first.plan[0];
          let before = d.follow ? st.previous : undefined;
          while (step && done.length < 6) {
            route.push(`${step.tool}: ${step.do}`);
            const e: End =
              step.tool === ASK_TOOL
                ? { tool: 'ask', args: {}, how: 'words' }
                : await filled(step.do, step.tool, before);
            ends.push(e);
            before = { q: step.do, a: 'Done.' };
            done.push({ step, text: 'Done.', items: [], state: 'done' });
            step = (await continueSteps(q, null, guess, done)).step;
          }
          return end(ends);
        }
      }
      const split = await splitRequest(q).catch(() => null);
      const parts = split?.parts ?? [];
      if (parts.length > 1 || (parts.length === 1 && parts[0] !== q)) {
        let before: State['previous'] | null = d.follow ? (st.previous ?? null) : null;
        for (const p of parts) {
          ends.push(...(await one(p, st, before, route)));
          before = { q: p, a: 'Done.' };
        }
        return end(ends);
      }
      several = false;
    }
    for (let round = 0; round < 2; round++) {
      if (decision.kind !== 'do') return end(words());
      // Settled by a check already (assistant.ts takes these as they are, with no argument step).
      const e: End = decision.args
        ? { tool: decision.tool, args: decision.args, how: 'call' }
        : await filled(
            q,
            decision.tool,
            decision.previous ?? part ?? undefined,
            decision.erase,
            decision.moved,
          );
      const tool = decision.tool;
      // The check left to the card's wait: it takes the card back when it says otherwise.
      if (!e.settled && confirm && (await checked())) continue;
      return end([e.how === 'words' ? { ...e, tool: `${tool} (no call)` } : e]);
    }
    return end(words());
  };

  return { filled, one };
}
