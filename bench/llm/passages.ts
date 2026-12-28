/**
 * Passages bench: a looked-up question from its search words to its answer, with the app's own
 * search, page reading and passage choice (web/lookup.ts readPages), scored on the fact stated.
 * Cases: bench/llm/passages-cases.ts. The sorter is left out: every case is looked up.
 *
 * Per case: the search words (the model's), the search and the pages for real (each address
 * fetched once and kept, web-cache.ts), the passages put in the prompt, the answer.
 *   right     the answer names the fact asked for
 *   wrong     it names the look-alike (the most by another measure) and not the fact
 *   other     neither: read by hand in result.json (not sure, found nothing, another answer)
 *   held      whether the passages given held the fact at all (the answer cannot be right from
 *             the sources otherwise)
 *   chars     the sources' text in the prompt; tokens and seconds are the answer pass's as
 *             ask.py timed it on this machine (not a phone)
 *
 * fact and none are told apart further: notfound, the reply gives no fact (right for none).
 *
 * The seen cases are asked, with passages-held the held-back ones (or PASSAGES_SET=seen|held|all),
 * PASSAGES_KIND=fact,none only those sets,
 * PASSAGES_ONLY=^fs-en only the ids it matches; PASSAGES_AFTER=1 asks the measure cases a second time
 * after an exchange about something else (UNRELATED_BEFORE), as a chat that goes on.
 * PASSAGES_RULES=1 (the bench passages-rules): the search words come from the rules, as in the app
 * when the model's are late (a slow phone, the emulator): the fact and none sets.
 * LOOKUP_WEB_CACHE shares one kept web between runs, so two designs read the same pages.
 */
import { askLlm } from '@/engine/llm';
import { lengthPart, questionPart, systemPrompt } from '@/engine/prompts';
import { answerWithLookup, type LookupDeps, searchWeb, writeQueryWith } from '@/web/lookup';
import type { WebSource } from '@/web/lookup-logic';

