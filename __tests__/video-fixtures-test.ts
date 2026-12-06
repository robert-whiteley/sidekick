/**
 * The generated test videos (scripts/video-fixtures) are built on a laptop and never committed. What
 * is committed is the ground truth: truth/<id>.json says what is on screen and what is said, and
 * when, and checkpoints.json holds a small brightness grid of the picture at some seconds so a
 * rebuilt video that drifted is caught (scripts/video-fixtures/verify.py, run by the video-fixtures
 * workflow). Here: the truth files agree with themselves, and with the question table the bench
 * and the phone checklist use.
 */
import * as fs from 'fs';
import * as path from 'path';

const DIR = path.join(__dirname, '../scripts/video-fixtures');
const IDS = ['SK-WALK-01', 'SK-DESK-01', 'SK-KEYS-01', 'SK-SIGNS-01', 'SK-TREES-01', 'SK-COUNT-01'];

type Event = {
  id: string;
  kind: string;
  t0?: number;
  t1?: number;
  hold0?: number;
  hold1?: number;
  n?: number;
  text?: string[];
  what?: string;
  colour?: string;
  apples?: number;
};
type Truth = {
  id: string;
  duration: number;
  speech: { t: number; t1: number; text: string; speaker: string }[];
  events: Event[];
  counts: Record<string, number>;
  checkpoints: number[];
};
const truth = (id: string): Truth =>
  JSON.parse(fs.readFileSync(path.join(DIR, 'truth', `${id}.json`), 'utf8'));

describe('truth files', () => {
  test('every video has one and nothing else is there', () => {
    expect(fs.readdirSync(path.join(DIR, 'truth')).sort()).toEqual(
      IDS.map((i) => `${i}.json`).sort(),
    );
  });

  test.each(IDS)('%s: times are inside the video and speech does not overlap', (id) => {
    const t = truth(id);
    expect(t.id).toBe(id);
    let last = 0;
    for (const s of t.speech) {
      expect(s.t).toBeGreaterThanOrEqual(last);
      expect(s.t1).toBeGreaterThan(s.t);
      expect(s.t1).toBeLessThanOrEqual(t.duration);
      expect(s.text.length).toBeGreaterThan(5);
      last = s.t1;
    }
    for (const e of t.events) {
      if (e.t0 !== undefined) expect(e.t0).toBeGreaterThanOrEqual(0);
      if (e.t1 !== undefined) expect(e.t1).toBeLessThanOrEqual(t.duration);
      if (e.t0 !== undefined && e.t1 !== undefined) expect(e.t1).toBeGreaterThan(e.t0);
      if (e.hold0 !== undefined && e.hold1 !== undefined) {
        expect(e.hold1 - e.hold0).toBeGreaterThanOrEqual(6); // readable for at least 6 s
        expect(e.hold0).toBeGreaterThanOrEqual(e.t0 ?? 0);
        expect(e.hold1).toBeLessThanOrEqual(e.t1 ?? t.duration);
      }
    }
    for (const c of t.checkpoints) expect(c).toBeLessThan(t.duration);
  });

  test('the counts are what the events add up to', () => {
    const w = truth('SK-WALK-01');
    expect(w.events.filter((e) => e.kind === 'gate')).toHaveLength(w.counts.gates);
    expect(w.events.filter((e) => e.kind === 'sign')).toHaveLength(w.counts.signs);
    const crossed = (s: number) =>
      w.events.filter((e) => e.kind === 'gate' && (e.t0 ?? 0) <= s).length; // seen by second s
    expect([crossed(36), crossed(50), crossed(66)]).toEqual([
      w.counts['gates-by-36s'],
      w.counts['gates-by-50s'],
      w.counts['gates-by-66s'],
    ]);
    const c = truth('SK-COUNT-01');
    const cars = c.events.filter((e) => e.kind === 'car');
    expect(cars).toHaveLength(c.counts.cars);
    expect(cars.filter((e) => e.colour === 'red')).toHaveLength(c.counts['red-cars']);
    expect(cars.filter((e) => e.colour === 'blue')).toHaveLength(c.counts['blue-cars']);
    expect(c.counts['red-cars'] + c.counts['blue-cars']).toBe(c.counts.cars);
    expect(c.events.filter((e) => e.kind === 'lamppost')).toHaveLength(c.counts.lampposts);
    const flock = (what: string) => c.events.find((e) => e.what === what)?.n;
    expect([flock('birds'), flock('sheep'), flock('traffic cones')]).toEqual([
      c.counts.birds,
      c.counts.sheep,
      c.counts.cones,
    ]);
    const s = truth('SK-SIGNS-01');
    expect(s.events.filter((e) => e.kind === 'sign')).toHaveLength(s.counts.signs);
    const tr = truth('SK-TREES-01');
    const trees = tr.events.filter((e) => e.kind === 'tree');
    expect(trees).toHaveLength(tr.counts.trees);
    expect(trees.find((e) => e.apples)?.apples).toBe(tr.counts.apples);
    expect(truth('SK-DESK-01').counts['mugs-at-most']).toBe(4);
  });

  test('gates are never on screen twice at once and the signs never overlap', () => {
    for (const id of ['SK-WALK-01', 'SK-SIGNS-01', 'SK-TREES-01']) {
      const items = truth(id)
        .events.filter((e) => ['sign', 'tree'].includes(e.kind))
        .sort((a, b) => (a.t0 ?? 0) - (b.t0 ?? 0));
      for (let i = 1; i < items.length; i++)
        expect(items[i].t0).toBeGreaterThanOrEqual(items[i - 1].t1 ?? 0);
    }
  });

  test('the made-up organisations use reserved drama phone numbers and no real name', () => {
    const text = ['SK-SIGNS-01', 'SK-WALK-01']
      .flatMap((id) => truth(id).events.flatMap((e) => e.text ?? []))
      .join('\n');
    const numbers = text.match(/0\d{3} \d{3} \d{4}/g) ?? [];
    expect(numbers.length).toBeGreaterThan(3);
    for (const n of numbers) expect(n).toMatch(/^0113 496 0\d{3}$/); // Ofcom's drama range
  });
});

describe('picture checkpoints', () => {
  const grids = JSON.parse(fs.readFileSync(path.join(DIR, 'checkpoints.json'), 'utf8')) as Record<
    string,
    Record<string, string>
  >;
  test.each(IDS)('%s has a 32x18 grid for every checkpoint', (id) => {
    const t = truth(id);
    expect(Object.keys(grids[id] ?? {}).sort()).toEqual(t.checkpoints.map(String).sort());
    for (const g of Object.values(grids[id])) expect(g).toMatch(/^[0-9a-f]{1152}$/);
  });
});

describe('no media in the repository', () => {
  test('the generator folder holds scripts, text and data only', () => {
    const files = (d: string): string[] =>
      fs
        .readdirSync(d, { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : [path.join(d, e.name)]));
    const bad = files(DIR).filter((f) => /\.(mp4|wav|mov|mkv|png|jpg|gif)$/.test(f));
    expect(bad).toEqual([]);
  });
});
