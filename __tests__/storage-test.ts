import {
  addFilmed,
  addSample,
  currentRates,
  DEFAULT_RATES,
  fitChoices,
  largestFitting,
  retentionBytes,
  retentionEstimate,
  type KeepKind,
  filmHoursPerDay,
  dailyRate,
  EMPTY_USAGE,
  forecast,
  type MediaFile,
  planCleanup,
  recommendedKeep,
  recommendedReserve,
  spaceNeeded,
} from '@/engine/storage';

const GB = 1e9;
const DAY = 86_400_000;
const H = 3_600_000;

test('reserve is 5% of the phone, between 2 and 4 GB', () => {
  expect(recommendedReserve(16 * GB)).toBe(2 * GB);
  expect(recommendedReserve(64 * GB)).toBeCloseTo(3.2 * GB);
  expect(recommendedReserve(128 * GB)).toBe(4 * GB);
});

test('keep periods grow with the phone storage', () => {
  expect(recommendedKeep(64 * GB).videoKeepHours).toBe(8);
  expect(recommendedKeep(128 * GB).audioKeepDays).toBe(90);
  expect(recommendedKeep(512 * GB).videoKeepHours).toBe(72);
});

const u = (text: number, video = 0) => ({ ...EMPTY_USAGE, text, video });

test('no rate before a day of history', () => {
  expect(dailyRate([])).toBeNull();
  expect(
    dailyRate([
      { at: 0, usage: u(0) },
      { at: 3 * H, usage: u(1e6) },
    ]),
  ).toBeNull();
});

test('rate counts growth only, not cleanups, and ignores models', () => {
  const s = [
    { at: 0, usage: u(0, 0) },
    { at: DAY, usage: { ...u(10e6, 500e6), models: 4 * GB } },
    { at: 2 * DAY, usage: u(20e6, 100e6) },
  ];
  // text +20 MB, video +500 MB (the drop of 400 MB was a cleanup) over 2 days.
  expect(dailyRate(s)).toBeCloseTo(260e6);
});

test('one sample per day, oldest dropped after the window', () => {
  let s = addSample([], { at: 0, usage: u(1) });
  s = addSample(s, { at: 2 * H, usage: u(2) });
  expect(s).toHaveLength(1);
  expect(s[0].usage.text).toBe(2);
  s = addSample(s, { at: 61 * DAY, usage: u(3) });
  expect(s).toHaveLength(1);
});

test('forecast: unknown until a day of use, warns only when it will run out soon', () => {
  expect(forecast(50 * GB, 2 * GB, null)).toEqual({
    status: 'unknown',
    text: 'Forecast available after 1 day of use',
  });
  const ok = forecast(50 * GB, 2 * GB, 100e6);
  expect(ok.status).toBe('ok');
  const soon = forecast(3 * GB, 2 * GB, 100e6);
  expect(soon.status).toBe('soon');
  expect(forecast(1 * GB, 2 * GB, 100e6)).toMatchObject({ status: 'tight', shortBy: 1 * GB });
});

test('cleanup: expired video/audio always; then oldest video, then old stills; never more', () => {
  const now = 100 * DAY;
  const keep = { videoKeepHours: 24, audioKeepDays: 30, stillsKeepDays: 30 };
  const files: MediaFile[] = [
    { path: 'v-old', kind: 'video', at: now - 2 * DAY, bytes: 1 * GB },
    { path: 'v1', kind: 'video', at: now - 5 * H, bytes: 1 * GB },
    { path: 'v2', kind: 'video', at: now - 1 * H, bytes: 1 * GB },
    { path: 'a-old', kind: 'audio', at: now - 40 * DAY, bytes: 10e6 },
    { path: 'a-new', kind: 'audio', at: now - 1 * DAY, bytes: 10e6 },
    { path: 's-old', kind: 'stills', at: now - 40 * DAY, bytes: 5e6 },
    { path: 's-new', kind: 'stills', at: now - 1 * DAY, bytes: 5e6 },
  ];
  const none = planCleanup(files, 0, now, keep);
  expect(none.expired.map((f) => f.path)).toEqual(['v-old', 'a-old']);
  expect(none.forSpace).toEqual([]);
  const some = planCleanup(files, 2 * GB, now, keep);
  expect(some.forSpace.map((f) => f.path)).toEqual(['v1']);
  const all = planCleanup(files, 10 * GB, now, keep);
  expect(all.forSpace.map((f) => f.path)).toEqual(['v1', 'v2', 's-old']);
});

