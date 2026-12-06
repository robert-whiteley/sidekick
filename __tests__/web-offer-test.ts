/** Lookup off: the browser link only under an answer the model says needed the web. */
import {
  WEB_OFFER_SYSTEM,
  wantsWebOffer,
  webOfferCheckWanted,
  webOfferPrompt,
} from '@/web/lookup-logic';

test('the check sees the question and the answer, clipped', () => {
  const p = webOfferPrompt('When did the bridge open?', "I don't know.");
  expect(p).toContain('Question: When did the bridge open?');
  expect(p).toContain("Answer: I don't know.");
  expect(webOfferPrompt('q', 'a'.repeat(2000)).length).toBeLessThan(700);
});

test("the model's one word decides; anything else is no link", () => {
  expect(wantsWebOffer('WEB')).toBe(true);
  expect(wantsWebOffer(' web.')).toBe(true);
  expect(wantsWebOffer('NO')).toBe(false);
  expect(wantsWebOffer('ME')).toBe(false);
  expect(wantsWebOffer('')).toBe(false);
  expect(wantsWebOffer('website')).toBe(false);
});

test('questions about the user get their own word, ME, which is no link', () => {
  expect(WEB_OFFER_SYSTEM).toMatch(/ME if the question is about the user/);
  expect(webOfferPrompt('What did I do yesterday?', "I don't know.")).toMatch(/NO, ME or WEB:$/);
});

test('no check when the sorter said the answer is in the memories, or the link is shown anyway', () => {
  const base = {
    lookupOn: false,
    lookupWanted: false,
    photo: false,
    queuedOffline: false,
    routine: false,
    stopped: false,
    text: "I don't know.",
  };
  expect(webOfferCheckWanted(base)).toBe(true);
  expect(webOfferCheckWanted({ ...base, memoryWanted: false })).toBe(true);
  expect(webOfferCheckWanted({ ...base, memoryWanted: true })).toBe(false);
  expect(webOfferCheckWanted({ ...base, lookupWanted: true })).toBe(false);
  // With lookup on and no lookup wanted by the sorter, the check runs too: the chat then
  // offers "Look it up online" under an answer that couldn't say.
  expect(webOfferCheckWanted({ ...base, lookupOn: true })).toBe(true);
  expect(webOfferCheckWanted({ ...base, lookupOn: true, lookupWanted: true })).toBe(false);
  expect(webOfferCheckWanted({ ...base, text: ' ' })).toBe(false);
});