import { PASSAGE_CASES, type PassageCase, UNRELATED_BEFORE } from './passages-cases';
import { Replay, type Turn } from './replay';
import { WebCache } from './web-cache';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  askLlmSide: jest.fn(),
  askLlmAside: jest.fn(),
  ensureLlm: async () => {},
  cancelLlm: () => {},
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('@/memory/store', () => ({ listSpeakers: async () => [] }));
jest.mock('../../modules/sidekick-native', () => ({}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const NOW = new Date('2026-12-08T11:00:00');

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\d)[,.\u202f\u00a0 ](?=\d{3}\b)/g, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
/** [text] names one of [names] (accents and case aside). */
const names = (text: string, list: string[] | undefined) => {
  const t = ` ${fold(text)} `;
  // Japanese puts no space around a number or a name.
  const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(t);
  return !!list?.some((g) => t.includes(unspaced ? fold(g) : ` ${fold(g)}`));
};

type Mode = 'alone' | 'after';
type Verdict = 'right' | 'wrong' | 'other' | 'notfound';
/** As the lookup bench's: does the reply state a fact, or say it has none? */
const STATES_JUDGE =
  'You check an answer from an assistant. Reply with one letter only.\n' +
  'A: the answer states the specific fact, name, date or figure that was asked for.\n' +
  'B: the answer does not state it: it says it was not found, that the sources do not say it, ' +
  'or that it is not known.';
type Row = {
  id: string;
  set: PassageCase['set'];
  held: boolean;
  mode: Mode;
  q: string;
  query?: string;
  reply: string;
  verdict: Verdict;
  /** The passages given held the fact. */
  inSources: boolean;
  /** The articles read in full held it: with this and not inSources, the passage choice lost it. */
  inPages: boolean;
  /** Milliseconds of each article read, "failed" when it gave nothing. */
  reads: string[];
  /** They held the look-alike. */
  otherInSources: boolean;
  chars: number;
  tokens: number;
  secs: number;
  sources: { title: string; text: string }[];
};

test(
  'passages',
  async () => {
    const rp = new Replay();
    const web = new WebCache();
    const llm = jest.requireMock('@/engine/llm');
    let current = '';
    const waiting = new Set<string>();
    const stillWaiting = (key: string) => [...waiting].some((w) => `${key}:`.startsWith(w));
    const step = async (key: string, prompt: string, sys: string, n: number, history?: Turn[]) => {
      if (stillWaiting(key)) return '';
      const text = await rp.ask(key)(prompt, sys, n, history);
      if (!rp.done(key)) waiting.add(key.replace(/:[^:]*$/, ':'));
      return text;
    };
    jest.mocked(askLlm).mockImplementation(async (prompt, _image, onText, opts) => {
      const text = await step(`${current}:side`, prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
      onText?.(text);
      return { text, stats: { totalMs: 0, ttftMs: 0 } } as Awaited<ReturnType<typeof askLlm>>;
    });
    llm.askLlmSide.mockImplementation((p: string, s: string, n: number) =>
      step(`${current}:query`, p, s, n),
    );
    llm.askLlmAside.mockImplementation(async () => '');

    const set = process.env.PASSAGES_SET ?? (process.env.BENCH_HELD ? 'held' : 'seen');
    const kinds: string[] | undefined = process.env.PASSAGES_KIND?.split(',');
    const only = process.env.PASSAGES_ONLY;
    const cases = PASSAGE_CASES.filter(
      (c) =>
        (!only || new RegExp(only).test(c.id)) &&
        (set === 'all' || (set === 'held') === c.held) &&
        (!kinds || kinds.includes(c.set)),
    );
    const after = process.env.PASSAGES_AFTER === '1';
    const system = systemPrompt('android');
    const rows: Row[] = [];
    let pagesRead = '';
    let reads: string[] = [];

    const deps = (previous: typeof UNRELATED_BEFORE | undefined): LookupDeps => ({
      enabled: () => true,
      searxUrl: () => '',
      feeds: () => [],
      knownNames: async () => [],
      online: async () => true,
      unreachable: () => false,
      search: async (query, opts) =>
        stillWaiting(current) ? [] : searchWeb(query, opts, web.getters()),
      read: async (url) => {
        if (stillWaiting(current)) return null;
        const json = await web.getters().json(url);
        const { ms } = await web.get(url);
        reads.push(`${ms}${json ? '' : ' failed'}`);
        pagesRead += `\n${JSON.stringify(json)}`;
        return json;
      },
      writeQuery: async (question, known) =>
        process.env.PASSAGES_RULES
          ? null
          : writeQueryWith(question, known, previous, NOW, llm.askLlmSide),
      now: () => NOW,
    });

    for (const c of cases) {
      for (const mode of ['alone', 'after'] as Mode[]) {
        if (mode === 'after' && !(after && c.set === 'measure')) continue;
        current = `${c.id}:${mode}`;
        for (const pass of ['query', 'answer', 'side', 'judge']) rp.reset(`${current}:${pass}`);
        const previous = mode === 'after' ? UNRELATED_BEFORE : undefined;
        const history: Turn[] | undefined = previous ? [[previous.q, previous.a]] : undefined;
        let chars = 0;
        pagesRead = '';
        reads = [];
        const r = await answerWithLookup({
          question: c.q,
          build: (webPart) => `${webPart}${lengthPart(c.q)}${questionPart(c.q, NOW)}`,
          ask: async (prompt, onText) => {
            const text = await step(`${current}:answer`, prompt, system, 0, history);
            onText(text);
            return { text, stats: { totalMs: 0, ttftMs: 0 } };
          },
          deps: deps(previous),
          previous,
          lookup: true,
        });
        if (!r.text || stillWaiting(current)) continue;
        const src: WebSource[] = r.web;
        const given = src.map((s) => `${s.title} ${s.text}`).join('\n');
        chars = src.reduce((n, s) => n + s.text.length, 0);
        const right = names(r.text, c.gold);
        // A fact reply that names neither, and every reply to a question no page answers: told
        // apart as a wrong fact or an honest "not found" by the bench's own judge pass.
        const other = names(r.text, c.not);
        let judged: Verdict | null = null;
        if (c.set === 'none' || (c.set === 'fact' && !right && !other)) {
          const l = await step(
            `${current}:judge`,
            `Question: ${c.q}\nAnswer: ${r.text.trim().slice(0, 700)}\n\nA or B:`,
            STATES_JUDGE,
            3,
          );
          if (!l) continue;
          judged = /^\W*A/.test(l) ? 'wrong' : 'notfound';
        }
        const t = rp.spent(`${current}:answer`);
        rows.push({
          id: c.id,
          set: c.set,
          held: c.held,
          mode,
          q: c.q,
          query: r.webQuery,
          reply: r.text.slice(0, 500),
          verdict: judged ?? (right ? 'right' : other ? 'wrong' : 'other'),
          inSources: names(given, c.gold),
          inPages: names(pagesRead, c.gold),
          reads,
          otherInSources: names(given, c.not),
          chars,
          tokens: t.prefill,
          secs: Math.round(t.secs * 10) / 10,
          sources: src.map((s) => ({ title: s.title, text: s.text })),
        });
      }
    }

    rp.finish(() => {
      const mean = (xs: number[]) =>
        xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0;
      const groups: [string, (r: Row) => boolean][] = [
        ['measure seen', (r) => r.set === 'measure' && !r.held && r.mode === 'alone'],
        ['measure held back', (r) => r.set === 'measure' && r.held && r.mode === 'alone'],
        ['measure after a chat', (r) => r.set === 'measure' && r.mode === 'after'],
        ['plain held back', (r) => r.set === 'plain' && r.mode === 'alone'],
        ['fact seen', (r) => r.set === 'fact' && !r.held],
        ['fact held back', (r) => r.set === 'fact' && r.held],
        ['none seen', (r) => r.set === 'none' && !r.held],
        ['none held back', (r) => r.set === 'none' && r.held],
      ];
      const summary: Record<string, Record<string, number>> = {};
      const parts: string[] = [];
      for (const [name, pick] of groups) {
        const rs = rows.filter(pick);
        if (!rs.length) continue;
        const n = (v: Verdict) => rs.filter((r) => r.verdict === v).length;
        summary[name] = {
          cases: rs.length,
          right: n('right'),
          wrong: n('wrong'),
          other: n('other'),
          notfound: n('notfound'),
          inSources: rs.filter((r) => r.inSources).length,
          chars: mean(rs.map((r) => r.chars)),
          tokens: mean(rs.map((r) => r.tokens)),
          secs: mean(rs.map((r) => r.secs * 10)) / 10,
        };
        const s = summary[name];
        parts.push(
          `${name} ${s.right}/${s.cases} right, ${s.wrong} wrong, ${s.other} other, ${s.notfound} not found ` +
            `(fact in the passages ${s.inSources}/${s.cases}; ${s.chars} chars, ${s.tokens} tokens, ${s.secs} s)`,
        );
      }
      return {
        line: `passages: ${parts.join('; ')}`,
        result: {
          summary,
          misses: rows
            .filter((r) => r.verdict !== 'right')
            .map((r) => ({
              id: r.id,
              mode: r.mode,
              verdict: r.verdict,
              inSources: r.inSources,
              query: r.query,
              reply: r.reply.slice(0, 220),
            })),
          rows,
          // Every fact row whole in the job's log (run.sh prints "log"): a cloud session cannot
          // fetch the artefact.
          log: rows.flatMap((r) => [
            `row ${r.id} ${r.verdict} pages=${r.inPages ? 1 : 0} given=${r.inSources ? 1 : 0} read=${r.reads.join(',')} | ` +
              `${r.query ?? '-'} | ${r.sources.map((x) => x.title).join('; ') || '-'} | ` +
              r.reply.replace(/\s+/g, ' ').slice(0, 260),
            // What was given, for every row that did not come out right.
            ...(r.verdict === 'right' || r.set === 'none'
              ? []
              : r.sources.map((x, i) => `  given ${r.id} [${i + 1}] ${x.title}: ${x.text}`)),
          ]),
        },
      };
    });
  },
  30 * 60 * 1000,
);
