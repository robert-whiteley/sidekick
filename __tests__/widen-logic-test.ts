import {
  BUDGET,
  dayText,
  leadText,
  mayAsk,
  newBudget,
  parsePlan,
  planPrompt,
  searchWithRetry,
  widerWindows,
  windowWords,
  type SearchFn,
  type SourceName,
} from '@/memory/widen-logic';

const DAY = 86_400_000;
const now = new Date(2026, 11, 8, 15, 0, 0).getTime();
const startOfToday = new Date(2026, 11, 8).getTime();

describe('widerWindows', () => {
  test('today widens to a week, a month, then everything, each reaching further', () => {
    const r = widerWindows({ from: startOfToday, to: startOfToday + DAY }, now);
    expect(r.map((x) => x.label)).toEqual(['the last week', 'the last month', 'everything I have']);
    for (let i = 1; i < r.length; i++) expect(r[i].from).toBeLessThan(r[i - 1].from);
    expect(r[0].to).toBeGreaterThan(now);
    expect(r[2].from).toBe(0);
  });
  test('a few hours widens to a day first', () => {
    const r = widerWindows({ from: now - 3_600_000, to: now }, now);
    expect(r[0].label).toBe('the last day');
    expect(r[0].from).toBe(r[0].to - DAY);
  });
  test('a week-long window skips the week', () => {
    const r = widerWindows({ from: now - 7 * DAY, to: now }, now);
    expect(r.map((x) => x.label)).toEqual(['the last month', 'everything I have']);
  });
  test('no window already looked at everything', () => {
    expect(widerWindows(null, now)).toEqual([]);
  });
  test('an old window widens around itself and up to now', () => {
    const r = widerWindows({ from: now - 40 * DAY, to: now - 39 * DAY }, now);
    expect(r[0].from).toBeLessThanOrEqual(now - 40 * DAY);
    expect(r[0].to).toBeGreaterThan(now - 39 * DAY);
  });
});

test('words for a window and a day', () => {
  expect(windowWords({ from: startOfToday, to: startOfToday + DAY }, now)).toBe('today');
  expect(windowWords({ from: startOfToday - DAY, to: startOfToday }, now)).toBe('yesterday');
  expect(windowWords({ from: now - 5 * DAY, to: now }, now)).toBeNull();
  expect(dayText(new Date(2026, 11, 3).getTime(), now)).toBe('3 Dec');
  expect(dayText(new Date(2025, 11, 3).getTime(), now)).toBe('3 Dec 2025');
});

describe('the budget', () => {
  test('two model calls, and none after five seconds', () => {
    let t = 0;
    const b = newBudget(() => t);
    expect(BUDGET).toEqual({ calls: 2, ms: 5000 });
    expect(mayAsk(b)).toBe(true);
    b.used = 2;
    expect(mayAsk(b)).toBe(false);
    b.used = 1;
    t = 5001;
    expect(mayAsk(b)).toBe(false);
  });
});

describe('the plan the model writes', () => {
  const open: SourceName[] = ['camera', 'gallery'];
  test('a number picks the place, the rest of the line is the words', () => {
    expect(parsePlan('2 railway locomotive', open)).toEqual({
      source: 'gallery',
      query: 'railway locomotive',
    });
    expect(parsePlan('1. young sheep', open)).toEqual({ source: 'camera', query: 'young sheep' });
  });
  test('the last number says it is probably not kept', () => {
    expect(parsePlan('3', open)).toEqual({ source: 'none', query: '' });
    expect(parsePlan('none', open)).toEqual({ source: 'none', query: '' });
  });
  test('the first source is the first option, whatever its name', () => {
    expect(parsePlan('1 x', ['camera', 'gallery'], 'gallery')?.source).toBe('gallery');
    expect(parsePlan('2 x', ['camera', 'gallery'], 'gallery')?.source).toBe('camera');
  });
  test('words alone are the first source with those words; a number out of range is no plan', () => {
    expect(parsePlan('Train picture\nPhoto of a locomotive', open)).toEqual({
      source: 'camera',
      query: 'Train picture',
    });
    expect(parsePlan('9 x', open)).toBeNull();
    expect(parsePlan('Check your recent photos for a picture of your bike.', open)).toBeNull();
    expect(parsePlan('', open)).toBeNull();
  });
  test('quotes and a final stop are trimmed', () => {
    expect(parsePlan('1 "locomotive".', open)?.query).toBe('locomotive');
  });
  test('the prompt lists what was tried and the numbered places, and stays small', () => {
    const p = planPrompt('latest train photo', ['camera for "train"'], open);
    expect(p).toContain('camera for "train"');
    expect(p).toContain('1. what the camera kept, with other words');
    expect(p).toContain("2. the phone's photos");
    expect(p).toContain('3. nowhere');
    expect(p.length).toBeLessThan(700);
  });
});

