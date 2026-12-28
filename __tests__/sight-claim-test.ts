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
  const FOUND = { text: 'Seven geese, near the reeds.', found: true };
  const NOTHING = { text: 'I looked and saw no geese.', found: false };
  /** The letter each reading gives; any other gets B. An answer from the pictures answers. */
  const reads = (yes: string[]) =>
    jest.fn(async (p: string, system: string) =>
      yes.includes(system) && !p.includes(FOUND.text) ? 'A' : 'B',
    );
  const looks = (r: typeof FOUND | null) => jest.fn(async () => r);

  test('the pictures are looked at, and what they gave takes its place; only that is said aloud', async () => {
    const ask = reads([NO_ANSWER_SYSTEM, SEEN_SYSTEM]);
    expect(await putRight(Q, DENIAL, ask, { look: looks(FOUND) })).toEqual({
      text: FOUND.text,
      line: FOUND.text,
      looked: FOUND,
    });
    // Nothing found: said, in place of a denial that never looked.
    expect((await putRight(Q, DENIAL, ask, { look: looks(NOTHING) }))?.text).toBe(NOTHING.text);
  });
  test('an answer with web sources stays, and only a real answer comes under it', async () => {
    const ask = reads([NO_ANSWER_SYSTEM, SEEN_SYSTEM]);
    const under = await putRight(Q, DENIAL, ask, { keep: true, look: looks(FOUND) });
    expect(under).toMatchObject({ text: `${DENIAL}\n\n${FOUND.text}`, line: FOUND.text });
    expect(await putRight(Q, DENIAL, ask, { keep: true, look: looks(NOTHING) })).toBeNull();
  });
  test('taken by the wider reading alone: only what was found and answers changes the answer', async () => {
    const ask = reads([NO_ANSWER_SYSTEM, SIGHT_SYSTEM]);
    expect((await putRight(Q, DENIAL, ask, { look: looks(FOUND) }))?.text).toBe(FOUND.text);
    expect(await putRight(Q, DENIAL, ask, { look: looks(NOTHING) })).toBeNull();
    const vague = { text: 'I cannot tell.', found: true };
    expect(await putRight(Q, DENIAL, ask, { look: looks(vague) })).toBeNull();
    // A picture was looked at for the answer already: that reading is not enough to look again.
    const look = looks(FOUND);
    expect(await putRight(Q, DENIAL, ask, { surely: true, look })).toBeNull();
    expect(look).not.toHaveBeenCalled();
  });
  test('the look could not be made: the app says that there are pictures', async () => {
    const ask = reads([NO_ANSWER_SYSTEM, SEEN_SYSTEM]);
    const kept = { text: picturesKept(), line: picturesKept(), looked: null };
    expect(await putRight(Q, DENIAL, ask, { look: looks(null) })).toEqual(kept);
    const fails = jest.fn(async () => Promise.reject(new Error('no model')));
    expect(await putRight(Q, DENIAL, ask, { look: fails })).toEqual(kept);
  });
  test('an answer that answers costs one reading and no look; one about nothing seen, no look', async () => {
    const answers = reads([SEEN_SYSTEM, SIGHT_SYSTEM]);
    const look = looks(FOUND);
    expect(await putRight(Q, 'Twelve.', answers, { look })).toBeNull();
    expect(answers).toHaveBeenCalledTimes(1);
    expect(await putRight('Who?', DENIAL, reads([NO_ANSWER_SYSTEM]), { look })).toBeNull();
    expect(look).not.toHaveBeenCalled();
  });
  test('cut short by the next question, a reading is asked again; not for ever, nor in a new chat', async () => {
    let n = 0;
    const cut = jest.fn(async () => {
      n++;
      if (n % 3 === 1) throw new Error('background pass cancelled');
      return n % 3 === 2 ? '' : 'A';
    });
    const look = looks(FOUND);
    expect((await putRight(Q, DENIAL, cut, { look }))?.text).toBe(FOUND.text);
    const never = jest.fn(async () => '');
    expect(await putRight(Q, DENIAL, never, { look })).toBeNull();
    expect(never).toHaveBeenCalledTimes(READ_AGAIN);
    const ask = reads([NO_ANSWER_SYSTEM, SEEN_SYSTEM]);
    expect(await putRight(Q, DENIAL, ask, { look, gone: () => true })).toBeNull();
    expect(ask).not.toHaveBeenCalled();
  });
});