test('audio kept forever when its keep period is 0', () => {
  const r = planCleanup([{ path: 'a', kind: 'audio', at: 0, bytes: 1 }], 0, 1000 * DAY, {
    videoKeepHours: 1,
    audioKeepDays: 0,
    stillsKeepDays: 1,
  });
  expect(r.expired).toEqual([]);
});

test('archives need room to unpack', () => {
  expect(spaceNeeded([{ bytes: 100 }, { bytes: 100, unpackedCheck: 'x' }])).toBe(350);
});

describe('what a keep period costs', () => {
  const rich = { freeAfterReserve: 100 * GB, ownUsage: 0 };

  it('video follows the plan table: days × hours filmed × 0.5 GB', () => {
    const gb = (h: number, rates = DEFAULT_RATES) => retentionBytes('video', h, rates).bytes / GB;
    expect(gb(24)).toBeCloseTo(4); // 1 day at 8 h
    expect(gb(72)).toBeCloseTo(12);
    expect(gb(168)).toBeCloseTo(28); // 7 days
    expect(gb(720)).toBeCloseTo(120);
    // 4 h and 12 h a day (the table's other columns)
    expect(gb(168, { ...DEFAULT_RATES, filmHoursPerDay: 4 })).toBeCloseTo(14);
    expect(gb(168, { ...DEFAULT_RATES, filmHoursPerDay: 12 })).toBeCloseTo(42);
  });

  it('under a day, video is what is filmed in those hours (peak, not the day average)', () => {
    // 2 hours of filming in a row is 1 GB, which the day's average would hide.
    expect(retentionBytes('video', 2).bytes / GB).toBeCloseTo(1);
    expect(retentionBytes('video', 12).bytes / GB).toBeCloseTo(4); // capped by a day's filming
  });

  it('HEVC halves it and 480p is about 0.27 GB an hour', () => {
    const hevc = currentRates({}, 0, 'hevc');
    expect(retentionBytes('video', 168, hevc).bytes / GB).toBeCloseTo(14);
    expect(retentionBytes('video', 24, currentRates({}, 0, '480p')).bytes / GB).toBeCloseTo(2.16);
  });

  it('stills, thumbnails and audio, with forever counted for a year', () => {
    expect(retentionBytes('stills', 30).bytes / 1e6).toBeCloseTo(30 * 8 * 7.5, 0);
    const forever = retentionBytes('stills', 36500);
    expect(forever.perYear).toBe(true);
    expect(forever.bytes / GB).toBeCloseTo(365 * 8 * 7.5e-3, 0);
    expect(retentionBytes('audio', 30).bytes).toBeCloseTo(600e6);
    expect(retentionBytes('audio', 0).perYear).toBe(true);
    expect(retentionBytes('audio', 7).perYear).toBe(false);
  });

  it('thumbnails after the stills are gone are thinned, so they cost less', () => {
    const kept = retentionBytes('thumbs', 365, DEFAULT_RATES, 36500).bytes;
    const thinned = retentionBytes('thumbs', 365, DEFAULT_RATES, 30).bytes;
    expect(thinned).toBeLessThan(kept);
    expect(thinned).toBeGreaterThan(kept * 0.6);
  });

  it('says whether it fits in what is free after the reserve, plus what the kind holds now', () => {
    // 7 days at 8 h a day is 28 GB: not in 13 GB.
    const e = retentionEstimate('video', 168, DEFAULT_RATES, {
      freeAfterReserve: 13 * GB,
      ownUsage: 0,
    });
    expect(e.fits).toBe(false);
    expect(e.text).toBe('≈ 28.0 GB · does not fit (13.0 GB free)');
    const two = retentionEstimate('video', 48, DEFAULT_RATES, {
      freeAfterReserve: 13 * GB,
      ownUsage: 0,
    });
    expect(two.text).toBe('≈ 8.0 GB · fits');
    // The video already on the phone is room for the new choice.
    expect(
      retentionEstimate('video', 168, DEFAULT_RATES, { freeAfterReserve: 0, ownUsage: 30 * GB })
        .fits,
    ).toBe(true);
    expect(retentionEstimate('stills', 36500, DEFAULT_RATES, rich).text).toMatch(/a year · fits$/);
    expect(retentionEstimate('audio', 7, DEFAULT_RATES, rich).text).toBe('≈ 140 MB · fits');
    expect(retentionEstimate('thumbs', 1, DEFAULT_RATES, rich).text).toMatch(/^≈ \d+ MB · fits$/);
  });

  it('with no free space past the reserve nothing but the smallest fits', () => {
    const none = { freeAfterReserve: -2 * GB, ownUsage: 0 };
    expect(largestFitting('video', [2, 6, 12, 24], DEFAULT_RATES, none)).toBe(2);
    expect(retentionEstimate('video', 2, DEFAULT_RATES, none).text).toContain('(0 B free)');
  });

  it('the largest option that fits (forever last)', () => {
    const space = { freeAfterReserve: 13 * GB, ownUsage: 0 };
    expect(largestFitting('video', [2, 6, 12, 24, 48, 72, 168, 720], DEFAULT_RATES, space)).toBe(
      72,
    );
    expect(largestFitting('audio', [7, 30, 90, 365, 0], DEFAULT_RATES, space)).toBe(0);
  });
});

