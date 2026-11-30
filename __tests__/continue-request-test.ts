import { notices } from '@/engine/notices';
import {
  beginRequest,
  canContinue,
  continueAfter,
  endRequest,
  forgetChatCards,
  resetContinue,
  setForeground,
  setRerunner,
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
