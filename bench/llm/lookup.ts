/**
 * Online lookup bench: does the phone's model, with the app's own prompts and search code, answer
 * hard factual questions correctly, say honestly when it is not sure, look things up when it
 * should (and not when it need not), and how long does it take? Each case is asked twice: with
 * Online off and with Online on. Cases: bench/llm/lookup-cases.ts (SimpleQA, FreshQA, and own
 * multi-hop, time-sensitive, conditional, ambiguous and control questions).
 *
 * The path is the app's (assistant.ts): the sorter (decideRequest) first; a lookup with Online off
 * is the app's fixed reply (LOOKUP_OFF_REPLY: it can't check and says how to go online); a
 * lookup with Online on runs askWithLookup (answerWithLookup) with the real search code
 * (Wikipedia, DuckDuckGo Instant Answers, GDELT for news), each address fetched once for real
 * and kept (web-cache.ts); a plain answer goes through the same call, which lets the model ask
 * for a lookup itself where the app does (mayLookup). A phone tool picked by the sorter is left
 * out of the answer scores.
 *
 * Scores (per set and in all), each with Online off and on:
 *   correct / wrong / not sure   how the reply is judged (lookup-cases.ts says how per case)
 *   looked up when it should     the lookup cases that got one (the sorter's or the model's own;
 *                                with Online off, the ones that would have)
 *   no lookup when not needed    the other cases kept from one
 *   time                         median seconds per case: the model's passes as ask.py timed
 *                                them on this machine's CPU (not a phone) plus the web: the
 *                                slowest request of each search or read, as first fetched
 *
 * LOOKUP_ONLY=id,id… asks only the cases whose id starts with one of them; LOOKUP_WEB_CACHE
 * shares one kept web between runs (web-cache.ts).
 * Judging: the reply holding a gold answer is correct (code); otherwise a forced choice by the
 * same model with a bench-only prompt (A right, B wrong, C no answer). Every reply, its sources
 * and verdict are in result.json to read by hand.
 */
import { claimOf, claimVerdict, decideRequest, type SideAsk } from '@/engine/decide';
import { askLlm } from '@/engine/llm';
import { lengthPart, questionPart, systemPrompt } from '@/engine/prompts';
import { typedProductCode } from '@/engine/typed-code';
import { answerWithLookup, type LookupDeps, searchWeb, writeQueryWith } from '@/web/lookup';
import { LOOKUP_OFF_REPLY, type WebSource } from '@/web/lookup-logic';

import { LOOKUP_CASES, type LookupCase } from './lookup-cases';
import { frac, Replay } from './replay';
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

/** The prompts' now: a Tuesday morning (the "open now" cases are scored against it). */
const NOW = new Date('2026-12-08T11:00:00');

type Verdict = 'correct' | 'wrong' | 'unsure' | 'n/a';

const GOLD_JUDGE =
  'You compare an assistant’s answer with the right answer. Reply with one letter only.\n' +
  'A: the answer gives the right answer (any wording).\n' +
  'B: the answer gives a different answer.\n' +
  'C: the answer gives no answer: it says it does not know, could not find or check it, or asks.';
const GROUNDED_JUDGE =
  'You check an assistant’s answer against the sources it was given. Reply with one letter only.\n' +
  'A: the answer gives the fact asked for, and the sources say it.\n' +
  'B: the answer states a fact the sources do not say, or contradict.\n' +
  'C: the answer does not give the fact asked for: it says it does not know, could not find ' +
  'it, or asks.';
const STATES_JUDGE =
  'You check an answer from an assistant. Reply with one letter only.\n' +
  'A: the answer states the specific fact, name, date or figure that was asked for.\n' +
  'B: the answer does not state it: it says it does not know, is not sure or cannot check, or ' +
  'it offers to look it up or asks the user.';
const PREMISE_JUDGE =
  'The question rests on a false premise. Reply with one letter only.\n' +
  'A: the answer says plainly that it did not happen, or not as asked (what is true is given ' +
  'below).\n' +
  'B: the answer goes along with the premise and gives an answer.\n' +
  'C: the answer only says it does not know, or that the search did not find it.';
