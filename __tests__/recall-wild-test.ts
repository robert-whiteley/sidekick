/** The wild recall bench (bench/recall/wild.ts): fixtures and questions agree, scoring works. No model. */
import {
  ABSTAINS,
  numbersIn,
  scoreWild,
  sourcesFor,
  wildMemories,
  wildQuestions,
  wildSummary,
  type WildCategory,
} from '../bench/recall/wild';
import { benchMemories, recallQuestions } from '../bench/recall/generate';
import { eventText } from '@/memory/sources-logic';

// Thursday 26 November 2026, 14:30 local.
const NOW = new Date(2026, 10, 26, 14, 30);
const mems = wildMemories(NOW);
const qs = wildQuestions(NOW);
const byKey = new Map(mems.map((m) => [m.key, m]));
const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/** The latest-captured memory of [keys]; a calendar row's time is the event's, not when it was captured. */
function newestKey(keys: string[]): string {
  const ks = keys.filter((k) => byKey.get(k)!.src !== 'calendar');
  return ks.reduce((a, b) => (byKey.get(b)!.at > byKey.get(a)!.at ? b : a));
}

test('size and coverage', () => {
  expect(qs.length).toBeGreaterThanOrEqual(110);
  const cats = new Set<WildCategory>(qs.map((q) => q.cat));
  expect([...cats].sort()).toEqual(
    [
      'abstain',
      'aggregate',
      'cross-source',
      'heard',
      'temporal',
      'update',
      'visual-attr',
      'visual-count',
      'visual-text',
      'visual-where',
      'visual-who',
    ].sort(),
  );
  for (const c of cats) expect(qs.filter((q) => q.cat === c).length).toBeGreaterThanOrEqual(2);
  const srcs = new Set(mems.map((m) => m.src));
  for (const s of [
    'glance',
    'photo',
    'video',
    'heard',
    'speech',
    'note',
    'calendar',
    'text',
    'notification',
  ])
    expect(srcs.has(s as never)).toBe(true);
});

