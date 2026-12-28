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
import {
  languageLine,
  languageSource,
  namedLanguage,
  replyMissesLanguage,
} from './written-language';

/** The notes that go before the question: length, language, long message. */
export const answerNotes = (question: string, whole?: string): string =>
  `${lengthPart(question)}${languageLine(languageSource(question, whole))}${longInputLine(question)}`;

/** An answer longer than this is plainly the text a reply is about; a shorter one is quoted. */
export const REPLIED_MAX_CHARS = 200;

/**
 * The short answer a message replies to, said again beside it. After a one-line answer "make it
 * shorter" was answered with a request for the text to shorten, though the chat held it (Pixel 5,
 * 27 Dec; 3 of 3 with the app's model): a single line did not look like a text. About 15 tokens.
 */
export const repliedLine = (answer: string): string => {
  const a = answer.replace(/\s+/g, ' ').trim();
  return a && a.length <= REPLIED_MAX_CHARS ? `Your last answer: "${a}"\n` : '';
};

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
 * lang bench's "named" prompt, which the model keeps to) and the language line before the
 * question. The new reply replaces the first only when it is in the language; otherwise, or when
 * the ask fails, the first stands. [prompt] is the first ask's whole prompt (its notes, a tool's
 * rows, the question): asked again with the question line alone, a relative's date in another
 * language lost the note that offers the calendar and was answered "I have no access" (blind
 * round 14 Dec, f-023), and a read of the phone's state lost its rows. [ask] is the caller's
 * fresh-turn model call.
 */
export async function inQuestionLanguage(
  question: string,
  reply: string,
  prompt: string,
  ask: (prompt: string, system: string) => Promise<string>,
  os: Os,
): Promise<{ text: string; asked: boolean }> {
  if (!replyMissesLanguage(question, reply)) return { text: reply, asked: false };
  const named = namedLanguage(question) ?? 'the language the question is written in';
  const line = languageLine(question);
  const again = await ask(
    line && prompt.includes(line) ? prompt : `${line}${prompt}`,
    systemPrompt(os, named),
  ).catch(() => '');
  return again.trim() && !replyMissesLanguage(question, again)
    ? { text: again, asked: true }
    : { text: reply, asked: true };
}
