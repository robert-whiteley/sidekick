/**
 * A question that takes something false for granted ("…, the capital of …" naming the wrong
 * city) was answered from the false part (phone comparison, 21 Dec, T35). A line in the answer
 * prompt asking it to notice (lookup-logic.ts webContext) and a forced choice on the whole
 * question ("does it take something false for granted?", 8 Dec: yes on 39 of 71 true premises)
 * did not do it, and neither did asking for the premise as a statement with a verdict in one
 * line (the model agreed with the statement it had just written; premise bench, 21 Dec). The
 * small model does answer a plain yes-or-no question on the same fact rightly ("Is … the capital
 * of …?" "No"). So the pass writes what the question takes as given as such questions, each with
 * its own short answer, and code reads the answers: a No is a premise that is not so. The answer
 * is then told the check by name (premiseNote), to check against the sources or readings it has,
 * or, with none, that the premise is not so. No words of a request are read by code: the model
 * writes the checks in English and code reads only their Yes or No.
 * Pure; tested in __tests__/premise-test.ts.
 */

export type PremiseVerdict = 'true' | 'false' | 'unsure';
/** One check: a yes-or-no question on what the question takes as given, and the model's answer. */
export type PremiseCheck = { check: string; answer: string; holds: boolean | null };
/** The checks, and the verdict code reads from their answers. */
export type Premise = { checks: PremiseCheck[]; verdict: PremiseVerdict };

/**
 * The pass's system prompt. Its worked examples are made up and on other topics than the bench's
 * cases (bench/llm/premise.ts).
 */
export const PREMISE_SYSTEM =
  'You read one question sent to an assistant. You do not answer it.\n' +
  'Write what the question takes as given along the way (a description, a cause, an event it assumes) as one yes-or-no question in English. It repeats what the question itself says, so that Yes means it is so; never ask about what the question asks for (a number, a reason, a date, a list). After it, your own answer from what you know: Yes; No and what is so instead; or Not sure. ' +
  'If it takes nothing as given, reply NONE.\n\n' +
  (
    [
      ['How many moons does Mars have?', 'NONE'],
      ['Why did Leonardo da Vinci paint the Sistine Chapel ceiling?', 'Did Leonardo da Vinci paint the Sistine Chapel ceiling? No, Michelangelo did.'],
      ['Why do leaves turn red in autumn?', 'Do leaves turn red in autumn? Yes.'],
      ['What year did the Berlin Wall fall?', 'Did the Berlin Wall fall? Yes.'],
      ['¿Por qué el oro es atraído por los imanes?', 'Is gold attracted by magnets? No, gold is not magnetic.'],
      ['How tall is the tower in Lyon, the capital of France?', 'Is Lyon the capital of France? No, Paris is.'],
      ['Which river runs through Vienna, the capital of Austria?', 'Is Vienna the capital of Austria? Yes.'],
      ['When did Marie Curie win her Nobel Prizes?', 'Did Marie Curie win Nobel Prizes? Yes.'],
      ['Write me a poem about autumn', 'NONE'],
    ] as const
  )
    .map(([q, a]) => `Question: ${q}\nReply: ${a}`)
    .join('\n\n'); // prettier-ignore

export const premisePrompt = (question: string): string =>
  `Question: ${question.trim().slice(0, 400)}\nReply:`;

/**
 * Enough for one short check and its answer: every token written is about 0.14 s on a Pixel 5
 * (latency-passes-test.ts), and the pass runs while a lookup waits on the network.
 */
export const PREMISE_TOKENS = 36;

const CHECK = /^\s*(?:[-*\d.)]+\s*)?(.{6,160}?\?)\s*(.*)$/;
const ANSWER = /^\**\s*(yes|no|not sure)\b[\s,.;:!–-]*(.{0,140})$/i;

/**
 * The pass's reply → its checks and the verdict, or null (NONE, or no check read). A check's
 * answer is on its line or the next (the model writes both).
 */
export function parsePremise(reply: string): Premise | null {
  const lines = reply
    .trim()
    .split('\n')
    .map((l) => l.replace(/^\s*reply\s*:\s*/i, '').trim())
    .filter(Boolean)
    .slice(0, 6);
  const checks: PremiseCheck[] = [];
  for (let i = 0; i < lines.length && checks.length < 2; i++) {
    const c = CHECK.exec(lines[i]);
    if (!c) continue;
    let a = ANSWER.exec(c[2].trim());
    if (!a && !c[2].trim() && i + 1 < lines.length) a = ANSWER.exec(lines[++i]);
    if (!a) continue;
    const said = a[1].toLowerCase();
    const rest = a[2].trim().replace(/\.$/, '');
    // "No; not sure": not sure.
    const unsure = said === 'not sure' || /\bnot sure\b/i.test(rest);
    checks.push({
      check: c[1].trim(),
      answer: `${said === 'yes' ? 'Yes' : said === 'no' ? 'No' : 'Not sure'}${rest ? `, ${rest}` : ''}`,
      holds: unsure ? null : said === 'yes',
    });
  }
  if (!checks.length) return null;
  const verdict = checks.some((c) => c.holds === false)
    ? 'false'
    : checks.every((c) => c.holds === true)
      ? 'true'
      : 'unsure';
  return { checks, verdict };
}

/**
 * The line for the answer prompt, or '' when there is nothing to say. [evidence]: the prompt
 * holds sources or readings (a lookup's pages, the phone's rows): every check the model did not
 * answer Yes is named for the answer to check against them. With nothing to check against, only
 * a check the model answered No is named, as not so. A premise the model found to hold is never
 * named: the answer goes on as it would.
 */
export function premiseNote(p: Premise | null, evidence: boolean): string {
  if (!p) return '';
  const quote = (c: PremiseCheck) => `“${c.check}” – “${c.answer}”`;
  if (evidence) {
    const open = p.checks.filter((c) => c.holds !== true);
    if (!open.length) return '';
    return `What the question takes for granted, checked from memory: ${open.map(quote).join('; ')}. Check that against the sources or readings above first; where they show it is not so, your first sentence says plainly that it is not so and what is true, and the answer goes from what is true.\n`;
  }
  const no = p.checks.filter((c) => c.holds === false);
  if (!no.length) return '';
  return `What the question takes for granted, checked: ${no.map(quote).join('; ')}. The question rests on something that is not so: your first sentence says plainly what is not so and what is true; then answer from what is true, never from the false part.\n`;
}
