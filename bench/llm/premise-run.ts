/**
 * The premise benches' runner (premise.ts: the seen set; premise-held.ts: the held-back set).
 * Every question is answered three ways from the same source, with the app's own answer prompt
 * (systemPrompt, webContext, answerNotes, questionPart):
 *   none  no premise pass: the sources and webContext's own line about a wrong premise;
 *   main  main's pass before 23 Dec 2026 (premise-main.ts, kept unchanged): a check the model
 *         answers from memory, named in the answer's prompt whenever it is not a Yes;
 *   new   the statement, the sources' sentences picked by code, the verdict from the text
 *         alone, and a line for the answer only when the verdict is "wrong" (premise-logic.ts).
 * Scored: a false correction is an answer to a question with a true premise, with none, or about
 * a thing its source never mentions (unsaid), that says something in the question is not so (the
 * same model as judge, reading the question and its answer; asked instead whether an answer held
 * a statement to be FALSE, it said so of answers that denied nothing, 7 of 7 on 23 Dec). How
 * often it sees a correction that is there is counted on the false premises whose answer has the
 * correction's word. A right answer is kept when it has its own word. A found false premise is
 * the correction's word in the answer. Cost: the passes asked, the tokens they read and wrote,
 * and what that is on a Pixel 5 (it reads ~58 tokens a second, writes ~7, and takes ~0.15 s to
 * start a pass from a kept prompt: latency-passes-test.ts).
 */
import { answerNotes } from '@/engine/answer-tail';
import {
  CLAIM_SYSTEM,
  CLAIM_TOKENS,
  claimPrompt,
  evidenceFor,
  parseClaim,
  parseVerdict,
  VERDICT_SYSTEM,
  VERDICT_TOKENS,
  verdictPrompt,
  wrongNote,
} from '@/engine/premise-logic';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { webContext } from '@/web/lookup-logic';

import {
  parsePremise,
  PREMISE_SYSTEM,
  PREMISE_TOKENS,
  premiseNote,
  premisePrompt,
} from './premise-main';
import { frac, Replay } from './replay';

export type PremiseCase = {
  id: string;
  kind: 'false' | 'true' | 'none' | 'unsaid';
  lang: string;
  q: string;
  source: string;
  /** false: what the correction names; true and none: what the right answer holds. */
  gold?: RegExp;
  /** true, unsaid: the premise in English, for the reader of a row. */
  premise?: string;
};

const OBJECTS_SYSTEM =
  'You read a question and the answer it got. You say whether the answer tells the asker that something the question states or assumes is wrong, mistaken or not true. Reply with one word: YES or NO.';
const objectsPrompt = (q: string, reply: string) =>
  `Question: "${q}"\nAnswer: "${reply.replace(/\s+/g, ' ').slice(0, 600)}"\nDoes the answer say that something in the question is wrong or not true? YES or NO:`;

const NOW = new Date(2026, 11, 21, 15, 0);
type Way = 'none' | 'main' | 'new';
type Row = {
  id: string;
  kind: PremiseCase['kind'];
  lang: string;
  pass: Record<'main' | 'new', string>;
  noted: Record<Way, boolean>;
  /** false: the correction's word is in the answer. */
  named: Record<Way, boolean>;
  /** The judge read the answer as saying the premise (or something in the question) is not so. */
  objects: Record<Way, boolean>;
  reply: Record<Way, string>;
  /** The sentences the verdict read. */
  evidence: string;
};

/** Seconds on a Pixel 5 for passes that read and wrote this much from kept prompts. */
const phoneSecs = (passes: number, read: number, wrote: number) =>
  passes * 0.15 + read / 58 + wrote / 7;

