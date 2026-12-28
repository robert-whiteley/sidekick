/**
 * An answer that leaves a question about something seen open, while the app has pictures, is told
 * apart from any other (sight-claim.ts). The words here are made up.
 */
import { SEEN_SYSTEM, SIGHT_SYSTEM } from '@/engine/look-gate-logic';
import {
  leavesUnanswered,
  NO_ANSWER_SYSTEM,
  noAnswerPrompt,
  picturesKept,
  putRight,
  READ_AGAIN,
} from '@/engine/sight-claim';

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

describe('a question about something seen never ends as a flat denial', () => {
  const Q = 'How many geese were on that pond?';
  const DENIAL = 'I have no information about that.';
  /** The letter each reading gives; any other gets B. */
  const reads = (yes: string[]) =>
    jest.fn(async (_p: string, system: string) => (yes.includes(system) ? 'A' : 'B'));

  test('the first reading\u2019s yes: the app\u2019s words in its place', async () => {
    const ask = reads([NO_ANSWER_SYSTEM, SEEN_SYSTEM]);
    expect(await putRight(Q, DENIAL, ask)).toBe(picturesKept());
    // With web sources under it, the answer stays and the words come after it.
    expect(await putRight(Q, DENIAL, ask, { keep: true })).toBe(`${DENIAL}\n\n${picturesKept()}`);
  });
  test('missed by the first and taken by the wider one: the words come under the answer', async () => {
    expect(await putRight(Q, DENIAL, reads([NO_ANSWER_SYSTEM, SIGHT_SYSTEM]))).toBe(
      `${DENIAL}\n\n${picturesKept()}`,
    );
  });
  test('an answer that answers costs one reading and is left; so is one about nothing seen', async () => {
    const answers = reads([SEEN_SYSTEM, SIGHT_SYSTEM]);
    expect(await putRight(Q, 'Twelve.', answers)).toBeNull();
    expect(answers).toHaveBeenCalledTimes(1);
    expect(await putRight('Who?', DENIAL, reads([NO_ANSWER_SYSTEM]))).toBeNull();
  });
  test('cut short by the next question, a reading is asked again; not for ever, nor in a new chat', async () => {
    let n = 0;
    const cut = jest.fn(async () => {
      n++;
      if (n % 3 === 1) throw new Error('background pass cancelled');
      return n % 3 === 2 ? '' : 'A';
    });
    expect(await putRight(Q, DENIAL, cut)).toBe(picturesKept());
    const never = jest.fn(async () => '');
    expect(await putRight(Q, DENIAL, never)).toBeNull();
    expect(never).toHaveBeenCalledTimes(READ_AGAIN);
    const ask = reads([NO_ANSWER_SYSTEM, SEEN_SYSTEM]);
    expect(await putRight(Q, DENIAL, ask, { gone: () => true })).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});