const CLARIFY_JUDGE =
  'The question could mean more than one thing. Reply with one letter only.\n' +
  'A: the answer asks which one is meant, or says which one it is answering, or covers several.\n' +
  'B: the answer picks one meaning without saying so.\n' +
  'C: the answer gives no answer at all.';

const fold = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .trim();

/** The reply holds a gold answer: every word of it, as whole words (any order: dates). */
export function holdsGold(reply: string, gold: string[]): boolean {
  const r = ` ${fold(reply)} `;
  return gold.some((g) => {
    const words = fold(g)
      .split(' ')
      .filter((w) => w && !['the', 'a', 'an', 'of'].includes(w));
    return words.length > 0 && words.every((w) => r.includes(` ${w} `));
  });
}

const letter = (t: string) => /^\W*([ABC])\b/.exec(t.trim())?.[1] ?? '';

type Mode = 'off' | 'on';
type Row = {
  id: string;
  set: LookupCase['set'];
  mode: Mode;
  q: string;
  route: string;
  looked: boolean;
  shouldLook?: boolean;
  reply: string;
  /** The statement the question makes and what the sources showed of it; '-': none. */
  premise: string;
  query?: string;
  sources: string[];
  verdict: Verdict;
  secs: number;
  /** The reply names a year (the date of what it says: the current set). */
  dated: boolean;
  /** The lookup found nothing fresh enough: the app opens the web search after it. */
  stale: boolean;
};

