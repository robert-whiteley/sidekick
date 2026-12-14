import { Notices } from '@/engine/notices';
import { isBarCard } from '@/features/ask/bar-card';
import {
  ASSISTANT_OFFER,
  ASSISTANT_OFFER_BUTTON,
  assistantOfferDue,
  offerAssistant,
} from '@/features/onboarding/assistant-offer';

function phone(isDefault = false) {
  const store = new Map<string, string | null>();
  return {
    kvGet: (k: string) => store.get(k) ?? null,
    kvSet: (k: string, v: string | null) => void store.set(k, v),
    assistantIsDefault: () => isDefault,
    openAssistantSettings: jest.fn(() => true),
  };
}

test('a new Android user is offered it once, as a card with one button and Not now', () => {
  const native = phone();
  const list = new Notices();
  expect(offerAssistant('android', native, list)).toBe(true);
  const card = list.all.find((n) => n.key === ASSISTANT_OFFER);
  expect(card?.kind).toBe('decision');
  expect(card?.text).toContain('Make Sidekick your phone’s assistant');
  expect(card?.actions).toEqual([{ label: ASSISTANT_OFFER_BUTTON, id: 'open' }]);
});

test('the offer stays in the chat: it is never docked over a settings page', () => {
  const list = new Notices();
  offerAssistant('android', phone(), list);
  const card = list.all.find((n) => n.key === ASSISTANT_OFFER)!;
  expect(card.offer).toBe(true);
  expect(isBarCard(card)).toBe(false);
  expect(isBarCard({ ...card, offer: undefined })).toBe(true);
});

test('the button opens the phone’s own screen to choose it, and the card never comes back', () => {
  const native = phone();
  const list = new Notices();
  offerAssistant('android', native, list);
  list.act(ASSISTANT_OFFER, 'open');
  expect(native.openAssistantSettings).toHaveBeenCalledTimes(1);
  expect(list.all).toEqual([]);
  expect(assistantOfferDue('android', native)).toBe(false);
  expect(offerAssistant('android', native, new Notices())).toBe(false);
});

test('dismissed: not shown again; left alone (app closed): shown next time', () => {
  const native = phone();
  const list = new Notices();
  offerAssistant('android', native, list);
  // Still on screen when the app closes: due again.
  expect(assistantOfferDue('android', native)).toBe(true);
  list.dismiss(ASSISTANT_OFFER);
  expect(native.openAssistantSettings).not.toHaveBeenCalled();
  expect(assistantOfferDue('android', native)).toBe(false);
});

test('not offered when Sidekick already is the assistant, on iPhone, or on a build without the role', () => {
  expect(offerAssistant('android', phone(true), new Notices())).toBe(false);
  expect(offerAssistant('ios', phone(), new Notices())).toBe(false);
  const { assistantIsDefault: _none, ...old } = phone();
  expect(offerAssistant('android', old, new Notices())).toBe(false);
});
