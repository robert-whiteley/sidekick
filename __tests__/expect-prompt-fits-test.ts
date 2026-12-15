/**
 * The expect bench asks the model the prompts the app builds. Its answer prompt once carried a
 * very long pasted text whole (edge-long-input, ~16,000 characters), which the app never sends
 * (answer-tail.ts cuts it to a budget): the runner's prefill overflowed the 4,096-token window
 * ("litert_lm_session_run_prefill failed", expect shard 2, round 3) and no run could be scored.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { answerNotes, questionLineOf } from '@/engine/answer-tail';
import { tokensOf, WINDOW_TOKENS } from '@/engine/conversation';
import { systemPrompt } from '@/engine/prompts';

import { LONG_TEXT } from '../bench/answers/expect-scenarios';

const question = `${LONG_TEXT}\n\nWhat was the final decision?`;

test('the answer prompt for a very long paste fits the window with room for the reply', () => {
  expect(question.length).toBeGreaterThan(15000);
  const prompt = `${answerNotes(question)}${questionLineOf(question, new Date(), false)}`;
  const tokens = tokensOf(systemPrompt('android').length + prompt.length) + 400;
  expect(tokens).toBeLessThan(WINDOW_TOKENS - 600);
  // The end of the paste, where the question and the fact are, is kept.
  expect(prompt).toContain('What was the final decision?');
  expect(prompt).toContain('Saturday 18 July');
});

test('the expect runner builds its answer prompt the way the app does', () => {
  const src = readFileSync(join(__dirname, '../bench/llm/expect.ts'), 'utf8');
  expect(src).toContain('questionLineOf(');
  expect(src).not.toMatch(/\bquestionPart\(/);
});
