import {
  ambientText,
  changePoints,
  frameSpacing,
  gapFor,
  nextChecks,
  spoken,
  stretches,
  watchEvents,
  watchTransition,
  type AmbientFacts,
  type Verdicts,
} from '@/memory/ambient-logic';
import { scan, type ScanDeps } from '@/memory/ambient-scan';

const S = 1000;
const at = (n: number) => Date.UTC(2026, 11, 9, 8, 0, 0) + n * S;

describe('frame spacing and gap', () => {
  it('is the median difference', () => {
    expect(frameSpacing([0, 15, 30, 45, 200].map((x) => x * S))).toBe(15 * S);
    expect(frameSpacing([5])).toBe(0);
  });
  it('is three spacings, never under 20 s', () => {
    expect(gapFor(15 * S)).toBe(45 * S);
    expect(gapFor(2 * S)).toBe(20 * S);
  });
});

describe('stretches', () => {
  it('joins yes frames within the gap and sums first to last plus a spacing', () => {
    const r = stretches([0, 15, 30, 300, 315].map(at), 15 * S);
    expect(r.map((x) => [x.n, x.ms])).toEqual([
      [3, 45 * S],
      [2, 30 * S],
    ]);
  });
  it('a single frame is one spacing; none is empty', () => {
    expect(stretches([at(100)], 15 * S)[0].ms).toBe(15 * S);
    expect(stretches([], 15 * S)).toEqual([]);
  });
  it('splits at a gap over the threshold, not at one equal to it', () => {
    expect(stretches([0, 45].map(at), 15 * S)).toHaveLength(1);
    expect(stretches([0, 46].map(at), 15 * S)).toHaveLength(2);
  });
  it('ignores order and repeats', () => {
    expect(stretches([30, 0, 15, 15].map(at), 15 * S)).toHaveLength(1);
  });
});

describe('nextChecks (edge walking)', () => {
  const frames = Array.from({ length: 10 }, (_, i) => ({ id: i, at: at(i * 15) }));
  it('asks the frames just outside each stretch', () => {
    const v: Verdicts = new Map([
      [3, true],
      [4, true],
    ]);
    expect(nextChecks(frames, v, 15 * S).sort()).toEqual([2, 5]);
  });
  it('stops at a no and at the ends', () => {
    const v: Verdicts = new Map([
      [0, true],
      [1, false],
    ]);
    expect(nextChecks(frames, v, 15 * S)).toEqual([]);
  });
  it('does not ask frames between two yes frames of one stretch', () => {
    const v: Verdicts = new Map([
      [2, true],
      [4, true],
    ]);
    expect(nextChecks(frames, v, 15 * S).sort()).toEqual([1, 5]);
  });
});

describe('changePoints', () => {
  const still = [1, 0, 0];
  const other = [0, 1, 0];
  it('finds the frames where the view jumped', () => {
    const vs = [still, still, still, still, other, other, other, still, still];
    const frames = vs.map((v, i) => ({
      id: i,
      at: at(i * 15),
      v: v.map((x, k) => x + k * 1e-3 * (i % 2)),
    }));
    expect(changePoints(frames).map((c) => c.at)).toEqual([at(60), at(105)]);
  });
  it('is empty when nothing changes or there are too few frames', () => {
    const f = Array.from({ length: 6 }, (_, i) => ({ id: i, at: at(i), v: still }));
    expect(changePoints(f)).toEqual([]);
    expect(changePoints(f.slice(0, 3))).toEqual([]);
  });
});

describe('watch events', () => {
  it('arrives and leaves', () => {
    const series = [false, true, true, false, true].map((yes, i) => ({ at: at(i), yes }));
    expect(watchEvents(series).map((e) => e.kind)).toEqual(['arrived', 'left', 'arrived']);
  });
  it('transition', () => {
    expect(watchTransition(false, true)).toBe('arrived');
    expect(watchTransition(true, false)).toBe('left');
    expect(watchTransition(true, true)).toBeNull();
  });
});

