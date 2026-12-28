import { notices } from '@/engine/notices';
import {
  answerCard,
  beginRequest,
  canContinue,
  cardSince,
  continueAfter,
  endRequest,
  forgetChatCards,
  resetContinue,
  setForeground,
  setRerunner,
  waitingCard,
} from '@/engine/continue-request';

const flush = () => new Promise((r) => setTimeout(r, 0));
const card = () => notices.all.filter((n) => n.key.startsWith('continue:')).at(-1)!;

let asked: string[];
beforeEach(() => {
  resetContinue();
  notices.all.forEach((n) => notices.dismiss(n.key));
  asked = [];
  setRerunner((q) => asked.push(q));
});

it('asks on a card and, once allowed, asks the same request again', async () => {
  beginRequest("What's on my calendar today?");
  expect(canContinue()).toBe(true);
  const run = jest.fn(async () => true);
  const will = continueAfter({
    key: 'access:calendar',
    text: 'Needs calendar',
    label: 'Allow',
    run,
  });
  endRequest();
  expect(will).toBe(true);
  expect(card()).toMatchObject({ kind: 'decision', text: 'Needs calendar' });
  expect(card().actions).toEqual([{ label: 'Allow', id: 'go' }]);
  expect(run).not.toHaveBeenCalled();
  notices.act(card().key, 'go');
  await flush();
  expect(run).toHaveBeenCalledTimes(1);
  expect(asked).toEqual(["What's on my calendar today?"]);
});

it('does nothing more when refused, and says why', async () => {
  beginRequest('Read my messages');
  continueAfter({
    key: 'k',
    text: 't',
    label: 'Allow',
    run: async () => false,
    refused: 'Not given.',
  });
  notices.act(card().key, 'go');
  await flush();
  expect(asked).toEqual([]);
  expect(notices.all.some((n) => n.kind === 'info' && n.text === 'Not given.')).toBe(true);
});

it('decided in the phone settings: carries on when the app is back and it is allowed', async () => {
  let back: (() => void) | null = null;
  setForeground((cb) => {
    back = cb;
    return () => {};
  });
  let allowed = false;
  beginRequest('Read my messages');
  continueAfter({
    key: 'k',
    text: 't',
    label: 'Allow',
    run: async () => 'later',
    check: () => allowed,
  });
  notices.act(card().key, 'go');
  await flush();
  expect(asked).toEqual([]);
  allowed = true;
  back!();
  await flush();
  expect(asked).toEqual(['Read my messages']);
});

it('a request with a photo, a routine or no chat is not asked again', async () => {
  beginRequest('What is this?', false);
  expect(canContinue()).toBe(false);
  expect(continueAfter({ key: 'k', text: 't', label: 'Allow', run: async () => true })).toBe(false);
  notices.act(card().key, 'go');
  await flush();
  expect(asked).toEqual([]);
});

it('a confirmation that is the whole action (noRerun) runs once and asks nothing again', async () => {
  beginRequest('Delete my dentist appointment');
  const run = jest.fn(async () => true);
  const now = Date.now();
  continueAfter(
    { key: 'del', text: 't', label: 'Delete', run, approval: true, noRerun: true },
    now,
  );
  // An approval card: the button works only after a short delay.
  expect(card().armAt).toBeGreaterThan(now);
  expect(notices.act(card().key, 'go', now)).toBe(false);
  expect(run).not.toHaveBeenCalled();
  notices.act(card().key, 'go', now + 5000);
  await flush();
  expect(run).toHaveBeenCalledTimes(1);
  expect(asked).toEqual([]);
});

it('asking again replaces the earlier card', () => {
  beginRequest('a');
  continueAfter({ key: 'k', text: 'one', label: 'Allow', run: async () => true });
  continueAfter({ key: 'k', text: 'two', label: 'Allow', run: async () => true });
  expect(notices.all.filter((n) => n.key.startsWith('continue:k')).map((n) => n.text)).toEqual([
    'two',
  ]);
});

// Phone, vc13: each ask added another Allow card, and a new chat kept the old chat's cards.
it('one card per permission, also under another key of the same group', () => {
  beginRequest('a');
  continueAfter({ key: 'access:contacts', text: 'one', label: 'Allow', run: async () => true });
  continueAfter({
    key: 'access:contacts-source',
    group: 'access:contacts',
    text: 'two',
    label: 'Allow',
    run: async () => true,
  });
  expect(notices.all.filter((n) => n.key.startsWith('continue:')).map((n) => n.text)).toEqual([
    'two',
  ]);
});

