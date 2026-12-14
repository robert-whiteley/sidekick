/** The video bench's scoring and question table (bench/video): no model, no video needed. */
import * as fs from 'fs';
import { execFileSync } from 'child_process';
import * as os from 'os';
import * as path from 'path';

import { PHONE_TESTS, QUESTIONS } from '../bench/video/questions';
import { numbersIn, scoreAnswer, scoreRuns, timesIn } from '../bench/video/score';
import { truth } from '../bench/video/truth';

describe('scoring', () => {
  test('text matches by letters and digits, any case', () => {
    const e = { all: ['8AM - 6PM MON - SAT', 'PERMIT HOLDERS ONLY'] };
    expect(scoreAnswer('It says "Permit holders only", 8am-6pm Mon - Sat.', e).pass).toBe(true);
    expect(scoreAnswer('Permit holders only', e).why).toEqual(['missing 8AM - 6PM MON - SAT']);
  });

  test('numbers in digits or words, the first one counts', () => {
    expect(numbersIn('There are five gates, 3 of them wooden')).toEqual([5, 3]);
    expect(scoreAnswer('About fourteen birds', { number: { value: 14, tol: 0 } }).pass).toBe(true);
    expect(scoreAnswer('13 birds', { number: { value: 14, tol: 2 } }).pass).toBe(true);
    expect(scoreAnswer('9 birds', { number: { value: 14, tol: 2 } }).why[0]).toContain('number 9');
    expect(scoreAnswer('Many birds', { number: { value: 14, tol: 2 } }).why).toEqual(['no number']);
  });

  test('times as mm:ss or seconds', () => {
    expect(timesIn('At 00:38 and 1:06:05 and 12 seconds')).toEqual([38, 3965, 12]);
    expect(scoreAnswer('around 00:41', { time: { value: 38, tol: 5 } }).pass).toBe(true);
    expect(scoreAnswer('around 00:50', { time: { value: 38, tol: 5 } }).pass).toBe(false);
  });

  test('things it must not say, and alternatives', () => {
    const e = { any: [/grass|path/], none: [/\bsign\b/] };
    expect(scoreAnswer('A grass path.', e).pass).toBe(true);
    expect(scoreAnswer('A path with a sign.', e).pass).toBe(false);
    expect(scoreAnswer('A road.', e).why[0]).toContain('none of');
  });

  test('a run set passes by share, also with fewer runs than the table asks', () => {
    const e = { all: ['gate'] };
    const need = { k: 8, of: 10 };
    expect(scoreRuns(['gate', 'gate', 'no', 'gate', 'gate'], e, need).pass).toBe(true); // 4 of 5 = 0.8
    expect(scoreRuns(['gate', 'no', 'no', 'gate', 'gate'], e, need).pass).toBe(false);
    expect(scoreRuns(['gate'], e, need).pass).toBe(true);
    expect(scoreRuns(['no'], e, need).pass).toBe(false);
  });
});

