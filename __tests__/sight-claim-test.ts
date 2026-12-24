/**
 * An answer that leaves a question about something seen open, while the app has pictures, is told
 * apart from any other (sight-claim.ts). The words here are made up.
 */
import { leavesUnanswered, NO_ANSWER_SYSTEM, noAnswerPrompt } from '@/engine/sight-claim';

test('only a clear yes counts; a check that fails or cannot tell adds nothing', async () => {
  const said = (r: string) =>
    leavesUnanswered('Which door was it?', 'I cannot see that.', async () => r);
  expect(await said('A')).toBe(true);
  expect(await said('B')).toBe(false);
  expect(await said('')).toBe(false);
  expect(await leavesUnanswered('x', 'y', () => Promise.reject(new Error('stopped')))).toBe(false);
});

test('the question and the reply are read, each cut when long', async () => {
  const ask = jest.fn(async (..._a: [string, string, number]) => 'B');
  await leavesUnanswered('Which door was it?', 'The red one.', ask);
  expect(ask.mock.calls[0][1]).toBe(NO_ANSWER_SYSTEM);
  expect(ask.mock.calls[0][0]).toContain('Which door was it?');
  expect(ask.mock.calls[0][0]).toContain('The red one.');
  expect(noAnswerPrompt('w'.repeat(2000), 'w'.repeat(2000)).length).toBeLessThan(760);
});