it('a card goes once what it asks for is given another way', async () => {
  let back = () => {};
  setForeground((cb) => {
    back = cb;
    return () => {};
  });
  let allowed = false;
  continueAfter({
    key: 'access:calendar',
    text: 'Needs calendar',
    label: 'Allow',
    run: async () => 'later',
    check: () => allowed,
  });
  back();
  await flush();
  expect(card()).toBeDefined();
  allowed = true;
  back();
  await flush();
  expect(notices.all.filter((n) => n.key.startsWith('continue:'))).toEqual([]);
});

it('a new chat forgets the cards and the request waiting on one', async () => {
  beginRequest('Read my calendar');
  continueAfter({ key: 'access:calendar', text: 't', label: 'Allow', run: async () => true });
  endRequest();
  forgetChatCards();
  notices.newChat();
  expect(notices.all).toEqual([]);
  // A tap that still came in does nothing: the request is not asked again.
  continueAfter({ key: 'x', text: 'u', label: 'Allow', run: async () => true });
  notices.act(card().key, 'go');
  await flush();
  expect(asked).toEqual([]);
});

describe('a confirmation card answered in words (the card tool)', () => {
  const ask = 'Delete the reminder to water the test plants';
  const words = 'Delete 1 reminder: “water the test plants”? This can’t be undone.';
  const confirm = (run: () => Promise<boolean>, now = 1000) => {
    beginRequest(ask);
    continueAfter(
      {
        key: 'reminders-delete',
        text: words,
        label: 'Delete',
        approval: true,
        noRerun: true,
        byVoice: true,
        run: async () => {
          const ok = await run();
          notices.post({
            key: `reminders-deleted:${now}`,
            kind: 'info',
            text: 'Deleted 1 reminder.',
          });
          return ok;
        },
      },
      now,
    );
    endRequest();
  };

  it('is offered with its words and the request it confirms, while it is on screen', () => {
    expect(waitingCard(1000)).toBeNull();
    confirm(async () => true);
    expect(waitingCard(2000)).toEqual({
      text: words,
      question: ask,
      // Its buttons as shown (NoticeLines): the card pass asks which one the reply chooses.
      yes: 'Delete',
      no: 'Cancel',
      at: 1000,
    });
    // A card left tap-only (opening a door, smart-home.ts) or a permission card shown after it takes
    // the yes: the words no longer reach the older card, which keeps its own buttons.
    continueAfter({
      key: 'smart-home',
      text: 'Unlock Front door?',
      label: 'Unlock',
      approval: true,
      noRerun: true,
      run: async () => true,
    });
    expect(waitingCard(2000)).toBeNull();
    confirm(async () => true);
    expect(waitingCard(2000)?.text).toBe(words);
    continueAfter({
      key: 'access:calendar',
      text: 'Needs calendar',
      label: 'Allow',
      run: async () => true,
    });
    expect(waitingCard(2000)).toBeNull();
  });

  it('the card a request left waiting is the one asked since it began (said aloud, AskScreen)', () => {
    confirm(async () => true); // posted at 1000
    expect(cardSince(900, 2000)).toEqual({ text: words, at: 1000 });
    expect(cardSince(1000, 2000)?.text).toBe(words);
    // A request that began after it left none of its own.
    expect(cardSince(1500, 2000)).toBeNull();
    // Gone once answered or expired.
    expect(cardSince(900, 1000 + 2 * 60_000)).toBeNull();
  });

  it('yes does what the button does, and says what it did once', async () => {
    const run = jest.fn(async () => true);
    confirm(run);
    expect(await answerCard(true, 5000)).toBe('Deleted 1 reminder.');
    expect(run).toHaveBeenCalledTimes(1);
    expect(notices.all).toEqual([]);
    expect(waitingCard(5000)).toBeNull();
    expect(await answerCard(true, 5000)).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('no takes the card away and nothing runs', async () => {
    const run = jest.fn(async () => true);
    confirm(run);
    expect(await answerCard(false, 5000)).toMatch(/Cancelled/);
    expect(run).not.toHaveBeenCalled();
    expect(notices.all).toEqual([]);
    expect(waitingCard(5000)).toBeNull();
  });

  it('not before its button works, nor after the card expired, Cancel was tapped or a new chat', async () => {
    const run = jest.fn(async () => true);
    confirm(run);
    expect(await answerCard(true, 1100)).toMatch(/Tap/);
    expect(run).not.toHaveBeenCalled();
    expect(waitingCard(1000 + 3 * 60_000)).toBeNull();
    confirm(run, 10_000);
    notices.dismiss(card().key);
    expect(waitingCard(11_000)).toBeNull();
    confirm(run, 20_000);
    forgetChatCards();
    expect(waitingCard(21_000)).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });
});