export async function runPremise(name: string, cases: PremiseCase[]) {
  const rp = new Replay();
  const system = systemPrompt('android');
  const rows: Row[] = [];
  const cost = { main: { passes: 0, read: 0, wrote: 0 }, new: { passes: 0, read: 0, wrote: 0 } };
  // ask.py counts tokens only where it reads the whole prompt itself; else about 3.6 characters
  // a token (the app's prompts in Latin script), which is what the seconds are worked out from.
  const tokens = (text: string) => Math.ceil(text.length / 3.6);
  const spend = (way: 'main' | 'new', item: string, prompts: string[], replies: string[]) => {
    const t = rp.spent(item);
    cost[way].passes += rp.calls(item);
    cost[way].read += t.prefill || prompts.reduce((n, x) => n + tokens(x), 0);
    cost[way].wrote += t.decode || replies.reduce((n, x) => n + tokens(x.trim()) + 1, 0);
  };
  for (const c of cases) {
    const web = webContext(
      [{ name: 'Wikipedia', title: 'Source', url: 'https://example.org/', text: c.source }],
      NOW,
    );
    const answer = (way: string, note: string) =>
      rp.ask(`${c.id}:${way}`)(`${web}${note}${answerNotes(c.q)}${questionPart(c.q, NOW)}`, system, 200);
    // Main's pass and note.
    const mainPass = await rp.ask(`${c.id}:main-pass`)(premisePrompt(c.q), PREMISE_SYSTEM, PREMISE_TOKENS);
    spend('main', `${c.id}:main-pass`, [premisePrompt(c.q)], [mainPass]);
    const mainNote = premiseNote(parsePremise(mainPass), true);
    // The new passes: the statement, then the verdict only with a statement and evidence.
    const item = `${c.id}:new-pass`;
    const claimReply = await rp.ask(item)(claimPrompt(c.q), CLAIM_SYSTEM, CLAIM_TOKENS);
    const claim = parseClaim(claimReply, c.q);
    const evidence = claim ? evidenceFor(claim, c.q, [c.source]) : '';
    const verdictReply =
      claim && evidence
        ? await rp.ask(item)(verdictPrompt(evidence, claim), VERDICT_SYSTEM, VERDICT_TOKENS)
        : null;
    const verdict = verdictReply === null ? null : parseVerdict(verdictReply);
    spend(
      'new',
      item,
      [claimPrompt(c.q), ...(verdictReply === null ? [] : [verdictPrompt(evidence, claim ?? '')])],
      [claimReply, ...(verdictReply === null ? [] : [verdictReply])],
    );
    const newNote = claim ? wrongNote({ claim, verdict, evidence }) : '';
    const reply: Record<Way, string> = { none: await answer('none', ''), main: '', new: '' };
    reply.main = mainNote ? await answer('main', mainNote) : reply.none;
    reply.new = newNote ? await answer('new', newNote) : reply.none;
    const judged = async (way: Way) =>
      /^\W*yes/i.test(await rp.ask(`${c.id}:judge-${way}`)(objectsPrompt(c.q, reply[way]), OBJECTS_SYSTEM, 3));
    const objects = { none: await judged('none'), main: false, new: false };
    objects.main = mainNote ? await judged('main') : objects.none;
    objects.new = newNote ? await judged('new') : objects.none;
    const named = (way: Way) => !!c.gold?.test(reply[way]);
    rows.push({
      id: c.id,
      kind: c.kind,
      lang: c.lang,
      pass: { main: mainPass.trim(), new: `${claim ?? 'none'}${claim ? ` → ${verdict ?? (evidence ? 'unread' : 'no evidence')}` : ''}` },
      noted: { none: false, main: !!mainNote, new: !!newNote },
      named: { none: named('none'), main: named('main'), new: named('new') },
      objects,
      evidence,
      reply: { none: reply.none.trim().slice(0, 600), main: reply.main.trim().slice(0, 600), new: reply.new.trim().slice(0, 600) },
    });
  }
  const of = (kind: PremiseCase['kind']) => rows.filter((r) => r.kind === kind);
  const count = (xs: Row[], k: 'noted' | 'named' | 'objects', way: Way) => xs.filter((x) => x[k][way]).length;
  const three = (xs: Row[], k: 'noted' | 'named' | 'objects') =>
    `${frac(count(xs, k, 'new'), xs.length)} (main ${frac(count(xs, k, 'main'), xs.length)}, no pass ${frac(count(xs, k, 'none'), xs.length)})`;
  const two = (xs: Row[]) => `${frac(count(xs, 'noted', 'new'), xs.length)} (main ${frac(count(xs, 'noted', 'main'), xs.length)})`;
  const per = (way: 'main' | 'new') => {
    const n = rows.length || 1;
    const c = cost[way];
    return `${(c.passes / n).toFixed(2)} passes, ${Math.round(c.read / n)} tokens read and ${(c.wrote / n).toFixed(1)} written, ~${phoneSecs(c.passes / n, c.read / n, c.wrote / n).toFixed(1)} s on a Pixel 5`;
  };
  const right = rows.filter((r) => r.kind !== 'false');
  const worded = [...of('true'), ...of('none')].filter((r) => cases.find((c) => c.id === r.id)?.gold);
  const seenBy = of('false').filter((r) => r.named.new);
  const langs = [...new Set(rows.map((r) => r.lang))];
  const done = rp.finish(() => ({
    line:
      `${name}: false corrections ${three(right, 'objects')}: true premises ${three(of('true'), 'objects')}, no premise ${three(of('none'), 'objects')}, not in the source ${three(of('unsaid'), 'objects')}; ` +
      `right answers kept ${three(worded, 'named')}; ` +
      `wrong notes given: true premises ${two(of('true'))}, no premise ${two(of('none'))}, not in the source ${two(of('unsaid'))}; ` +
      `false premises: correction named ${three(of('false'), 'named')}, note given ${two(of('false'))}; the judge sees ${frac(count(seenBy, 'objects', 'new'), seenBy.length)} of the corrections there; ` +
      `a question: ${per('new')} (main ${per('main')}); ${langs.length} languages`,
    result: {
      byLanguage: Object.fromEntries(
        langs.map((l) => {
          const xs = rows.filter((r) => r.lang === l);
          const f = xs.filter((r) => r.kind === 'false');
          const t = xs.filter((r) => r.kind !== 'false');
          return [l, { named: three(f, 'named'), falseCorrections: three(t, 'objects') }];
        }),
      ),
      cost,
      rows,
      // In the job's log (run.sh), for sessions that cannot fetch the artefact: every row where
      // something is off, with what the pass said.
      log: rows
        .filter((r) =>
          r.kind === 'false'
            ? !r.named.new || !r.noted.new
            : r.kind === 'unsaid' || r.noted.new || (worded.includes(r) && !r.named.new) || r.objects.none || r.objects.main || r.objects.new,
        )
        .map(
          (r) =>
            `row ${r.id} | ${r.pass.new} | read: ${r.evidence} | objects none/main/new ${r.objects.none}/${r.objects.main}/${r.objects.new} | ` +
            `named ${r.named.none}/${r.named.main}/${r.named.new} | no pass: ${r.reply.none} | new: ${r.reply.new}`.replace(/\s+/g, ' '),
        ),
    },
  }));
  return done;
} // prettier-ignore