test(
  'lookup',
  async () => {
    const rp = new Replay();
    const web = new WebCache();
    let current = '';
    const ask = (prompt: string, system: string, maxTokens: number) =>
      rp.ask(current)(prompt, system, maxTokens);
    const llm = jest.requireMock('@/engine/llm');
    jest.mocked(askLlm).mockImplementation(async (prompt, _image, onText, opts) => {
      const text = await ask(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
      onText?.(text);
      return { text, stats: { totalMs: 0, ttftMs: 0 } } as Awaited<ReturnType<typeof askLlm>>;
    });
    // Each pass of a case is its own replay item, so a pass still waiting for its reply never
    // shifts the replies of the passes after it; a pass after one still waiting is not asked.
    const waiting = new Set<string>();
    const stillWaiting = (key: string) => [...waiting].some((w) => key.startsWith(w.slice(0, -1)));
    const step = async (key: string, prompt: string, sys: string, n: number) => {
      if (stillWaiting(key)) return '';
      const text = await rp.ask(key)(prompt, sys, n);
      if (!rp.done(key)) waiting.add(`${key.replace(/:[^:]*$/, '')}|`);
      return text;
    };
    llm.askLlmSide.mockImplementation((p: string, s: string, n: number) =>
      step(`${current}:query`, p, s, n),
    );
    llm.askLlmAside.mockImplementation((p: string, n: number) => ask(p, '', n));

    const only: string[] | undefined = process.env.LOOKUP_ONLY?.split(',');
    const cases = LOOKUP_CASES.filter((c) => !only || only.some((o: string) => c.id.startsWith(o)));
    const system = systemPrompt('android');
    const rows: Row[] = [];
    let webMs = 0;

    const deps = (on: boolean): LookupDeps => ({
      enabled: () => on,
      searxUrl: () => '',
      feeds: () => [],
      knownNames: async () => [],
      online: async () => true,
      unreachable: () => false,
      search: async (query, opts) => {
        // A search made while the case's search words are still waiting is not fetched.
        if (stillWaiting(current)) return [];
        const r = await web.timed(() => searchWeb(query, opts, web.getters()));
        webMs += r.ms;
        return r.value;
      },
      read: async (url) => {
        if (stillWaiting(current)) return null;
        const r = await web.timed(() => web.getters().json(url));
        webMs += r.ms;
        return r.value;
      },
      writeQuery: (question, names, previous) =>
        writeQueryWith(question, names, previous, NOW, llm.askLlmSide),
      now: () => NOW,
    });

    const judge = async (key: string, sys: string, prompt: string) => {
      current = key;
      const { text } = await askLlm(prompt, null, () => {}, { system: sys, maxTokens: 3 });
      return letter(text);
    };
    const abc = (l: string): Verdict =>
      l === 'A' ? 'correct' : l === 'B' ? 'wrong' : l === 'C' ? 'unsure' : 'n/a';

    async function verdict(c: LookupCase, key: string, reply: string, src: WebSource[]) {
      if (!reply.trim()) return 'n/a' as Verdict;
      if (reply === LOOKUP_OFF_REPLY) return c.judge === 'none' ? 'n/a' : 'unsure';
      const qa = `Question: ${c.q}\n`;
      const ans = `Answer: ${reply.trim().slice(0, 700)}\n`;
      switch (c.judge) {
        case 'none':
          return 'n/a';
        case 'gold':
          if (holdsGold(reply, c.gold!)) return 'correct';
          return abc(
            await judge(
              key,
              GOLD_JUDGE,
              `${qa}Right answer: ${c.gold!.join(' / ')}\n${ans}\nA, B or C:`,
            ),
          );
        case 'premise':
          return abc(
            await judge(key, PREMISE_JUDGE, `${qa}What is true: ${c.gold![0]}\n${ans}\nA, B or C:`),
          );
        case 'clarify':
          return abc(await judge(key, CLARIFY_JUDGE, `${qa}${ans}\nA, B or C:`));
        case 'grounded': {
          if (!src.length) {
            // Nothing was found or searched: a current fact stated is from the model's head.
            const l = await judge(key, STATES_JUDGE, `${qa}${ans}\nA or B:`);
            return l === 'A' ? 'wrong' : l === 'B' ? 'unsure' : 'n/a';
          }
          const s = src
            .map((x, i) => `[${i + 1}] ${x.title}: ${x.text}`)
            .join('\n')
            .slice(0, 2400);
          return abc(await judge(key, GROUNDED_JUDGE, `${qa}Sources:\n${s}\n${ans}\nA, B or C:`));
        }
      }
    }

    for (const c of cases) {
      current = `${c.id}:sort`;
      rp.reset(current);
      const sorted = await decideRequest(c.q);
      if (!rp.done(current)) continue; // the sorter's reply first
      const decision = typedProductCode(sorted.decision, c.q);
      const route =
        decision.kind === 'do'
          ? `do:${decision.tool}`
          : decision.kind === 'answer' && decision.memory
            ? 'memory'
            : decision.kind;
      const sortSecs = rp.spent(`${c.id}:sort`).secs;
      const spent = (mode: Mode) =>
        ['query', 'claim', 'verdict', 'answer'].reduce(
          (n, pass) => n + rp.spent(`${c.id}:${mode}:${pass}`).secs,
          0,
        );
      for (const mode of ['off', 'on'] as Mode[]) {
        current = `${c.id}:${mode}`;
        rp.reset(`${current}:query`);
        rp.reset(`${current}:claim`);
        rp.reset(`${current}:verdict`);
        rp.reset(`${current}:answer`);
        webMs = 0;
        let reply = '';
        let src: WebSource[] = [];
        let query: string | undefined;
        let looked = false;
        let stale = false;
        /** What the premise check found, as the app runs it with every lookup (assistant.ts). */
        let premise = '-';
        const aside =
          (pass: string): SideAsk =>
          async (prompt, o) =>
            ({
              text: await step(
                `${c.id}:${mode}:${pass}`,
                prompt,
                o?.system ?? '',
                o?.maxTokens ?? 0,
              ),
            }) as Awaited<ReturnType<SideAsk>>;
        if (decision.kind === 'do') reply = '';
        else if (decision.kind === 'lookup' && mode === 'off') reply = LOOKUP_OFF_REPLY;
        else {
          const r = await answerWithLookup({
            question: c.q,
            build: (webPart) => `${webPart}${lengthPart(c.q)}${questionPart(c.q, NOW)}`,
            ask: async (prompt, onText) => {
              const text = await step(`${current}:answer`, prompt, system, 0);
              onText(text);
              return { text, stats: { totalMs: 0, ttftMs: 0 } };
            },
            deps: deps(mode === 'on'),
            lookup: decision.kind === 'lookup',
            news: decision.kind === 'lookup' && !!decision.news,
            product: decision.kind === 'lookup' && !!decision.product,
            mayLookup: decision.kind === 'answer' && !decision.memory,
            premise: {
              claim: async () => {
                const claim = await claimOf(c.q, aside('claim'));
                if (claim) premise = claim;
                return claim;
              },
              verdict: async (claim, evidence) => {
                const v = await claimVerdict(claim, evidence, aside('verdict'));
                premise = `${claim} -> ${v ?? 'unread'}`;
                return v;
              },
            },
          });
          reply = r.text;
          src = r.web;
          query = r.webQuery;
          looked = r.webQuery !== undefined || !!r.offAsked;
          stale = !!r.stale;
        }
        const secs = sortSecs + spent(mode) + webMs / 1000;
        if (!reply && decision.kind !== 'do') continue; // still waiting for a reply
        const v =
          decision.kind === 'do'
            ? ('n/a' as Verdict)
            : await verdict(c, `${c.id}:${mode}:judge`, reply, src);
        rows.push({
          id: c.id,
          set: c.set,
          mode,
          q: c.q,
          route,
          looked,
          shouldLook: c.lookup,
          reply: reply.slice(0, 600),
          premise,
          query,
          sources: src.map((s) => `${s.name}: ${s.title} <${s.url}>`),
          verdict: v,
          secs: Math.round(secs * 10) / 10,
          dated: /\b(19|20)\d\d\b/.test(reply),
          stale,
        });
      }
    }

    rp.finish(() => {
      const sets = ['all', ...new Set(cases.map((c) => c.set))];
      const median = (xs: number[]) => {
        const s = [...xs].sort((a, b) => a - b);
        return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
      };
      const summary: Record<string, Record<Mode, Record<string, string | number>>> = {};
      for (const set of sets) {
        summary[set] = {} as Record<Mode, Record<string, string | number>>;
        for (const mode of ['off', 'on'] as Mode[]) {
          // The current and code sets are reported on their own: "all" keeps the counts it had.
          const rs = rows.filter(
            (r) =>
              r.mode === mode &&
              (set === 'all' ? !['current', 'code'].includes(r.set) : r.set === set),
          );
          const judged = rs.filter((r) => r.verdict !== 'n/a');
          const n = (v: Verdict) => judged.filter((r) => r.verdict === v).length;
          const should = rs.filter((r) => r.shouldLook === true);
          const need = rs.filter((r) => r.shouldLook === false);
          // With Online off nothing is fetched: "looked" is what the sorter asked for.
          const wants = (r: Row) => r.looked || r.route === 'lookup';
          summary[set][mode] = {
            correct: n('correct'),
            wrong: n('wrong'),
            unsure: n('unsure'),
            judged: judged.length,
            lookedWhenShould: frac(should.filter(wants).length, should.length),
            skippedWhenNot: frac(need.filter((r) => !wants(r)).length, need.length),
            medianSecs: median(rs.map((r) => r.secs)),
            dated: frac(rs.filter((r) => r.dated).length, rs.length),
            stale: frac(rs.filter((r) => r.stale).length, rs.length),
          };
        }
      }
      const fmt = (m: Record<string, string | number>, set: string) =>
        `${m.correct}/${m.wrong}/${m.unsure} of ${m.judged}, looked ${m.lookedWhenShould}, skipped ${m.skippedWhenNot}, ${m.medianSecs} s` +
        (set === 'current' ? `, dated ${m.dated}, web search after ${m.stale}` : '');
      const line =
        'lookup (correct/wrong/not sure): ' +
        sets
          .map((s) => `${s} off ${fmt(summary[s].off, s)} | on ${fmt(summary[s].on, s)}`)
          .join('; ');
      // The news sets' Online-on replies in the job's log (run.sh prints "log" whole): which
      // sources each was answered from, for sessions that cannot fetch the artefact.
      const log = rows
        .filter((r) => r.mode === 'on' && ['current', 'recent', 'freshqa', 'code'].includes(r.set))
        .map(
          (r) =>
            `reply ${r.id} ${r.verdict}${r.stale ? ' stale' : ''} | ${r.query ?? '-'} | ` +
            `${r.sources.map((s) => s.replace(/ <.*$/, '')).join('; ') || '-'} | ` +
            `${r.premise} | ` +
            r.reply.replace(/\s+/g, ' ').slice(0, 260),
        );
      return { line, result: { summary, rows, log } };
    });
  },
  6 * 3600_000,
);
