/**
 * Inferred facts: the model reads a few of the owner's own lines and proposes durable personal
 * facts. They are saved as "suggested" and only used in answers once the owner approves them.
 */
import { parseWhen } from './followup-logic';

export const MAX_FACT_LINES = 10;

/** The kinds of fact never suggested unless the user allows them (Settings > Memory). */
export const SENSITIVE_TOPICS = 'health, religion or beliefs, sexuality, politics or money';

/** One thing the owner said: [toAssistant] when it was said to Sidekick after the wake word. */
export type SaidLine = { text: string; toAssistant?: boolean; at?: number };

const asLine = (l: string | SaidLine): SaidLine => (typeof l === 'string' ? { text: l } : l);
const listed = (lines: (string | SaidLine)[]) =>
  lines
    .map(asLine)
    .map((l) => `- ${l.toAssistant ? '(to my assistant) ' : ''}${l.text}`)
    .join('\n');

/**
 * [sensitiveOk]: Settings > Memory "Suggest private topics" (off by default). Lines said to the
 * assistant are marked: on the phone, commands to it ("resume the camera") came back as "My
 * preference is to resume the camera".
 */
export function factPrompt(lines: (string | SaidLine)[], sensitiveOk = false): string {
  return (
    'Below are things I said out loud. List only lasting personal facts about me or people close ' +
    'to me that I would want remembered later (codes, numbers, birthdays, names, preferences, ' +
    'plans with a date). A request, a command or a question is not a fact, whoever it was said ' +
    'to: what I ask my phone or a person to do is not a preference or a plan. Lines marked (to ' +
    'my assistant) were said to the assistant on my phone. Leave a fact out when its value was ' +
    'not said; never write that something is unknown. Write each as a short sentence starting ' +
    'with "My" or a name, one per line, no numbering. Do not guess or add anything I did not ' +
    'say. ' +
    (sensitiveOk ? '' : `Leave out anything about ${SENSITIVE_TOPICS}. `) +
    'If there are none, write exactly NONE.\n\n' +
    listed(lines)
  );
}

/**
 * A second look at what the model suggested, as its own question (the same shape as the
 * private-topic check, which caught what the instruction in the fact prompt did not): which of
 * the suggestions are not facts at all. Read with parseSensitive / unmarked.
 */
export function notFactCheckPrompt(facts: string[], lines: (string | SaidLine)[]): string {
  return (
    'The numbered lines were suggested as lasting personal facts about me, from the things I ' +
    'said below them. Which of the numbered lines are not a lasting fact about me: I was asking ' +
    'or telling an assistant, a phone or a person to do something, I was asking a question, it ' +
    'was only about that moment, or it gives no actual value? Reply with their numbers ' +
    'separated by commas, or NONE.\n\n' +
    facts.map((f, i) => `${i + 1}. ${f}`).join('\n') +
    `\n\nWhat I said:\n${listed(lines)}`
  );
}

/**
 * Things other people said about themselves, picked as possible facts for their page: the model
 * says which touch a private topic, so those are never suggested (unless the user allows them).
 */
export function sensitiveCheckPrompt(quotes: string[]): string {
  return (
    `Which of these lines are about someone's ${SENSITIVE_TOPICS}? Reply with their numbers ` +
    'separated by commas, or NONE.\n\n' +
    quotes.map((q, i) => `${i + 1}. ${q}`).join('\n')
  );
}

/**
 * The model's reply → the 0-based indexes it marked private. Null when the reply is neither
 * numbers nor NONE: then every line is treated as private (better to lose a suggestion).
 */
export function parseSensitive(reply: string, count: number): Set<number> | null {
  const t = reply.trim();
  if (/^\W*none\b/i.test(t)) return new Set();
  const nums = (t.match(/\d+/g) ?? []).map(Number).filter((n) => n >= 1 && n <= count);
  return nums.length ? new Set(nums.map((n) => n - 1)) : null;
}

/** The items the private-topic check did not mark; an unclear check ([marked] null) keeps none. */
export function unmarked<T>(items: T[], marked: Set<number> | null): T[] {
  return marked ? items.filter((_, i) => !marked.has(i)) : [];
}