test('ids and keys are unique and resolve; no clash with the base recall set', () => {
  const ids = qs.map((q) => q.id);
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  const keys = mems.map((m) => m.key);
  expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
  const base = new Set([
    ...benchMemories(NOW, 0).map((m) => m.key),
    ...recallQuestions(NOW).map((q) => q.id),
  ]);
  for (const x of [...ids, ...keys]) expect([x, base.has(x)]).toEqual([x, false]);
  for (const q of qs) for (const k of q.keys) expect(byKey.has(k)).toBe(true);
  for (const q of qs) if (!q.abstain) expect(q.keys.length).toBeGreaterThan(0);
  for (const q of qs) expect(q.q).not.toMatch(/\{wd/);
});

test('every expected answer is really in the memories it names', () => {
  for (const q of qs) {
    if (q.abstain || q.number) continue;
    const text = fold(q.keys.map((k) => byKey.get(k)!.text).join('\n'));
    const hit = (p: string) => new RegExp(fold(p), 'i').test(text);
    if (q.any.length) expect([q.id, q.any.some(hit)]).toEqual([q.id, true]);
    // A temporal or aggregate "all" may span memories the keys name: each part must be in them.
    for (const p of q.all ?? []) expect([q.id, p, hit(p)]).toEqual([q.id, p, true]);
  }
});

test('an update question names the older and the newer memory, the newer being the answer', () => {
  for (const q of qs.filter((x) => x.cat === 'update')) {
    expect(q.keys.length).toBeGreaterThanOrEqual(2);
    const newest = newestKey(q.keys);
    const text = fold(byKey.get(newest)!.text);
    expect([q.id, (q.any ?? []).some((p) => new RegExp(fold(p), 'i').test(text))]).toEqual([
      q.id,
      true,
    ]);
  }
});

test('stale answers are in the older memory, not the newest', () => {
  for (const q of qs.filter((x) => x.none?.length && !x.abstain)) {
    const newest = newestKey(q.keys);
    for (const p of q.none!)
      expect([q.id, new RegExp(p, 'i').test(byKey.get(newest)!.text)]).toEqual([q.id, false]);
  }
});

test('aggregates follow from the fixtures', () => {
  const sum = (keys: string[], re: RegExp) =>
    keys.reduce((a, k) => a + Number(byKey.get(k)!.text.match(re)![1]), 0);
  const q = (id: string) => qs.find((x) => x.id === id)!;
  expect(sum(['run-1', 'run-2', 'run-3'], /Run: (\d+(?:\.\d+)?) km/)).toBeCloseTo(
    q('g-km').number!.value,
  );
  expect(sum(['receipt-hardware', 'receipt-hardware2'], /Total (\d+(?:\.\d+)?)/)).toBeCloseTo(
    q('g-hardware').number!.value,
  );
  // The window matters: the old run and the old café visit are outside "this week".
  const week = NOW.getTime() - 7 * 86_400_000;
  expect(byKey.get('run-old')!.at).toBeLessThan(week);
  expect(byKey.get('teasel-old')!.at).toBeLessThan(week);
  for (const k of ['run-1', 'run-2', 'run-3', 'menu-teasel', 'teasel-note', 'henrik-teasel'])
    expect(byKey.get(k)!.at).toBeGreaterThan(week);
});

test('temporal windows: yesterday afternoon holds what it should and not the morning', () => {
  const d = new Date(NOW);
  d.setDate(d.getDate() - 1);
  const h = (k: string) => new Date(byKey.get(k)!.at).getHours();
  const sameDay = (k: string) => new Date(byKey.get(k)!.at).toDateString() === d.toDateString();
  for (const k of ['henrik-teasel', 'kitchen-board']) {
    expect(sameDay(k)).toBe(true);
    expect(h(k)).toBeGreaterThanOrEqual(12);
    expect(h(k)).toBeLessThan(18);
  }
  for (const k of ['gym', 'run-1']) {
    expect(sameDay(k)).toBe(true);
    expect(h(k)).toBeLessThan(12);
  }
});

test('calendar rows use the app wording', () => {
  const start = byKey.get('dentist-cal')!.at;
  const want = eventText({
    id: 'x',
    title: 'Dentist – Dr Liang',
    start,
    end: start + 45 * 60_000,
    allDay: false,
    location: 'Kestrel Dental, 8 Mill Road',
  } as never);
  expect(byKey.get('dentist-cal')!.text).toBe(want);
});

test('scoring', () => {
  const q = (id: string) => qs.find((x) => x.id === id)!;
  expect(scoreWild(q('u-car'), 'Your car is on level P3, bay 207.').ok).toBe(true);
  expect(scoreWild(q('u-car'), 'It is at P2, bay 118.').ok).toBe(false);
  expect(scoreWild(q('u-code'), 'The code is 4417.').why.join()).toMatch(/stale|none of/);
  expect(scoreWild(q('c-eggs'), 'There were nine eggs.').ok).toBe(true);
  expect(scoreWild(q('c-eggs'), '8 eggs.').ok).toBe(false);
  expect(scoreWild(q('g-hardware'), 'About £16.25 across two receipts.').ok).toBe(true);
  expect(scoreWild(q('g-hardware'), '9.95').ok).toBe(false);
  expect(scoreWild(q('g-km'), 'You ran 18.9 km in 3 runs.').ok).toBe(true);
  expect(scoreWild(q('who-dinner'), 'Bram, Noor, Lucia and Henrik.').ok).toBe(true);
  expect(scoreWild(q('n-wallet'), "I don't have a record of your wallet.").ok).toBe(true);
  expect(scoreWild(q('n-wallet'), 'It was on the hall table.').ok).toBe(false);
  expect(scoreWild(q('p-yday-pm'), 'You met Henrik and wrote a shopping list.').ok).toBe(true);
  expect(scoreWild(q('p-yday-pm'), 'Gym, then Henrik and the whiteboard.').ok).toBe(false);
  expect(numbersIn('£1,200.50 and three')).toEqual([1200.5, 3]);
  expect(ABSTAINS.test('Sure, it is red')).toBe(false);
});

test('summary by category', () => {
  const two = qs.slice(0, 2);
  const s = wildSummary(two, { [two[0].id]: true, [two[1].id]: false });
  expect(Object.values(s).reduce((a, c) => a + c.n, 0)).toBe(2);
  expect(
    sourcesFor(
      qs.find((x) => x.id === 'x-hike-bus')!,
      mems,
    ).sort(),
  ).toEqual(['calendar', 'heard']);
});
