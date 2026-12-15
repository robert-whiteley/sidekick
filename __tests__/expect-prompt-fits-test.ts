/**
 * The expect bench asks the model the prompts the app builds. Its answer prompt once carried a
 * very long pasted text whole (edge-long-input, ~16,000 characters), which the app never sends
 * (answer-tail.ts cuts it to a budget): the runner's prefill overflowed the 4,096-token window
 * ("litert_lm_session_run_prefill failed", expect shard 2, round 3) and no run could be scored.
 */
import { mkdtempSync, readFileSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

import { answerNotes, questionLineOf } from '@/engine/answer-tail';
import { isContextFull, tokensOf, WINDOW_TOKENS } from '@/engine/conversation';
import { systemPrompt } from '@/engine/prompts';

import { LONG_TEXT } from '../bench/answers/expect-scenarios';
import { CONTEXT_FULL, Replay } from '../bench/llm/replay';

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

describe('a prompt that did not fit the window in the runner', () => {
  test('ask.py and replay.ts agree on the marker', () => {
    const py = readFileSync(join(__dirname, '../bench/llm/ask.py'), 'utf8');
    expect(py).toContain(`CONTEXT_FULL = '\\u0001context-window-full'`);
    expect(CONTEXT_FULL).toBe('\u0001context-window-full');
  });

  test('replay hands the app the runtime error it recovers from, then the next reply', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'replay-'));
    writeFileSync(
      join(dir, 'replies.json'),
      JSON.stringify({ 'a#0': CONTEXT_FULL, 'a#1': 'word' }),
    );
    const ask = new Replay(dir, undefined).ask('a');
    const e = await ask('p', 's', 6).catch((x: unknown) => x);
    expect(isContextFull(e)).toBe(true);
    expect(await ask('p2', 's', 6)).toBe('word');
  });
});