const STOP = new Set(
  'my our is are was were the a an to of in on at for with and or be has have had will would its it this that me i we'.split(
    ' ',
  ),
);

/** Most of the fact's own words (not "my", "is", …) must have been said. */
function grounded(fact: string, said: Set<string>): boolean {
  const words = (fact.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [])
    .map((w) => w.replace(/'s$/, ''))
    .filter((w) => !STOP.has(w));
  if (!words.length) return false;
  return words.filter((w) => said.has(w)).length / words.length >= 0.5;
}

/** A model template rather than a fact: "My birthday is [Date].", "My code is ...". */
export function isTemplate(line: string): boolean {
  return /[[\]{}<>]|\.{3}|…/.test(line);
}

/** The ways a model writes "no value": parsing its reply, like NONE for "no facts". */
const NO_VALUE =
  /^(?:(?:currently|still|yet|as yet|so far) )?(?:unknown|unclear|unspecified|undetermined|undecided|missing|blank|empty|null|undefined|none|nothing|n\/a|tbd|tbc|not (?:yet )?(?:known|given|said|specified|mentioned|provided|stated|available|clear|sure|determined|decided|set)|to be (?:decided|confirmed|determined)|\?+)$/i;

/** The fact's two sides around its first "is" / "are": what it is about, and the value given. */
function sides(fact: string): { subject: string; value: string } | null {
  const m = /^(.*?)\s+(?:is|are|was|were|will be)\s+(.*)$/i.exec(fact.trim().replace(/[.!]+$/, ''));
  return m ? { subject: m[1], value: m[2] } : null;
}

/** A fact with nothing in it: "My code is unknown.", "My birthday is not specified." */
export function hasNoValue(fact: string): boolean {
  const s = sides(fact);
  return !!s && NO_VALUE.test(s.value.trim());
}

/** A stored suggestion that today's parser would not suggest (it has no source lines to check). */
export function isStaleSuggestion(text: string): boolean {
  return parseFacts(text).length === 0;
}

/** Replies about the task rather than facts ("Please provide the conversation…"). */
const META =
  /^(please|sorry|i|i'm|i am|you|your|could|can|there|it|this|based|as an|unfortunately|no )\b/i;

/**
 * Parses the model's reply into fact sentences (deduplicated, bounded). With the owner's `lines`,
 * a fact must start with "My"/"Our" or a word the owner actually said (a name), so the model's
 * remarks about the task are never suggested as facts.
 */
export function parseFacts(reply: string, lines?: string[]): string[] {
  const said = lines
    ? new Set(
        lines
          .join(' ')
          .toLowerCase()
          .match(/[\p{L}\p{N}']+/gu) ?? [],
      )
    : null;
  const out: string[] = [];
  for (const raw of reply.split('\n')) {
    const line = raw
      .replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '')
      .replace(/[*_`]+/g, '')
      .trim();
    if (!line || /^none\b/i.test(line)) continue;
    if (/^(here|sure|okay|these|the following|facts?:)/i.test(line)) continue;
    if (line.length < 8 || line.length > 160) continue;
    if (/\?$/.test(line)) continue;
    if (META.test(line)) continue;
    const first = (line.match(/^[\p{L}\p{N}']+/u)?.[0] ?? '').toLowerCase().replace(/'s$/, '');
    if (isTemplate(line) || hasNoValue(line)) continue;
    if (said && !/^(my|our)$/.test(first) && !said.has(first)) continue;
    if (said && !grounded(line, said)) continue;
    const s = /[.!]$/.test(line) ? line : `${line}.`;
    if (!out.some((x) => x.toLowerCase() === s.toLowerCase())) out.push(s);
    if (out.length >= 5) break;
  }
  return out;
}

// --- Against what is already known (code: comparing words, not judging meaning) ---

const content = (s: string): string[] => [
  ...new Set(
    (s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [])
      .map((w) => w.replace(/'s$/, ''))
      .filter((w) => !STOP.has(w)),
  ),
];
const within = (a: string[], b: string[]) => a.every((w) => b.includes(w));

/** [fact] says nothing [known] doesn't already say (the same words, or fewer of them). */
export function addsNothing(fact: string, known: string): boolean {
  const f = content(fact);
  return f.length > 0 && within(f, content(known));
}

/**
 * [fact] gives a different value for exactly what [saved] is about ("My door code is 9921" when
 * "My door code is 4512" is saved). A value with a date in it is a new plan, not a contradiction.
 */
export function contradicts(fact: string, saved: string, ref = new Date()): boolean {
  const a = sides(fact);
  const b = sides(saved);
  if (!a || !b) return false;
  const [sa, sb] = [content(a.subject), content(b.subject)];
  if (!sa.length || !within(sa, sb) || !within(sb, sa)) return false;
  const [va, vb] = [content(a.value), content(b.value)];
  if (!va.length || !vb.length || within(va, vb) || within(vb, va)) return false;
  return !parseWhen(a.value, ref);
}

/**
 * The suggestions worth showing: with a value, not already known (saved or suggested), and not
 * against a fact the owner saved (speech-to-text mishears numbers; the owner's own saved fact
 * wins, and a real change is said to Sidekick or edited in Memory).
 */
export function newFacts(
  facts: string[],
  existing: { text: string; status: string }[],
  ref = new Date(),
): string[] {
  const out: string[] = [];
  for (const f of facts) {
    if (isTemplate(f) || hasNoValue(f)) continue;
    if ([...existing.map((e) => e.text), ...out].some((k) => addsNothing(f, k))) continue;
    if (existing.some((e) => e.status === 'saved' && contradicts(f, e.text, ref))) continue;
    out.push(f);
  }
  return out;
}

/**
 * A fact told anew ("remember the bins go out on Tuesday" when "The bins go out on Monday" is
 * saved): which saved facts it replaces. The model says which of the saved facts that share
 * words with it are about the same thing with another value (replacePrompt, read with
 * parseSensitive: numbers or NONE); code then keeps a pick only when most of its words are in
 * the new fact too (the same guard as forgetting), so a pick about something else is never
 * removed. A saved fact the new one contradicts word for word (contradicts) is replaced with no
 * model at all. Both kept, an answer was given the old value and the new one.
 */
export function replaceCandidates(fact: string, saved: string[]): string[] {
  const f = content(fact);
  return saved.filter((k) => !addsNothing(fact, k) && content(k).some((w) => f.includes(w)));
}

export function replacePrompt(fact: string, saved: string[]): string {
  return (
    `I just told my assistant a fact: "${fact}"\nWhich of the numbered facts it saved earlier ` +
    'does the new one replace, because both are about the same thing and the new one gives ' +
    'another value for it? A fact about something else stays. Reply with their numbers ' +
    'separated by commas, or NONE.\n\n' +
    saved.map((k, i) => `${i + 1}. ${k}`).join('\n')
  );
}

/** Most of the words of the shorter fact are in the other: the two are about the same thing. */
export function sameThing(a: string, b: string): boolean {
  const [x, y] = [content(a), content(b)];
  const [few, many] = x.length <= y.length ? [x, y] : [y, x];
  if (!few.length) return false;
  return few.filter((w) => many.includes(w)).length / few.length >= 0.5;
}

/**
 * The saved facts [fact] replaces: contradicted in code, or picked by the model ([picked]:
 * 0-based indexes into [candidates], null when its reply could not be read) and sharing most of
 * their words with it.
 */
export function replacedBy(
  fact: string,
  candidates: string[],
  picked: Set<number> | null,
  ref = new Date(),
): string[] {
  return candidates.filter(
    (k, i) => contradicts(fact, k, ref) || (!!picked?.has(i) && sameThing(fact, k)),
  );
}

/** When the line a fact came from was said (the line sharing most of its words), if known. */
export function saidAt(fact: string, lines: SaidLine[]): number | undefined {
  const f = content(fact);
  let best: SaidLine | undefined;
  let bestN = 0;
  for (const l of lines) {
    const w = content(l.text);
    const n = f.filter((x) => w.includes(x)).length;
    if (n > bestN) [best, bestN] = [l, n];
  }
  return best?.at;
}
