import { answerFromData, leftOutResult } from '@/engine/data-answer';

const NOW = new Date(2026, 11, 14, 10, 0);
const steps = 'Steps today: 4,210\nGoal: 8,000';

/** An `ask` that answers the data prompt with [reply] and the acknowledgement check with [verdict]. */
const asker = (reply: string, verdict = 'B') =>
  jest.fn(async (_p: string, system: string) =>
    system.startsWith('You check a reply') ? verdict : reply,
  );

describe('a value the tool read is stated (blind round f-001)', () => {
  test('an acknowledgement with none of the numbers is no answer: the caller shows the data', async () => {
    const ask = asker('Done.');
    expect(await answerFromData(ask, 'How many steps so far?', 'Steps', steps, NOW)).toBeNull();
    // The data prompt, then the check of the reply.
    expect(ask).toHaveBeenCalledTimes(2);
  });

  test('a reply with the number is the answer, with no second pass', async () => {
    const ask = asker('You have walked 4,210 steps.');
    expect(await answerFromData(ask, 'How many steps so far?', 'Steps', steps, NOW)).toBe(
      'You have walked 4,210 steps.',
    );
    expect(ask).toHaveBeenCalledTimes(1);
  });

  test('a short reply the model says answers the question stands (a yes to a yes-or-no)', async () => {
    const ask = asker('Yes.', 'A');
    expect(await answerFromData(ask, 'Is it over 4000?', 'Steps', steps, NOW)).toBe('Yes.');
  });

  test('an empty reply is none; a check that fails keeps the reply', async () => {
    expect(await answerFromData(asker('  '), 'q', 'Steps', steps, NOW)).toBeNull();
    const ask = jest.fn(async (_p: string, system: string) => {
      if (system.startsWith('You check a reply')) throw new Error('busy');
      return 'Fine.';
    });
    expect(await answerFromData(ask, 'q', 'Steps', steps, NOW)).toBe('Fine.');
  });

  test('data with no numbers is never second-guessed', async () => {
    const ask = asker('It is on.');
    expect(await leftOutResult(ask, 'Is Wi-Fi on?', 'It is on.', 'Wi-Fi: on')).toBe(false);
    expect(ask).not.toHaveBeenCalled();
  });
});
