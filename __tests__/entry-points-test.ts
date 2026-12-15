import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  entryReady,
  isAssistShot,
  parseEntry,
  parseScreenGrab,
  SCREEN_MAX_AGE_MS,
  SCREEN_QUESTION,
  screenNote,
  screenStaysAfter,
  screenQuestion,
} from '@/engine/entry-points';

const SHOT = '/data/user/0/app.ondevice.sidekick/cache/assist/shot-1700000000000.jpg';

describe('parseEntry', () => {
  test('reads the kind and nonce from route params', () => {
    expect(parseEntry({ entry: 'listen', t: '123' })).toEqual({ kind: 'listen', nonce: '123' });
    expect(parseEntry({ entry: ['capture'] })).toEqual({ kind: 'capture', nonce: 'capture' });
  });
  test('ignores missing or unknown kinds', () => {
    expect(parseEntry({})).toBeNull();
    expect(parseEntry({ entry: 'delete-everything' })).toBeNull();
  });
});

describe('the app icon shortcuts (Shortcuts.kt)', () => {
  const kt = readFileSync(
    join(
      __dirname,
      '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine/Shortcuts.kt',
    ),
    'utf8',
  );
  const links = readFileSync(
    join(
      __dirname,
      '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine/EntryLinks.kt',
    ),
    'utf8',
  );
  // AppShortcut("id", "Short", "Long", <entry>): the entry is a literal, OPEN or an EntryLinks name.
  const named = (name: string) => new RegExp(`const val ${name} = "(\\w+)"`).exec(kt + links)?.[1];
  const shortcuts = [...kt.matchAll(/AppShortcut\("(\w+)", "[^"]+", "[^"]+", ([\w."]+)\)/g)].map(
    (m) => ({
      id: m[1],
      entry: m[2].startsWith('"') ? m[2].slice(1, -1) : named(m[2].split('.').pop()!),
    }),
  );
  test('Ask, Mic, Camera and Interpreter come first', () => {
    expect(shortcuts.slice(0, 4).map((s) => s.id)).toEqual(['ask', 'mic', 'camera', 'interpreter']);
  });
  test('each opens an entry the app acts on; Ask only opens the chat', () => {
    expect(shortcuts.map((s) => [s.id, parseEntry({ entry: s.entry })?.kind ?? null])).toEqual([
      ['ask', null],
      ['mic', 'listen'],
      ['camera', 'camera'],
      ['interpreter', 'interpret'],
      ['listen', 'listenmode'],
      ['remember', 'capture'],
    ]);
  });
});

describe('screen grab', () => {
  const now = 1_700_000_000_000;
  const json = (o: object) => JSON.stringify(o);

  test('accepts a fresh grab from our own cache', () => {
    expect(parseScreenGrab(json({ shot: SHOT, text: 'Hi', at: now - 1000 }), now)).toEqual({
      shot: SHOT,
      text: 'Hi',
      at: now - 1000,
    });
  });
  test('keeps text when the screenshot was blocked', () => {
    expect(parseScreenGrab(json({ shot: null, text: 'Bank', at: now }), now)?.shot).toBeNull();
  });
  test('rejects stale, empty, malformed and foreign paths', () => {
    // Still there well after the old two minutes: it can be asked about later.
    expect(parseScreenGrab(json({ shot: SHOT, text: '', at: now - 30 * 60_000 }), now)?.shot).toBe(
      SHOT,
    );
    expect(parseScreenGrab(null, now)).toBeNull();
    expect(parseScreenGrab('{', now)).toBeNull();
    expect(
      parseScreenGrab(json({ shot: SHOT, text: '', at: now - SCREEN_MAX_AGE_MS - 1 }), now),
    ).toBeNull();
    expect(parseScreenGrab(json({ shot: null, text: ' ', at: now }), now)).toBeNull();
    expect(
      parseScreenGrab(json({ shot: '/data/x/files/sidekick.db', text: '', at: now }), now),
    ).toBeNull();
  });
  test('only our assist screenshots count', () => {
    expect(isAssistShot(SHOT)).toBe(true);
    expect(isAssistShot('/data/user/0/x/cache/assist/../files/shot-1.jpg')).toBe(false);
    expect(isAssistShot('/sdcard/shot-1.jpg')).toBe(false);
  });
});

describe('screen prompts', () => {
  test('a screenshot carries the question as is', () => {
    expect(screenQuestion('', { shot: SHOT, text: 'x', at: 0 })).toBe(SCREEN_QUESTION);
  });
  test('without a screenshot the screen text stands in, capped', () => {
    const q = screenQuestion(
      'What is this?',
      { shot: null, text: 'a  b\n'.repeat(1000), at: 0 },
      20,
    );
    expect(q).toBe('What is this?\n\nText on my screen: a b a b a b a b a b');
  });
  test('save note is short and searchable', () => {
    expect(screenNote('  ')).toBeNull();
    expect(screenNote('Flight  BA123\nGate 4')).toBe('Screen: Flight BA123 Gate 4');
    expect(screenNote('x'.repeat(50), 10)).toBe('Screen: xxxxxxxxx…');
  });
});

describe('entryReady', () => {
  test('nothing waits for the model; captures wait for the camera', () => {
    const s = { cameraOn: true, cameraReady: false };
    // Ask by voice from a tile on a cold start: the microphone comes on while the model loads.
    for (const kind of ['listen', 'screen', 'ask', 'look', 'camera', 'listenmode'] as const)
      expect(entryReady(kind, s)).toBe(true);
    expect(entryReady('capture', s)).toBe(false);
    expect(entryReady('capture', { ...s, cameraReady: true })).toBe(true);
    // Camera off: run now so the screen can say why nothing was captured.
    expect(entryReady('capture', { ...s, cameraOn: false })).toBe(true);
  });
});

describe('screenStaysAfter', () => {
  it('spends an answered screen, keeps one that got no answer', () => {
    expect(screenStaysAfter({ answered: true, failed: false })).toBe(false);
    expect(screenStaysAfter({ answered: false, failed: false })).toBe(true);
    expect(screenStaysAfter({ answered: true, failed: true })).toBe(true);
  });
});
