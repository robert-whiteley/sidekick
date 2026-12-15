/**
 * What ends the chat's answer prompt, one place for the app (assistant.ts) and the blind round's
 * runner (bench/llm/blind.ts): the length asked, the language written in, the long message's
 * summary note, then the question itself (within the model's budget). The runner once built its
 * own tail and so never ran the language and long-message lines the app adds (blind round 14 Dec:
 * the same findings stayed open after their fixes). Pure; tested in __tests__/answer-tail-test.ts.
 */
import { fitQuestion } from './conversation';
import { budgetQuestion, longInputLine } from './long-input';
import { lengthPart, questionPart } from './prompts';
import { languageLine } from './written-language';

/** The notes that go before the question: length, language, long message. */
export const answerNotes = (question: string): string =>
  `${lengthPart(question)}${languageLine(question)}${longInputLine(question)}`;

/**
 * The question line itself: [asked] (the question, or what recall made of it) fitted to the
 * model's window and budgeted, with [extra] (a file's shape) after it.
 */
export function questionLineOf(asked: string, now: Date, spoken: boolean, extra = ''): string {
  return questionPart(budgetQuestion(fitQuestion(asked)) + extra, now, spoken);
}
