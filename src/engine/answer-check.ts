/**
 * Checks on a written answer that are always right, so code does them (maths) or the chat says
 * plainly what happened (nothing written). Pure; tested in __tests__/answer-check-test.ts.
 */
import { evaluateExpression } from '@/integrations/quick-answers';

const NUM = String.raw`\d[\d,]*(?:\.\d+)?`;
const OPERAND = String.raw`(?:${NUM}|\([^()=\n]*\))`;
// "60 × 3 = 180", "(36 + 4) / 2 = 20": a sum written out with its result.
const EQUATION = new RegExp(
  String.raw`(${OPERAND}(?:\s*[-+*/×÷]\s*${OPERAND})+)\s*=\s*(-?\$?£?€?)(${NUM})(?![\d.]*\d)`,
  'g',
);

/** "I have saved/updated/noted …", "I'll remember that", "I will keep this in mind". */
const SAVE_CLAIM =
  /\bI(?:'ve|\u2019ve| have|'ll|\u2019ll| will)?\s+(?:just\s+|now\s+|also\s+)?(?:saved|updated|noted|stored|recorded|remembered|added|logged|forgotten|forgot|removed|deleted|erased|remember|note|save|forget|keep (?:this|that|it) in mind)\b/i;

/**
 * The model wrote that it kept something. Only the remember and notes tools keep anything, and
 * their replies never come through the model: a claim in a written answer is false.
 */
export const claimsSave = (text: string): boolean => SAVE_CLAIM.test(text);

export const NOT_SAVED =
  "I haven't confirmed that anything was saved or removed. To keep something, say \u201cremember that \u2026\u201d; to remove it, say \u201cforget \u2026\u201d.";

const decimals = (s: string) => (s.split('.')[1] ?? '').length;

/**
 * A small model's working has sums in it ("3 × 8.99 = 26.97") and it gets some wrong. Each
 * "sum = result" in [text] is worked out; a wrong result is put right, and the same wrong
 * number after it (in the answer line that repeats it) too. Right ones are left as written.
 */
export function fixArithmetic(text: string): string {
  let out = text;
  const re = new RegExp(EQUATION.source, 'g');
  for (let m = re.exec(out); m; m = re.exec(out)) {
    const lhs = m[1]
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/(\d),(\d{3})/g, '$1$2');
    const v = evaluateExpression(lhs);
    if (v === null || !Number.isFinite(v)) continue;
    const said = m[3].replace(/,/g, '');
    const places = decimals(said);
    if (Math.abs(v - Number(said)) <= 0.5 * 10 ** -places + 1e-9) continue;
    const right = Number.isInteger(v)
      ? String(v)
      : v.toFixed(Math.max(places, 2)).replace(/0+$/, '');
    const resultAt = m.index + m[0].length - m[3].length;
    const escaped = m[3].replace(/[.,]/g, (c) => `\\${c}`);
    const wrong = new RegExp(`(?<![\\d.,])${escaped}(?![\\d]|[.,]\\d)`, 'g');
    out = out.slice(0, resultAt) + right + out.slice(resultAt + m[3].length).replace(wrong, right);
    re.lastIndex = resultAt + right.length;
  }
  return out;
}

/** What the chat says when the model wrote nothing, twice. */
export const NO_ANSWER =
  "I couldn't write an answer to that this time. Ask me again, or put it another way.";

/** Numbers a sum may use that need not be in the request (percent, minutes, thousands). */
const FREE = new Set([100, 1000, 60, 24, 3600]);

/**
 * Whether every number in [expression] is in [question] (or is a unit constant). A sum with a
 * number the request never gave ("240+1" for "Add that to 240", "7*1.50*12" for a word problem)
 * is the model's guess, not the user's sum: it is answered with working instead (emulator h2h).
 */
export function numbersFromRequest(expression: string, question: string): boolean {
  const said = new Set(
    (question.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => Number(n.replace(/,/g, ''))),
  );
  // Numbers spelled out in the request ("five times seven"): nothing to compare against.
  if (!said.size) return true;
  const used = (expression.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) =>
    Number(n.replace(/,/g, '')),
  );
  return used.every((n) => said.has(n) || FREE.has(n));
}
