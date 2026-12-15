import {
  dropLeadWords,
  ENTRY_FRAGMENT_GAP_MS,
  ENTRY_GIVE_UP_MS,
  ENTRY_MAX_MS,
  ENTRY_PAUSE_MS,
  entryHeardNext,
  entryListenStep,
  entryUtterance,
  type EntryHeard,
} from '@/features/ask/entry-listen-logic';

const start: EntryHeard = { startedAt: 0, firstWordAt: null, lastWordAt: null, text: '' };
const step = (h: EntryHeard, now: number) => entryListenStep({ heard: h, now, engaged: false });

// Pixel 5, 15 Dec: "Yeah." heard at once, the question spoken 3 s after the key.
describe('a real question after a stray leading fragment', () => {
  test('the fragment does not end the listening before the person speaks', () => {
    let h = entryHeardNext(start, 'Yeah.', 500);
    for (let now = 500; now < 3000; now += 250) expect(step(h, now)).toBe('wait');
  });

  test('the later utterance supersedes the fragment and is sent after the pause', () => {
    let h = entryHeardNext(start, 'Yeah.', 500);
    h = entryHeardNext(h, 'Yeah. what is', 3200);
    h = entryHeardNext(h, 'Yeah. what is the weather today', 4200);
    expect(h.leadWords).toBe(1);
    expect(entryUtterance(h)).toBe('what is the weather today');
    expect(step(h, 4200 + ENTRY_PAUSE_MS - 1)).toBe('wait');
    expect(step(h, 4200 + ENTRY_PAUSE_MS)).toBe('send');
    expect(dropLeadWords('Yeah. what is the weather today', h.leadWords ?? 0)).toBe(
      'what is the weather today',
    );
  });

  test('two stray fragments in a row (Yeah. Okay.) are still not an utterance', () => {
    let h = entryHeardNext(start, 'Yeah.', 500);
    h = entryHeardNext(h, 'Yeah. Okay.', 2000);
    expect(h.leadWords).toBe(1);
    expect(step(h, 2000 + ENTRY_PAUSE_MS)).toBe('wait');
    h = entryHeardNext(h, 'Yeah. Okay. what is the weather', 3500);
    expect(h.leadWords).toBe(2);
    expect(step(h, 3500 + ENTRY_PAUSE_MS)).toBe('send');
  });

  test('speech that follows within the gap is one utterance with the word before it', () => {
    let h = entryHeardNext(start, 'so', 500);
    h = entryHeardNext(h, 'so what is the weather', 500 + ENTRY_FRAGMENT_GAP_MS - 1);
    expect(h.leadWords).toBe(0);
  });

  test('speech in progress keeps the window open', () => {
    let h = entryHeardNext(start, 'what is the weather', 500);
    for (let now = 500; now < 5000; now += 500) {
      h = entryHeardNext(h, `what is the weather ${now}`, now);
      expect(step(h, now + 100)).toBe('wait');
    }
  });
});

describe('ending', () => {
  test('only a stray fragment: kept in the field after the give-up time, not sent', () => {
    const h = entryHeardNext(start, 'Yeah.', 500);
    expect(step(h, 500 + ENTRY_GIVE_UP_MS)).toBe('keep');
  });
  test('nothing heard drops', () => expect(step(start, ENTRY_GIVE_UP_MS)).toBe('drop'));
  test('hard cap', () => {
    const h = entryHeardNext(start, 'Yeah.', ENTRY_MAX_MS - 100);
    expect(step(h, ENTRY_MAX_MS)).toBe('keep');
  });
});
