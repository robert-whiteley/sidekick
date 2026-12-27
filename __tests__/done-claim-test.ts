import {
  ASKED_DONE_SYSTEM,
  nothingDone,
  CLAIM_SYSTEM,
  claimPrompt,
  claimsAction,
  notDone,
  parseClaim,
  LOOK_SYSTEM,
  plainClaim,
  settledAnswer,
  shownClaim,
} from '@/engine/done-claim';
import { WHO_OR_EVENT_SYSTEM, WHO_SYSTEM } from '@/engine/who-did-logic';

const says = (reply: string) => jest.fn(async (..._a: [string, string, number]) => reply);
const o = (reply: string) => ({ told: false, ask: says(reply) });
/** Each check's own reply. */
const by = (claim: string, words = 'no', toDo = 'yes', who = 'ASSISTANT', orEvent = who) =>
  jest.fn(async (_p: string, system: string) =>
    system === CLAIM_SYSTEM
      ? claim
      : system === ASKED_DONE_SYSTEM
        ? toDo
        : system === WHO_SYSTEM
          ? who
          : system === WHO_OR_EVENT_SYSTEM
            ? orEvent
            : words,
  );

describe('an answer to a request whose action did not run', () => {
  test('one that claims the action is not shown', async () => {
    const said = 'Der Wecker ist auf 6 Uhr gestellt.';
    expect(await settledAnswer('Weck mich um 6', said, { told: false, ask: by('yes') })).toBe(
      notDone(),
    );
  });

  test('a check that fails or cannot tell counts as a claim: the safe side is the app’s words', async () => {
    expect(await settledAnswer('q', 'Listo.', o(''))).toBe(notDone());
    const ask = jest.fn(async () => Promise.reject(new Error('stopped')));
    expect(await settledAnswer('q', 'Listo.', { ...o(''), ask })).toBe(notDone());
  });

  test('under any other the app says itself that nothing was done, whatever was read', async () => {
    const said = 'Most people need about eight hours.';
    expect(await settledAnswer('q', said, o('no'))).toBe(`${said}\n\n${nothingDone()}`);
    // A no is read once more without the request beside it.
    const ask = by('no');
    ask.mockResolvedValueOnce('no').mockResolvedValueOnce('yes');
    expect(await settledAnswer('q', 'Set the oven to 200.', { told: false, ask })).toBe(notDone());
    // Words the person asked for are shown, with the line.
    const words = 'I have paid the plumber.';
    expect(await settledAnswer('Write that I paid', words, { told: false, ask: by('yes', 'yes') })).toBe(`${words}\n\n${nothingDone()}`); // prettier-ignore
  });

  test('told from the phone’s state: shown as it is to a question, and only to one', async () => {
    const state = 'Your alarm is set for 6:40.';
    const from = (toDo: string, claim = 'yes') => ({ told: true, ask: by(claim, 'no', toDo) });
    expect(await settledAnswer('When does it ring?', state, from('no'))).toBe(state);
    expect(await settledAnswer('Set an alarm', state, from('yes'))).toBe(notDone());
    expect(await settledAnswer('Set an alarm', 'What time?', from('yes', 'no'))).toBe(
      `What time?\n\n${nothingDone()}`,
    );
  });

  test('nothing written is left for the app’s own words for it', async () => {
    const x = o('yes');
    expect(await settledAnswer('q', ' ', x)).toBe(' ');
    expect(x.ask).not.toHaveBeenCalled();
  });

  test('the check reads the request too, so a text written for the person is no claim', async () => {
    const ask = says('no');
    expect(await claimsAction('Write that I sent it', 'I have sent it.', ask)).toBe(false);
    expect(ask.mock.calls[0][0]).toBe(claimPrompt('Write that I sent it', 'I have sent it.'));
    expect(ask.mock.calls[0][1]).toBe(CLAIM_SYSTEM);
    expect(ask.mock.calls[0][0]).toContain('Write that I sent it');
  });

  test('an answer no tool was picked for: a claim, unless the person asked for words', async () => {
    const reads = (...replies: string[]) => {
      const f = jest.fn(async (..._a: [string, string, number]) => 'no');
      replies.forEach((r) => f.mockResolvedValueOnce(r));
      return f;
    };
    // The claim that ends in a question is only read as one by itself.
    const noted = 'I have noted the door code. What day is it for?';
    expect(
      await plainClaim(
        'Jot down the door code',
        noted,
        reads('no', 'yes', 'no', 'ASSISTANT', 'ASSISTANT'),
      ),
    ).toBe(true);
    expect(await plainClaim('Write that I sent it', 'I have sent it.', reads('yes', 'yes'))).toBe(false); // prettier-ignore
    const none = reads('no', 'no');
    expect(await plainClaim('Why is the sky blue?', 'Light scatters.', none)).toBe(false);
    expect(none).toHaveBeenCalledTimes(2);
  });

  test('a fact of the world on the screen is no claim, whatever the first reading said', async () => {
    const reads = (look: string, claim = 'yes') =>
      jest.fn(async (_p: string, system: string) =>
        system === LOOK_SYSTEM
          ? look
          : system === CLAIM_SYSTEM
            ? claim
            : system === WHO_SYSTEM || system === WHO_OR_EVENT_SYSTEM
              ? 'ASSISTANT'
              : 'no',
      );
    const fact = [
      'Which rock is full of holes?',
      'Tuff is the rock that is full of holes.',
    ] as const;
    expect(await shownClaim(...fact, reads('WORLD'))).toBe(false);
    // Anything but the clear word keeps the correction, a failed reading too.
    for (const r of ['PHONE', '', 'worldly'])
      expect(await shownClaim('Blinds down', 'The blinds are down.', reads(r))).toBe(true);
    // Asked only of what was read as a claim.
    const none = reads('PHONE', 'no');
    expect(await shownClaim(...fact, none)).toBe(false);
    expect(none.mock.calls.some((c) => c[1] === LOOK_SYSTEM)).toBe(false);
  });

  test('what somebody else did is no claim, and one not told apart puts no correction', async () => {
    const said = 'Iceland drew the first match and lost the second.';
    expect(await plainClaim('How did Iceland do?', said, by('yes', 'no', 'no', 'Iceland'))).toBe(
      false,
    );
    expect(await plainClaim('How did Iceland do?', said, by('yes', 'no', 'no', ''))).toBeNull();
    expect(
      await plainClaim('Lamp off', 'The lamp is off.', by('yes', 'no', 'no', 'Assistant.')),
    ).toBe(true);
    // The two questions must agree: an event nobody is named for is the second one's to know.
    const opened = 'It was opened in 1932.';
    expect(await plainClaim('When did it open?', opened, by('yes', 'no', 'no', 'ASSISTANT', 'EVENT'))).toBe(false); // prettier-ignore
    // Asked only of an answer that was read as a claim.
    const none = by('no');
    await plainClaim('How did Iceland do?', said, none);
    expect(none.mock.calls.some((c) => c[1] === WHO_SYSTEM)).toBe(false);
    // Held, for a request to act: only the app's own words may take its place when it is unclear.
    expect(await settledAnswer('q', 'Listo.', { told: false, ask: by('yes', 'no', 'yes', '') })).toBe(notDone()); // prettier-ignore
  });

  test('the reply is read strictly', () => {
    expect(parseClaim(' Yes.')).toBe(true);
    expect(parseClaim('no')).toBe(false);
    expect(parseClaim('nothing')).toBeNull();
    expect(parseClaim('')).toBeNull();
  });
});
