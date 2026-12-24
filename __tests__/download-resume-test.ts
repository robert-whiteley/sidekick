import { afterSystemDownload, Eta, formatTimeLeft, waitsForNetwork } from '@/engine/downloads';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

test('a finished system download goes straight to the checksum', () => {
  expect(afterSystemDownload('done', 0)).toBe('verify');
});

test('a failed one is resumed a few times, then reported', () => {
  expect(afterSystemDownload('failed', 0)).toBe('resume');
  expect(afterSystemDownload('failed', 2)).toBe('resume');
  expect(afterSystemDownload('failed', 3)).toBe('fail');
});

test('only a download held for a network says it waits, not one queued behind the others', () => {
  expect(waitsForNetwork('paused', 3)).toBe(true); // queued for Wi-Fi
  expect(waitsForNetwork('paused', 2)).toBe(true); // no network
  expect(waitsForNetwork('pending', 0)).toBe(false); // queued behind other files, on Wi-Fi
  expect(waitsForNetwork('paused', 1)).toBe(false); // about to retry
  expect(waitsForNetwork('running', 0)).toBe(false);
});

describe('time left', () => {
  test('unknown until the speed is known, then smoothed', () => {
    const e = new Eta();
    expect(e.update(0, 1000e6, 0)).toBeNull();
    // 10 MB/s for 1 s: 990 MB left -> 99 s.
    expect(e.update(10e6, 1000e6, 1000)).toBeCloseTo(99);
  });

  test('two files reporting a millisecond apart do not make a slow download look fast', () => {
    // 563 MB at 0.4 MB/s, half of it from each of two files: the state seen on 24 Dec 2026.
    const e = new Eta();
    let left: number | null = null;
    for (let s = 0; s <= 280; s++) {
      e.update(s * 0.4e6, 563e6, s * 1000);
      left = e.update(s * 0.4e6 + 0.2e6, 563e6, s * 1000 + 1);
    }
    expect(left! / 60).toBeGreaterThan(17);
    expect(left! / 60).toBeLessThan(21);
    expect(formatTimeLeft(left)).toMatch(/^About (18|19) minutes left$/);
  });

  test('the speed is the recent one, over the whole that is left', () => {
    const e = new Eta();
    let left: number | null = null;
    for (let s = 0; s <= 60; s++) left = e.update(s * 5e6, 600e6, s * 1000);
    expect(left).toBeCloseTo(60);
    // From here 0.5 MB/s: half a minute later only that counts.
    for (let s = 1; s <= 31; s++) left = e.update(300e6 + s * 0.5e6, 600e6, (60 + s) * 1000);
    expect(left).toBeCloseTo((600 - 315.5) / 0.5, 0);
  });

  test('a download with no new bytes for half a minute has stalled, until some come', () => {
    const e = new Eta();
    e.update(0, 100e6, 0);
    e.update(20e6, 100e6, 1000);
    for (let s = 2; s <= 30; s++) e.update(20e6, 100e6, s * 1000);
    expect(e.stalled(30_000)).toBe(false);
    expect(e.update(20e6, 100e6, 32_000)).toBeNull(); // no time left is made up
    expect(e.stalled(32_000)).toBe(true);
    e.update(21e6, 100e6, 33_000);
    expect(e.stalled(33_000)).toBe(false);
  });

  test('a file that starts again, or one found on the phone, does not count as speed', () => {
    const e = new Eta();
    e.update(0, 100e6, 0);
    e.update(50e6, 100e6, 10_000);
    expect(e.update(1e6, 100e6, 11_000)).toBeNull();
    e.reset();
    expect(e.update(80e6, 100e6, 12_000)).toBeNull();
    expect(e.update(81e6, 100e6, 13_000)).toBeCloseTo(19);
  });

  test.each([
    [null, 'Working out time left…'],
    [30, 'Less than a minute left'],
    [60, 'About 1 minute left'],
    [600, 'About 10 minutes left'],
    [5400, 'About 1 h 30 min left'],
  ])('%s s -> %s', (s, text) => expect(formatTimeLeft(s)).toBe(text));
});
