import {
  ENTRY_GIVE_UP_MS,
  ENTRY_PAUSE_MS,
  entryListenStep,
  isRealUtterance,
  type EntryHeard,
} from '@/features/ask/entry-listen-logic';
import { readFileSync } from 'fs';
import { join } from 'path';

const heard = (text: string, first: number | null, last: number | null): EntryHeard => ({
  startedAt: 0,
  firstWordAt: first,
  lastWordAt: last,
  text,
});

describe('isRealUtterance', () => {
  test('two words are speech', () =>
    expect(isRealUtterance(heard('what time', 500, 900))).toBe(true));
  test('a short blip that appeared once is noise', () => {
    expect(isRealUtterance(heard('the', 800, 800))).toBe(false);
    expect(isRealUtterance(heard('uh', 800, 1500))).toBe(false);
  });
  test('a longer word that held on is speech', () =>
    expect(isRealUtterance(heard('weather', 500, 1100))).toBe(true));
  test('a longer word seen only once is not', () =>
    expect(isRealUtterance(heard('weather', 500, 500))).toBe(false));
  test('nothing is not', () => expect(isRealUtterance(heard('  ', null, null))).toBe(false));
});

describe('entryListenStep', () => {
  test('a stray one-word fragment is never sent, only kept in the field', () => {
    const h = heard('the', 1000, 1000);
    expect(entryListenStep({ heard: h, now: 1000 + 200, engaged: false })).toBe('wait');
    // The window stays open (the person may start a few seconds after the key).
    expect(entryListenStep({ heard: h, now: 1000 + ENTRY_PAUSE_MS, engaged: false })).toBe('wait');
    expect(entryListenStep({ heard: h, now: 1000 + ENTRY_GIVE_UP_MS, engaged: false })).toBe(
      'keep',
    );
  });
  test('a real utterance is sent only after the end-of-speech pause', () => {
    const h = heard('what is the weather', 500, 2500);
    expect(entryListenStep({ heard: h, now: 2600, engaged: false })).toBe('wait');
    expect(entryListenStep({ heard: h, now: 2500 + ENTRY_PAUSE_MS, engaged: false })).toBe('send');
  });
  test('silence ends quietly with nothing sent', () => {
    const h = heard('', null, null);
    expect(entryListenStep({ heard: h, now: ENTRY_GIVE_UP_MS - 1, engaged: false })).toBe('wait');
    expect(entryListenStep({ heard: h, now: ENTRY_GIVE_UP_MS, engaged: false })).toBe('drop');
  });
  test('once the person types or focuses the field, nothing is sent', () => {
    const h = heard('what is the weather', 500, 2500);
    expect(entryListenStep({ heard: h, now: 9999, engaged: true })).toBe('keep');
    expect(entryListenStep({ heard: heard('', null, null), now: 10, engaged: true })).toBe('drop');
  });
});

describe('AskScreen wiring', () => {
  const src = readFileSync(join(__dirname, '../src/features/ask/AskScreen.tsx'), 'utf8');
  test('an entry opens a tentative dictation, not a hands-free send', () => {
    expect(src).toContain("holdStart(true, HANDS_FREE_MAX_MS, true, 'assist-entry')");
  });
  test('typing or focusing the field stops it', () => {
    expect(src).toContain('onFieldFocus={stopEntryListening}');
    expect(src).toMatch(/if \(entryListenRef\.current\) stopEntryListening\(\)/);
  });
});