describe('choices together', () => {
  const OPTIONS: Record<KeepKind, number[]> = {
    video: [2, 6, 12, 24, 48, 72, 168, 720],
    stills: [30, 90, 365, 36500],
    thumbs: [30, 90, 365, 36500],
    audio: [7, 30, 90, 365, 0],
  };
  const own = { video: 0, stills: 0, thumbs: 0, audio: 0 };

  it('null when they already fit', () => {
    expect(
      fitChoices(
        { video: 24, stills: 90, thumbs: 90, audio: 30 },
        OPTIONS,
        DEFAULT_RATES,
        50 * GB,
        own,
      ),
    ).toBeNull();
  });

  it('steps the biggest down until they fit', () => {
    const r = fitChoices(
      { video: 720, stills: 36500, thumbs: 36500, audio: 0 },
      OPTIONS,
      DEFAULT_RATES,
      13 * GB,
      own,
    )!;
    const total = (['video', 'stills', 'thumbs', 'audio'] as KeepKind[]).reduce(
      (n, k) => n + retentionBytes(k, r[k], DEFAULT_RATES, r.stills).bytes,
      0,
    );
    expect(total).toBeLessThanOrEqual(13 * GB);
    expect(r.video).toBeLessThan(720);
    // Stepping always takes the biggest first, so video comes down before the small kinds do.
    expect(r.video).toBeLessThanOrEqual(72);
  });

  it('gives the smallest it can when nothing fits', () => {
    const r = fitChoices(
      { video: 720, stills: 36500, thumbs: 36500, audio: 0 },
      OPTIONS,
      DEFAULT_RATES,
      0,
      own,
    )!;
    expect(r).toEqual({ video: 2, stills: 30, thumbs: 30, audio: 7 });
  });
});

describe('hours filmed per day', () => {
  const day = (d: number, h = 12) => new Date(2026, 11, d, h).getTime();

  it('splits a stretch at midnight', () => {
    const log = addFilmed(
      {},
      new Date(2026, 11, 3, 22).getTime(),
      new Date(2026, 11, 4, 2).getTime(),
    );
    expect(Object.values(log).sort()).toEqual([2 * 3_600_000, 2 * 3_600_000]);
  });

  it('is unknown before a whole day has passed, then the average of the days behind', () => {
    let log = addFilmed({}, day(3, 9), day(3, 15)); // 6 h on the 3rd
    expect(filmHoursPerDay(log, day(3, 20))).toBeNull();
    expect(filmHoursPerDay(log, day(4, 8))).toBeCloseTo(6);
    log = addFilmed(log, day(4, 9), day(4, 11)); // 2 h on the 4th
    expect(filmHoursPerDay(log, day(5, 8))).toBeCloseTo(4);
    // A day with no filming counts as zero once there is history.
    expect(filmHoursPerDay(log, day(6, 8))).toBeCloseTo(8 / 3);
  });

  it('forgets days older than two weeks, and averages at most the last 7', () => {
    let log: Record<string, number> = {};
    for (let d = 1; d <= 20; d++) log = addFilmed(log, day(d, 9), day(d, 11));
    expect(Object.keys(log)).toHaveLength(14);
    expect(filmHoursPerDay(log, day(21, 8))).toBeCloseTo(2);
  });

  it("rates use the defaults until measured, then this phone's hours", () => {
    expect(currentRates({}, day(5, 8)).filmHoursPerDay).toBe(8);
    expect(currentRates({}, day(5, 8)).measured).toBe(false);
    const log = addFilmed({}, day(3, 9), day(3, 12));
    const r = currentRates(log, day(4, 8));
    expect(r.filmHoursPerDay).toBeCloseTo(3);
    expect(r.measured).toBe(true);
  });
});
