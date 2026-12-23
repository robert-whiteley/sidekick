/**
 * Which lines of the pages read go into a looked-up answer's prompt (lookup.ts readPages). Pure.
 *
 * Research picks paragraphs of about 420 characters by how many of the request's words they hold,
 * each word counted alike (research-logic.ts pickPassages). For a quick answer that is long to
 * read, and a paragraph that says the topic's name often beats the one line about what was asked:
 * asked for the most of something, the page's lines about an average of it were chosen. Here the
 * choice is made sentence by sentence, and a word weighs more the fewer of the pages' sentences
 * hold it: the topic is in all of them, the measure asked for in a few.
 */
import type { WebSource } from './lookup-logic';
import { clipText } from './lookup-logic';
import { MIN_RELEVANCE, type Picked, type ReadPage, relevance, termsOf } from './research-logic';

/** Longest sentence kept whole. */
const SENTENCE_CHARS = 320;
/** Shorter pieces stay with their neighbour, as does what follows an initial ("J. Smith"). */
const PIECE_CHARS = 30;
/** Most sentences from one page. */
const PER_PAGE = 5;
/** What a page's first sentence gets on top: it says what the page is about. */
const LEAD = 0.2;
/** What a word found only in the heading or the page's title counts, against one in the sentence. */
const AROUND = 0.4;

/** After each page's best, only sentences with at least this share of the best one's score. */
const SHARE = 0.5;

/** The sentence after a chosen one goes with it, up to this length: "measured this way, …". */
const NEXT_CHARS = 220;

type Sentence = { text: string; heading: string; at: number; line: number };

/** The sentences of [text] (one paragraph a line, "## " before a heading), in order. */
export function sentencesOf(text: string): Sentence[] {
  const out: Sentence[] = [];
  let heading = '';
  for (const [n, line] of text.split('\n').entries()) {
    const l = line.trim();
    if (!l) continue;
    if (l.startsWith('## ')) {
      heading = l.slice(3);
      continue;
    }
    // An end is a point and a space ("1.5 km" is none), or a full-width point.
    const parts = l.match(/[^]+?(?:[.!?…؟।]["'”’»)\]]*(?=\s)|[。！？]|$)/gu) ?? [l];
    let cur = '';
    const push = () => {
      const t = cur.trim();
      if (t) out.push({ text: clipText(t, SENTENCE_CHARS), heading, at: out.length, line: n });
      cur = '';
    };
    for (const p of parts) {
      const initial = /(^|[^\p{L}])\p{L}\.$/u;
      const whole = cur.trim().length >= PIECE_CHARS && !initial.test(cur.trim());
      if (whole && (p.trim().length >= PIECE_CHARS || initial.test(p.trim()))) push();
      cur += p;
    }
    push();
  }
  return out;
}

/**
 * From each page the sentences closest to [question] and the search words, within [budget]:
 * every page's best first, then the best of the rest, put back in the page's own order.
 */
export function pickSentences(pages: ReadPage[], question: string, budget: number): Picked[] {
  const asked = termsOf(question);
  const read = pages.map((p, order) => ({
    source: p.source,
    order,
    terms: [...new Set([...asked, ...termsOf(p.query)])],
    lines: p.text ? sentencesOf(p.text) : [],
  }));
  const all = read.flatMap((p) => p.lines.map((l) => l.text.toLowerCase()));
  const weight = new Map<string, number>();
  // A word no sentence holds (the question's language is not the pages') tells them apart in nothing.
  for (const t of new Set(read.flatMap((p) => p.terms))) {
    const holding = all.filter((x) => x.includes(t)).length;
    weight.set(t, holding ? Math.log(1 + all.length / (1 + holding)) : 0);
  }
  const scored = read.map((p) => {
    const total = p.terms.reduce((n, t) => n + weight.get(t)!, 0) || 1;
    const title = p.source.title.toLowerCase();
    const best = p.lines
      .map((l, i) => {
        const text = l.text.toLowerCase();
        const around = `${title} ${l.heading.toLowerCase()}`;
        let s = 0;
        let own = false;
        for (const t of p.terms) {
          if (text.includes(t)) {
            s += weight.get(t)!;
            own = true;
          } else if (around.includes(t)) s += AROUND * weight.get(t)!;
        }
        return { ...l, s: own || i === 0 ? s / total + (i === 0 ? LEAD : 0) : 0 };
      })
      .filter((l) => l.s > 0)
      .sort((a, b) => b.s - a.s || a.at - b.at)
      .slice(0, PER_PAGE);
    if (!best.length && p.source.text)
      best.push({ text: p.source.text, heading: '', at: 0, line: 0, s: 0.01 });
    const head = best.map((l) => l.text).join(' ');
    return { ...p, best, rel: relevance(`${p.source.title} ${head}`, p.terms) };
  });
  // Pages about something else go, as in research (pickPassages); at least two stay.
  const usable = scored.filter((p) => p.best.length);
  const enough = usable.filter((p) => p.rel >= MIN_RELEVANCE);
  const ranked = (
    enough.length >= 2 ? enough : [...usable].sort((a, b) => b.rel - a.rel).slice(0, 2)
  ).sort((a, b) => b.rel - a.rel || a.order - b.order);
  const kept = ranked.map(() => [] as Sentence[]);
  let used = 0;
  const add = (i: number, l: Sentence) => {
    if (kept[i].some((k) => k.at === l.at) || used + l.text.length > budget) return;
    kept[i].push(l);
    used += l.text.length + 1;
    const next = ranked[i].lines[l.at + 1];
    if (
      next?.line === l.line &&
      next.text.length <= NEXT_CHARS &&
      !kept[i].some((k) => k.at === next.at)
    ) {
      if (used + next.text.length > budget) return;
      kept[i].push(next);
      used += next.text.length + 1;
    }
  };
  ranked.forEach((p, i) => add(i, p.best[0]));
  const least = SHARE * Math.max(0, ...ranked.map((p) => p.best[0].s));
  ranked
    .flatMap((p, i) => p.best.slice(1).map((l) => ({ l, i })))
    .filter(({ l }) => l.s >= least)
    .sort((a, b) => b.l.s - a.l.s)
    .forEach(({ l, i }) => add(i, l));
  return ranked
    .map((p, i) => ({ source: p.source as WebSource, passages: inOrder(kept[i]) }))
    .filter((p) => p.passages.length);
}

/** Sentences in the page's order, the heading said once before those under it. */
function inOrder(lines: Sentence[]): string[] {
  let heading = '';
  return [...lines]
    .sort((a, b) => a.at - b.at)
    .map((l) => {
      const said = l.heading && l.heading !== heading ? `(${l.heading}) ${l.text}` : l.text;
      heading = l.heading;
      return said;
    });
}
