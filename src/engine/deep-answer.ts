/**
 * The research tool with `deep` (the model's reading that the request needs depth): what the chat
 * does with it. Online on and a task system registered (deep-handoff.ts): the report is made in
 * the background and one line is said now. Otherwise, or when this is already a task's step: the
 * report is made here, with its progress as the status line, saved as a note and shown with its
 * sources. Online off: what the model knows, labelled with where its knowledge ends, and the
 * Approve card for Online lookup. No internet: the research waits for it (online-queue.ts).
 * assistant.ts passes in what it holds (its `done`, the card, the queue), so this file imports
 * none of it. Tested in __tests__/deep-answer-test.ts.
 */
import { onlineAllowed } from '@/engine/online-access';
import { noteHref } from '@/memory/notes-logic';
import {
  DEEP_OFFER,
  handoffLine,
  KNOWLEDGE_LABEL,
  KNOWLEDGE_MAX_TOKENS,
  knowledgePrompt,
  estimatePrompt,
  ESTIMATE_LABEL,
  reportTitle,
} from '@/web/deep-research-logic';
import { RESEARCH_OFF_CARD } from '@/web/research-logic';

import type { WebSource } from '@/web/lookup-logic';

import type { AnswerResult } from './assistant';
import { deepHandoff, deepStep } from './deep-handoff';

export type DeepCtx = {
  question: string;
  asked: string;
  routine: boolean;
  offRecord: boolean;
  saveHere: boolean;
  onText: (full: string) => void;
  status: (line: string) => void;
  done: (text: string, link?: AnswerResult['link']) => AnswerResult;
  offerOnline: (question: string) => string;
  queueOnline: (
    kind: 'research',
    question: string,
    now?: number,
    url?: string,
    more?: { news?: boolean; deep?: boolean },
  ) => string;
  /** Saves the exchange with its sources; its id. */
  remember: (question: string, answer: string, web?: WebSource[]) => Promise<number | undefined>;
};

/**
 * The text to add under a "found nothing" answer: the model's own estimate, labelled, when it has
 * one ("estimate if you can't find it" is honoured, and offered otherwise). Empty when it has none.
 */
export async function estimateAfterNothing(request: string, topic: string): Promise<string> {
  try {
    const { defaultDeps } = require('@/web/research') as typeof import('@/web/research'); // eslint-disable-line @typescript-eslint/no-require-imports
    const known = (
      await defaultDeps.ask(estimatePrompt(request, topic), KNOWLEDGE_MAX_TOKENS)
    ).trim();
    if (!known || /^none\b/i.test(known)) return '';
    return `\n\n${ESTIMATE_LABEL}\n${known}`;
  } catch {
    return '';
  }
}

export async function deepAnswer(
  o: { topic: string; news?: boolean },
  c: DeepCtx,
): Promise<AnswerResult> {
  // Lazy: the research modules and the model load only for a request that needs them.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { deepResearch, deepDeps } =
    require('@/web/deep-research') as typeof import('@/web/deep-research');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const handoff = deepHandoff();
  // Handed to a task: only when it would run (Online on); off and offline are answered here.
  if (handoff && !handoff.inTask() && onlineAllowed()) {
    const started = await handoff
      .start({ question: c.question, topic: o.topic, news: !!o.news, offTheRecord: c.offRecord })
      .catch(() => null);
    if (started) {
      return {
        ...c.done(handoffLine(started.name)),
        task: { id: started.id, name: started.name },
      };
    }
  }
  const r = await deepResearch(
    o.topic,
    { onText: c.onText, onStatus: c.status, onStep: deepStep },
    deepDeps,
    !!o.news,
  );
  // Online lookup is off: what the model knows, labelled, and the card that turns it on.
  if (r.off) {
    const how = c.routine ? '' : c.offerOnline(c.asked);
    let known = '';
    try {
      const { defaultDeps } = require('@/web/research') as typeof import('@/web/research'); // eslint-disable-line @typescript-eslint/no-require-imports
      known = (await defaultDeps.ask(knowledgePrompt(o.topic), KNOWLEDGE_MAX_TOKENS)).trim();
    } catch {
      known = '';
    }
    if (!how && !known) return c.done(RESEARCH_OFF_CARD);
    return c.done(
      [
        known ? `${KNOWLEDGE_LABEL}\n${known}` : RESEARCH_OFF_CARD,
        how ? `${DEEP_OFFER} ${how}` : '',
      ]
        .filter(Boolean)
        .join('\n\n'),
    );
  }
  // No internet: the research waits and runs once back online.
  if (r.offline && !c.offRecord && !c.routine) {
    const text = c.queueOnline('research', o.topic, Date.now(), undefined, {
      news: o.news,
      deep: true,
    });
    return { ...c.done(text), waitingOnline: true };
  }
  if (r.nothing && !c.routine) {
    const add = await estimateAfterNothing(c.question, o.topic);
    if (add) {
      c.onText(r.text + add);
      r.text += add;
    }
  }
  const stopped = !r.text;
  let link: AnswerResult['link'];
  let savedId: number | undefined;
  // The report is kept as a note (not when Off the record, or a stopped or empty run).
  if (!r.local && !stopped && c.saveHere) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { saveNote } = require('@/memory/notes') as typeof import('@/memory/notes');
    const id = await saveNote(reportTitle(o.topic), r.noteText).catch(() => null);
    if (id != null) link = { label: 'Open the saved report', href: noteHref(id) };
    savedId = await c.remember(c.question, r.text, r.web).catch(() => undefined);
  }
  const out: AnswerResult = {
    savedId,
    text: r.text,
    usedPhoto: null,
    sources: [],
    ms: r.ms,
    ttftMs: 0,
    web: r.web,
    queries: r.queries,
    pagesRead: r.pagesRead,
    webQuery: r.queries[0],
    webLink: !r.local && !!r.queries[0],
    // Nothing usable found: the search window opens by itself on it (docs/decisions/0018).
    ...(r.nothing && !r.local && !c.routine
      ? { browserQuery: r.queries[0] || o.topic, openBrowser: true }
      : {}),
    ...(link ? { link } : {}),
    ...(r.local ? { local: true } : {}),
  };
  return out;
}
