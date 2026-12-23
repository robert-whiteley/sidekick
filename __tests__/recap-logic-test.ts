import { NOT_DONE_TEXTS } from '@/engine/approvals';
import {
  askedNotDone,
  defaultRecapSpan,
  didLines,
  findStretch,
  RECAP_BUDGET,
  recapPrompt,
  relatedIds,
  spanLabel,
  withoutTimeWords,
} from '@/memory/recap-logic';

const NOW = new Date(2026, 10, 25, 15, 0); // Wednesday
const t = NOW.getTime();
const MIN = 60_000;

test('topics leave out time words and empty words', () => {
  expect(withoutTimeWords('the budget in the last 2 hours')).toBe('the budget');
  expect(withoutTimeWords('what did I see 5 minutes ago')).toBe('what did I see');
});

test('stretch: related moments joined across small gaps, ends at a long one', () => {
  const at = (minAgo: number, related = true) => ({ at: t - minAgo * MIN, related });
  const items = [at(0), at(20), at(25, false), at(50), at(200), at(210)];
  expect(findStretch(items, { gapMs: 45 * MIN, maxMs: 12 * 60 * MIN })).toEqual({
    from: t - 50 * MIN,
    to: t,
  });
  // Capped by the longest look-back.
  expect(findStretch(items, { gapMs: 999 * MIN, maxMs: 100 * MIN })!.from).toBe(t - 50 * MIN);
  expect(findStretch([at(5, false)], { gapMs: MIN, maxMs: MIN })).toBeNull();
});

test('related moments: close to the best match', () => {
  const ids = relatedIds(
    new Map([
      [1, 0.2],
      [2, 0.35],
      [3, 0.5],
      [4, 0.9],
    ]),
  );
  expect([...ids].sort()).toEqual([1, 2]);
  expect(relatedIds(new Map([[1, 0.8]])).size).toBe(0);
});

test('prompt: notes first, lines spread over the span, within budget', () => {
  const span = { from: t - 60 * MIN, to: t };
  expect(recapPrompt('today', null, span, [], [])).toBeNull();
  const lines = Array.from({ length: 2000 }, (_, i) => ({
    at: span.from + i * 1000,
    who: 'Me',
    text: `line ${i} ${'x'.repeat(100)}`,
  }));
  const p = recapPrompt(
    'today',
    'budget',
    span,
    [{ at: t - 30 * MIN, text: 'Conversation with Sam\nBudget agreed' }],
    lines,
    {
      places: ['Leeds, GB'],
    },
  )!;
  expect(p.indexOf('Budget agreed')).toBeLessThan(p.indexOf('line 0'));
  expect(p).toContain('Places: Leeds, GB');
  expect(p).toContain('line 1999'); // the end, not just the start
  expect(p.length).toBeLessThan(RECAP_BUDGET + 600);
  expect(p).toContain('Recap today about budget');
});

test('span labels', () => {
  expect(spanLabel(new Date(2026, 10, 25, 14, 10).getTime(), t, t)).toBe('since 14:10');
  expect(
    spanLabel(new Date(2026, 10, 24, 9, 0).getTime(), new Date(2026, 10, 24, 11, 0).getTime(), t),
  ).toBe('on Tuesday, 09:00–11:00');
});

describe('recap pictures (live-video plan 2.3 #27)', () => {
  const { recapPictures, sceneLines, RECAP_PICTURES } = jest.requireActual('@/memory/recap-logic');
  const scene = (min: number, caption: string | null, keyPath: string | null = `k${min}.jpg`) => ({
    startAt: t - min * MIN,
    endAt: t - min * MIN + 10 * MIN,
    place: 'Kitchen',
    caption,
    keyPath,
    keyAt: keyPath ? t - min * MIN + MIN : null,
  });

  test('scene key frames first, captioned ones before the rest, oldest first', () => {
    const pics = recapPictures(
      [scene(300, null), scene(200, 'making tea'), scene(100, 'reading')],
      [{ at: t - 50 * MIN, path: 'f.jpg' }],
      2,
    );
    expect(pics.map((p: { path: string }) => p.path)).toEqual(['k200.jpg', 'k100.jpg']);
  });

  test('topped up with stored frames, at most the limit, never the same picture twice', () => {
    const frames = Array.from({ length: 40 }, (_, i) => ({ at: t - i * MIN, path: `f${i}.jpg` }));
    const pics = recapPictures([scene(100, 'reading')], [...frames, { at: 0, path: 'k100.jpg' }]);
    expect(pics).toHaveLength(RECAP_PICTURES);
    expect(new Set(pics.map((p: { path: string }) => p.path)).size).toBe(RECAP_PICTURES);
    expect(pics.map((p: { at: number }) => p.at)).toEqual(
      [...pics.map((p: { at: number }) => p.at)].sort((a, b) => a - b),
    );
    // A scene whose picture was deleted gives none; no frames, no pictures.
    expect(recapPictures([scene(10, 'x', null)], [])).toEqual([]);
  });

  test('scene lines carry the time span, place and caption, and go into the prompt', () => {
    const lines = sceneLines([scene(100, 'reading'), scene(200, null)]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^\[\d\d:\d\d–\d\d:\d\d\] Kitchen$/);
    expect(lines[1]).toMatch(/Kitchen: reading$/);
    const p = recapPrompt('today', null, { from: t - DAY_MS, to: t }, [], [], { scenes: lines })!;
    expect(p).toContain('Scenes: ');
    expect(p).toContain('Kitchen: reading');
  });
});
const DAY_MS = 86_400_000;

