/**
 * What ends the chat's answer prompt, one place for the app (assistant.ts) and the blind round's
 * runner (bench/llm/blind.ts): the length asked, the language written in, the long message's
 * summary note, then the question itself (within the model's budget). The runner once built its
 * own tail and so never ran the language and long-message lines the app adds (blind round 14 Dec:
 * the same findings stayed open after their fixes). Pure; tested in __tests__/answer-tail-test.ts.
 */
import { fitQuestion } from './conversation';
import { budgetQuestion, longInputLine } from './long-input';
import type { Os } from './platform-text';
import { lengthPart, questionPart, systemPrompt } from './prompts';
import { languageLine, namedLanguage, replyMissesLanguage } from './written-language';

/**
 * Said before every answer's question: a question built on something false is corrected before
 * it is answered (blind round 14 Dec, f-018, open after #557: the second look does not see most
 * false premises, and the answer reasoned from one). In the system prompt, far from the question,
 * the model still answered from the premise (probe run 49604664615); next to it, it is heeded.
 * About 6 tokens a question (~100 ms on a Pixel 5, __tests__/latency-passes-test.ts).
 */
export const PREMISE_LINE = 'Correct any false premise first.\n';

/** The notes that go before the question: length, language, long message, a false premise. */
export const answerNotes = (question: string): string =>
  `${lengthPart(question)}${languageLine(question)}${longInputLine(question)}${PREMISE_LINE}`;

/**
 * The question line itself: [asked] (the question, or what recall made of it) fitted to the
 * model's window and budgeted, with [extra] (a file's shape) after it.
 */
export function questionLineOf(asked: string, now: Date, spoken: boolean, extra = ''): string {
  return questionPart(budgetQuestion(fitQuestion(asked)) + extra, now, spoken);
}

/**
 * The answer in the language the question was written in (blind round 14 Dec, f-004, open after
 * the language line alone): when [reply] missed it (written-language.ts replyMissesLanguage), the
 * question is asked once more in a fresh turn, with the language named in the system prompt (the
 * lang bench's "named" prompt, which the model keeps to) and the language line before
 * [questionLine]. The new reply replaces the first only when it is in the language; otherwise,
 * or when the ask fails, the first stands. [ask] is the caller's fresh-turn model call.
 */
export async function inQuestionLanguage(
  question: string,
  reply: string,
  questionLine: string,
  ask: (prompt: string, system: string) => Promise<string>,
  os: Os,
): Promise<{ text: string; asked: boolean }> {
  if (!replyMissesLanguage(question, reply)) return { text: reply, asked: false };
  const named = namedLanguage(question) ?? 'the language the question is written in';
  const again = await ask(
    `${languageLine(question)}${questionLine}`,
    systemPrompt(os, named),
  ).catch(() => '');
  return again.trim() && !replyMissesLanguage(question, again)
    ? { text: again, asked: true }
    : { text: reply, asked: true };
}
