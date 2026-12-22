/**
 * How much memory goes into a prompt. Every prompt token is read (prefilled) before the first word
 * comes out, and on a CPU-only phone that is the bulk of the wait, so only the few notes most
 * likely to answer the question go in, each cut to its gist. Pure; tested.
 */
import type { Moment } from '@/memory/store';
import { SOURCE_LABEL } from '@/memory/sources-logic';

/** Ranked memories asked for: a photo answers most of a photo question itself. */
export const MEMORY_LIMIT = { photo: 2, text: 4 } as const;
/** Notes at most for a web question answered on the phone with Online off (assistant.ts). */
export const OFFLINE_NOTES = 2;
/** Saved facts included at most (see [pickFacts]). */
export const FACT_LIMIT = 5;
/** Characters kept per memory / fact. ~180 chars is ~40 tokens. */
export const MOMENT_CHARS = 180;
export const FACT_CHARS = 120;

/** Collapses whitespace and cuts to [max] characters at a word boundary, adding "…" if cut. */
export function clip(text: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  // A space right after the cut means the last word is whole.
  const space = t.slice(0, max).lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, '')}…`;
}

/**
 * Like [clip], but keeps the part of a long note that best matches [question] (most shared words),
 * so a long file passage or transcript shows its relevant sentences, not just its opening.
 */
export function clipAround(text: string, question: string, max: number): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max || !question) return clip(t, max);
  const q = words(question);
  const sentences = t.match(/[^.!?]+[.!?]*\s*/g) ?? [t];
  let best = { start: 0, score: -1 };
  for (let i = 0; i < sentences.length; i++) {
    let window = '';
    for (let j = i; j < sentences.length && window.length < max; j++) window += sentences[j];
    const score = [...words(window.slice(0, max))].filter((w) => q.has(w)).length;
    if (score > best.score) best = { start: i, score };
  }
  const from = sentences.slice(best.start).join('');
  return `${best.start > 0 ? '…' : ''}${clip(from, max)}`;
}

const COMMON = new Set(
  'the and are was were what when where which who why how you your for with that this did does have has from'.split(
    ' ',
  ),
);
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2 && !COMMON.has(w)),
  );

/**
 * The [n] saved facts sharing the most words with [question]; ties keep the given order (newest
 * first), so with no overlap the newest facts win.
 */
export function pickFacts(facts: string[], question: string, n = FACT_LIMIT): string[] {
  const q = words(question);
  const score = (f: string) => [...words(f)].filter((w) => q.has(w)).length;
  const ranked = facts
    .map((f, i) => ({ f, i, s: score(f) }))
    .sort((a, b) => b.s - a.s || a.i - b.i);
  // The newest fact that shares words with the question always makes the cut: an older saved
  // memory about the same thing must not push out the latest answer that corrects it.
  const latest = ranked.filter((x) => x.s > 0).sort((a, b) => a.i - b.i)[0];
  const top = ranked.slice(0, n);
  const picked = latest && !top.includes(latest) ? [...top.slice(0, n - 1), latest] : top;
  return (
    picked
      // Listed newest first again, so a fact told later (the car moved) is read before the old one.
      .sort((a, b) => a.i - b.i)
      .map((x) => x.f)
  );
}

/**
 * The saved facts that share a word with [question] (at most [n], ranked as [pickFacts] ranks
 * them), for an answer that does not search memory. A fact the owner told Sidekick to remember
 * ("the locksmith is Priya, 01632 960555") is theirs to be answered from whatever way the
 * question was sorted: a plain answer, or a web question answered on the phone with Online off,
 * had no saved facts, so "what is the locksmith's number?" was answered as if none were kept
 * (Pixel 5, 15 Dec, #518). None shares a word: none goes in, so an unrelated answer keeps its
 * short prompt.
 */
export function factsSharingWords(facts: string[], question: string, n = FACT_LIMIT): string[] {
  const q = words(question);
  return pickFacts(
    facts.filter((f) => [...words(f)].some((w) => q.has(w))),
    question,
    n,
  );
}

function when(at: number): string {
  const d = new Date(at);
  return d.toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function who(m: Moment): string {
  if (m.kind === 'photo')
    return m.withPeople?.length ? `photo, with ${m.withPeople.join(', ')}` : 'photo';
  if (m.kind === 'answer') return 'asked Sidekick';
  const source = (SOURCE_LABEL as Record<string, string | undefined>)[m.kind];
  if (source) return source;
  if (m.isOwner) return 'you';
  return m.speakerName ?? 'someone';
}

/** A note's kind or speaker and its time, as the source line under an answer says it. */
export function noteLabel(m: Moment): string {
  const w = who(m);
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}, ${when(m.at)}`;
}

/**
 * Said above the notes. They were searched for because the model said memory answers the
 * question, but the nearest notes can still be about something else, and under a bare "Notes
 * from the user's memory:" the model answered from them alone (bench/llm/context.ts).
 */
export const NOTES_HEADER =
  "Notes found in the user's memory for this question (use what answers it; the rest may be " +
  'about something else; saved facts are newest first, and where two disagree the newer is right):';

/**
 * Memory notes as compact lines for the prompt: at most [FACT_LIMIT] facts and [maxMoments]
 * moments (already ranked best first), each clipped.
 */
export function memoryContext(
  moments: Moment[],
  facts: string[],
  maxMoments: number = MEMORY_LIMIT.text,
  question = '',
): string {
  const lines = [
    ...facts.slice(0, FACT_LIMIT).map((f) => `- Saved fact: ${clip(f, FACT_CHARS)}`),
    ...moments
      .slice(0, maxMoments)
      .map(
        (m) =>
          `- [${when(m.at)}${m.place ? `, in ${m.place}` : ''}] (${who(m)}) ${clipAround(m.text, question, MOMENT_CHARS)}`,
      ),
  ];
  return lines.length ? `${NOTES_HEADER}\n${lines.join('\n')}\n\n` : '';
}

/** The words of a text in any script, lower-cased, of more than two letters. */
const anyWords = (s: string) =>
  new Set(
    s
      .toLocaleLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((w) => [...w].length > 2),
  );

/** A phone number (six digits or more, spaces, dashes and brackets between them) or an email. */
const CONTACT_DETAIL = /(?:\+?\d[\d ()-]{4,}\d)|\S@\S/u;

/**
 * The saved facts that give a phone number or an email for [subject] (a name or a role, as the
 * contact tool's argument says it): they share a word with it and hold a number of six digits or
 * more, or an email. A number the person told Sidekick to remember ("the locksmith is …, 01632
 * …") is theirs to be answered from before the contacts are read or asked for: the contact tool
 * showed its Allow card first and the fact was never looked at (phone, 20 Dec, #518). Any script;
 * the words of the subject, never a word list.
 */
export function factsWithDetailFor(facts: string[], subject: string): string[] {
  // The subject's own words, not the short ones beside them ("the" in "the dentist"): those as
  // long as its longest word, up to four letters (a three-letter name alone still counts).
  const all = [...anyWords(subject)];
  const longest = Math.max(0, ...all.map((w) => [...w].length));
  const want = new Set(all.filter((w) => [...w].length >= Math.min(4, longest)));
  if (!want.size) return [];
  return facts.filter((f) => {
    const m = CONTACT_DETAIL.exec(f);
    if (!m) return false;
    if (!m[0].includes('@') && m[0].replace(/\D/g, '').length < 6) return false;
    return [...anyWords(f)].some((w) => want.has(w));
  });
}