describe('the span of a recap that named none (blind round f-016)', () => {
  const now = new Date(2026, 11, 14, 0, 20).getTime();
  const midnight = new Date(2026, 11, 14).getTime();
  const sat = new Date(2026, 11, 12, 21, 40).getTime();

  test('today when something was kept today, or nothing earlier is known', () => {
    expect(defaultRecapSpan(now, false, sat)).toEqual({ from: midnight, to: now, label: 'today' });
    expect(defaultRecapSpan(now, true, null)).toEqual({ from: midnight, to: now, label: 'today' });
  });

  test('a quiet today reaches back to the day of the last thing kept', () => {
    const span = defaultRecapSpan(now, true, sat);
    expect(span.from).toBe(new Date(2026, 11, 12).getTime());
    expect(span.to).toBe(now);
    expect(span.label).toBe('since Saturday 12 Dec');
  });

  test('the range is never empty or backwards', () => {
    for (const last of [null, sat, now - 1]) {
      const s = defaultRecapSpan(now, true, last);
      expect(s.from).toBeLessThan(s.to);
    }
  });
});

describe('what a recap says was done comes from the app’s record (emulator, 23 Dec)', () => {
  const span = { from: t - DAY_MS, to: t };
  test('an exchange whose card was cancelled, never answered, or whose draft did not go is left out', () => {
    for (const a of NOT_DONE_TEXTS)
      expect(askedNotDone({ text: `Q: Rappelle-moi le pain\nA: ${a}` }, NOT_DONE_TEXTS)).toBe(true);
    const draft = (status: string) => JSON.stringify({ draft: { status } });
    const text = 'Q: Text Jo\nA: Your message to Jo';
    expect(askedNotDone({ text, shown: draft('cancelled') }, NOT_DONE_TEXTS)).toBe(true);
    expect(askedNotDone({ text, shown: draft('open') }, NOT_DONE_TEXTS)).toBe(true);
    expect(askedNotDone({ text, shown: draft('sent') }, NOT_DONE_TEXTS)).toBe(false);
    expect(askedNotDone({ text, shown: null }, NOT_DONE_TEXTS)).toBe(false);
    expect(askedNotDone({ text, shown: 'not json' }, NOT_DONE_TEXTS)).toBe(false);
  });

  test('the record: what was carried out, oldest first, no approvals or permissions', () => {
    const row = (at: number, tool: string, kind: string, item: string, status: string) => ({ at, tool, kind, app: 'Sidekick', item, status }); // prettier-ignore
    expect(
      didLines([
        row(3, 'message', 'message', 'Jo: hi', 'waiting'),
        row(2, 'reminder', 'reminder', 'buy bread', 'done'),
        row(1, 'approval', 'reminder', 'Add a reminder', 'done'),
        row(1, 'reminder', 'reminder', 'feed the cat', 'cancelled'),
        row(1, 'permission', 'permission', 'Contacts', 'done'),
      ]),
    ).toEqual(['reminder (Sidekick): buy bread', 'message (Sidekick): Jo: hi (waiting to go)']);
  });

  test('an empty record is said beside something to tell, and is nothing to tell by itself', () => {
    const line = [{ at: t - MIN, who: 'Me', text: 'The fence is painted.' }];
    expect(recapPrompt('today', null, span, [], line, { did: [] })).toContain(
      '(the whole record): nothing',
    );
    expect(recapPrompt('today', null, span, [], [], { did: [] })).toBeNull();
    expect(recapPrompt('today', null, span, [], [], { did: ['alarm (Clock): 7:00'] })).toContain(
      'alarm (Clock): 7:00',
    );
    expect(recapPrompt('today', null, span, [], line)).not.toContain('record');
  });
});