describe('text', () => {
  const base: AmbientFacts = {
    measure: 'duration',
    thing: 'the dog',
    range: 'today',
    stretches: stretches([0, 15, 30].map(at), 15 * S),
    kept: 40,
    looked: 9,
    spacingMs: 15 * S,
    cutShort: false,
    lastFrameAt: at(600),
    changes: [],
  };
  it('speaks durations', () => {
    expect(spoken(45 * S)).toBe('45 s');
    expect(spoken(72 * 60 * S)).toBe('1 h 12 min');
    expect(spoken(35 * 60 * S)).toBe('35 min');
  });
  it('duration says total, stretches, what was looked at', () => {
    const t = ambientText(base);
    expect(t).toMatch(/The dog was seen today for 45 s in 1 stretch/);
    expect(t).toMatch(/9 of 40/);
  });
  it('says at least when stopped early', () => {
    expect(ambientText({ ...base, cutShort: true })).toMatch(/at least 45 s/);
  });
  it('says plainly when nothing was kept or found', () => {
    expect(ambientText({ ...base, kept: 0, stretches: [] })).toMatch(/kept no frames/);
    expect(ambientText({ ...base, stretches: [] })).toMatch(/did not find the dog/);
  });
  it('counts appearances', () => {
    const s = stretches([0, 300, 600].map(at), 15 * S);
    expect(ambientText({ ...base, measure: 'times', stretches: s })).toMatch(/appeared 3 times/);
  });
  it('state: still there or last seen', () => {
    expect(ambientText({ ...base, measure: 'state', lastFrameAt: at(30) })).toMatch(
      /at the last frame/,
    );
    expect(ambientText({ ...base, measure: 'state' })).toMatch(/last seen at/);
  });
  it('changes', () => {
    expect(ambientText({ ...base, measure: 'changes', kept: 2 })).toMatch(/too few/);
    expect(
      ambientText({
        ...base,
        measure: 'changes',
        changes: [{ at: at(60), prevAt: at(45), score: 0.5 }],
      }),
    ).toMatch(/changed 1 time/);
  });
});

describe('scan', () => {
  // A dog in the garden for frames 10 to 29 and 60 to 64 of 100 frames, one every 15 s.
  const t0 = Date.UTC(2026, 11, 9, 8, 0, 0);
  const frames = Array.from({ length: 100 }, (_, i) => ({
    id: i,
    at: t0 + i * 15 * S,
    path: `/f${i}.jpg`,
  }));
  const inDog = (i: number) => (i >= 10 && i < 30) || (i >= 60 && i < 65);
  const mk = () => {
    const asked: number[] = [];
    const deps: ScanDeps = {
      frames: async () => frames,
      nearest: async () => [frames.map((f) => ({ ...f, sim: inDog(f.id) ? 0.9 : 0.1, text: '' }))],
      look: async (p) => {
        const i = Number(/f(\d+)/.exec(p)![1]);
        asked.push(i);
        return inDog(i) ? 'Yes' : 'No';
      },
      now: () => t0,
    };
    return { deps, asked };
  };
  const win = { from: t0, to: t0 + 100 * 15 * S };
  it('finds both stretches and their length with far fewer looks than frames', async () => {
    const { deps, asked } = mk();
    const r = await scan({ measure: 'duration', thing: 'the dog', range: 'today', win }, deps);
    expect(r.stretches.map((s) => s.ms)).toEqual([20 * 15 * S, 5 * 15 * S]);
    expect(r.stretches[0].ms).toBe(20 * 15 * S);
    expect(r.first!.id).toBe(10);
    expect(r.last!.id).toBe(64);
    expect(asked.length).toBeLessThan(40);
    expect(r.cutShort).toBe(false);
  });
  it('says at least when the look budget ends mid-stretch', async () => {
    const { deps } = mk();
    const r = await scan(
      { measure: 'duration', thing: 'the dog', range: 'today', win },
      deps,
      undefined,
      4,
    );
    expect(r.cutShort).toBe(true);
    expect(r.text).toMatch(/at least/);
  });
  it('looks at every frame of a short range', async () => {
    const { deps, asked } = mk();
    deps.frames = async () => frames.slice(0, 30);
    await scan({ measure: 'times', thing: 'the dog', range: '', win }, deps);
    expect(asked).toHaveLength(30);
  });
  it('reports progress', async () => {
    const { deps } = mk();
    const seen: number[] = [];
    await scan({ measure: 'duration', thing: 'the dog', range: '', win }, deps, (n) =>
      seen.push(n),
    );
    expect(seen[seen.length - 1]).toBe(seen.length);
  });
});