describe('searchWithRetry', () => {
  type Item = { id: string; at: number };
  const mk =
    (items: Item[], match: (q: string, i: Item) => boolean): SearchFn<Item> =>
    async (q, w) => {
      const hits = items.filter((i) => match(q, i) && (!w || (i.at >= w.from && i.at < w.to)));
      return { items: hits, strong: hits.length > 0 };
    };
  const today = { from: startOfToday, to: startOfToday + DAY };
  const old = { id: 'train-3dec', at: new Date(2026, 11, 3, 10).getTime() };

  test('a match in the first try is returned as it is, with no model call', async () => {
    const plan = jest.fn();
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: today,
      now,
      first: 'camera',
      sources: { camera: mk([{ id: 'a', at: now - 1000 }], () => true) },
      plan,
    });
    expect(r.how).toBeNull();
    expect(r.items[0].id).toBe('a');
    expect(plan).not.toHaveBeenCalled();
  });

  test('nothing today widens in code to the week, with no model call', async () => {
    const plan = jest.fn();
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: today,
      now,
      first: 'camera',
      sources: { camera: mk([old], () => true) },
      plan,
    });
    expect(r.strong).toBe(true);
    expect(r.items[0].id).toBe('train-3dec');
    expect(r.how?.window).toBe('the last week');
    expect(r.calls).toBe(0);
    expect(plan).not.toHaveBeenCalled();
    expect(leadText({ asked: 'today', how: r.how!, at: old.at, now })).toBe(
      'Nothing today; this one is from 3 Dec.',
    );
  });

  test('another way to say it is the model’s call, searched through everything', async () => {
    const plan = jest.fn(async () => '1 locomotive');
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: today,
      now,
      first: 'camera',
      sources: { camera: mk([old], (q) => q === 'locomotive') },
      plan,
    });
    expect(r.items[0].id).toBe('train-3dec');
    expect(r.how?.query).toBe('locomotive');
    expect(r.calls).toBe(1);
    expect(leadText({ asked: 'today', how: r.how!, at: old.at, now })).toContain('"locomotive"');
  });

  test('another source is the model’s call', async () => {
    const plan = jest.fn(async () => '2 train');
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: null,
      now,
      first: 'camera',
      sources: { camera: mk([], () => true), gallery: mk([old], () => true) },
      plan,
    });
    expect(r.how?.source).toBe('gallery');
    expect(leadText({ asked: null, how: r.how!, at: old.at, now })).toContain(
      'Not in what the camera kept',
    );
  });

  test('at most two model calls, and the third try is never made', async () => {
    let n = 0;
    const plan = jest.fn(async () => `1 foo${++n}`);
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: today,
      now,
      first: 'camera',
      sources: { camera: mk([], () => true) },
      plan,
    });
    expect(plan).toHaveBeenCalledTimes(2);
    expect(r.items).toEqual([]);
    expect(r.strong).toBe(false);
  });

  test('the model saying none stops there: nothing is invented', async () => {
    const plan = jest.fn(async () => '3');
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'unicorn',
      win: null,
      now,
      first: 'camera',
      sources: { camera: mk([], () => true), gallery: mk([], () => true) },
      plan,
    });
    expect(plan).toHaveBeenCalledTimes(1);
    expect(r.items).toEqual([]);
  });

  test('a repeated try is not made twice', async () => {
    const search = jest.fn(mk([], () => true));
    const plan = jest.fn(async () => '1 train');
    await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: null,
      now,
      first: 'camera',
      sources: { camera: search },
      plan,
    });
    expect(search).toHaveBeenCalledTimes(1);
  });

  test('ladder off: the first try only (the app as it was)', async () => {
    const plan = jest.fn();
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: today,
      now,
      first: 'camera',
      ladder: false,
      sources: { camera: mk([old], () => true) },
      plan,
    });
    expect(r.items).toEqual([]);
    expect(plan).not.toHaveBeenCalled();
  });

  test('only the nearest: the weak result is kept when nothing better is found', async () => {
    const weak: SearchFn<Item> = async () => ({ items: [old], strong: false });
    const r = await searchWithRetry<Item>({
      question: 'q',
      query: 'train',
      win: today,
      now,
      first: 'camera',
      sources: { camera: weak },
    });
    expect(r.strong).toBe(false);
    expect(r.items).toEqual([old]);
  });
});