describe('the question table', () => {
  test('ids are unique, videos have truth, frames are inside the video', () => {
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of QUESTIONS) {
      const t = truth(q.video);
      expect(q.frames.length).toBeGreaterThanOrEqual(1);
      expect(q.frames.length).toBeLessThanOrEqual(3);
      for (const f of q.frames) {
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(t.duration);
      }
      expect(q.need.k).toBeLessThanOrEqual(q.need.of);
    }
  });

  test('a text question is given a frame in which that text is readable', () => {
    const visible = (q: (typeof QUESTIONS)[number], id: string) => {
      const e = truth(q.video).events.find((x) => x.id === id)!;
      return q.frames.some((f) => f >= (e.hold0 ?? e.t0!) && f <= (e.hold1 ?? e.t1!));
    };
    const cases: [string, string][] = [
      ['L1', 'sign-1'],
      ['L2', 'sign-3'],
      ['L6', 'sign-2'],
      ['R3', 'sign-3'],
      ['S1', 'sign-1'],
      ['S2', 'sign-2'],
      ['S3', 'sign-3'],
      ['S4', 'sign-4'],
      ['S5', 'sign-5'],
      ['L8', 'sign-6'],
      ['S7', 'sign-7'],
      ['S8', 'sign-8'],
      ['S9', 'sign-8'],
      ['T1', 'tree-1'],
      ['T6', 'tree-6'],
      ['C1', 'tree-6'],
    ];
    for (const [qid, ev] of cases)
      expect(
        visible(
          QUESTIONS.find((q) => q.id === qid)!,
          ev,
        ),
      ).toBe(true);
  });

  test('a perfect answer from the truth passes every sign question', () => {
    for (const q of QUESTIONS.filter((x) => /^S[1-5]$/.test(x.id))) {
      const e = truth(q.video).events.find((x) => x.id === `sign-${q.id.slice(1)}`)!;
      expect(scoreAnswer((e.text ?? []).join('. '), q.expect).pass).toBe(true);
    }
  });

  test('counting questions agree with the counts in the truth files', () => {
    const num = (id: string) => QUESTIONS.find((q) => q.id === id)!.expect.number!.value;
    expect(num('C1')).toBe(truth('SK-TREES-01').counts.apples);
    expect(num('C2')).toBe(truth('SK-DESK-01').counts['mugs-at-most']);
    expect(num('C3')).toBe(truth('SK-COUNT-01').counts.birds);
    expect(num('C4')).toBe(truth('SK-COUNT-01').counts.sheep);
    expect(num('C5')).toBe(truth('SK-COUNT-01').counts.cones);
  });

  test('every phone test is in the checklist, once', () => {
    const doc = fs.readFileSync(path.join(__dirname, '../docs/retest/feat-vid-rig.md'), 'utf8');
    const ids = PHONE_TESTS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(doc).toMatch(new RegExp(`\\*\\*${id}\\*\\*`));
  });
});

describe('the phone result script', () => {
  const script = path.join(__dirname, '../bench/video/phone-results.py');
  const sample = path.join(__dirname, '../bench/video/sample-logcat.txt');
  const run = (...a: string[]) =>
    execFileSync('python3', ['-I', script, sample, ...a], { encoding: 'utf8' });

  test("with --emulator the limits are the emulator's, not the Pixel 5's", () => {
    const out = run('--emulator');
    expect(out).toMatch(/\(emulator limits\)/);
    expect(out).toMatch(/frame embed p95\s+900\s+<= 8000 ms\s+pass/);
    expect(out).toMatch(/replay frame lag max\s+20\s+<= 1000 ms\s+pass/);
  });

  test("replay lag is measured replay by replay, from each replay's own frames", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phone-results-'));
    const log = path.join(dir, 'two.log');
    const start = (t: number, at: number, speed: string) =>
      `${t}.000 I SidekickReplay: [replay] started file=A.mp4 startedAt=${at} durationMs=90000 speed=${speed} loop=true`;
    const frame = (t: number, at: number, v: number) =>
      `${t}.000 I SidekickReplay: [replay] frame at=${at} video=${v}`;
    fs.writeFileSync(
      log,
      [
        start(1000, 1000000, '1.0'),
        frame(1001, 1001000, 1),
        frame(1003, 1003000, 3),
        start(2000, 2000000, '2.0'),
        // The replaced replay's last frame, on its old clock: not this replay's.
        frame(2001, 2001000, 5),
        frame(2001, 2001000, 2),
        frame(2003, 2003000, 6),
      ].join('\n') + '\n',
    );
    const out = execFileSync('python3', ['-I', script, log], { encoding: 'utf8' });
    // With the first replay's speed (or the stray frame) for all of them the error would be seconds.
    expect(out).toMatch(/replay frame lag max\s+0\s/);
    fs.rmSync(dir, { recursive: true });
  });

  test('reads the live-video log lines and checks them against the targets', () => {
    const out = run('--test', 'L1');
    expect(out).toMatch(/frame embed p50\s+260\s+<= 300 ms\s+pass/);
    expect(out).toMatch(/frame embed p95\s+900\s+<= 800 ms\s+FAIL/);
    expect(out).toMatch(/look first word p50\s+6200\s+<= 8000 ms\s+pass/);
    expect(out).toMatch(/look done p50\s+17800\s+<= 22000 ms\s+pass/);
    expect(out).toMatch(/wake frames min\s+3/);
    expect(out).toMatch(/replay frame lag max\s+20\s/);
  });

  test('--since leaves out earlier lines; --csv has one row per measurement', () => {
    expect(run('--since', '1733425130')).not.toContain('frame embed');
    const csv = run('--csv').trim().split('\n');
    expect(csv[0]).toBe('test,metric,value,target,result');
    expect(csv.length).toBeGreaterThan(10);
  });
});
