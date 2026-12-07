import {
  cosineInt8,
  detectorGo,
  embedderFailures,
  pickEmbedder,
  quantiseInt8,
  type EmbedderResult,
} from '../src/memory/frame-spikes-logic';

const good: EmbedderResult = {
  name: 'a',
  fpsCool: 4,
  msP50: 250,
  msP95Hot: 700,
  recallAt5: 0.8,
  baselineRecallAt5: 0.85,
  modelMb: 100,
};

describe('S1 rule', () => {
  it('passes a candidate inside every limit', () => expect(embedderFailures(good)).toEqual([]));
  it('names each failed limit', () => {
    const f = embedderFailures({ ...good, fpsCool: 2, msP50: 400, msP95Hot: 900, recallAt5: 0.5 });
    expect(f).toHaveLength(4);
  });
  it('picks the best recall among passing, smaller on a tie, null when none pass', () => {
    const b = { ...good, name: 'b', recallAt5: 0.82, modelMb: 300 };
    const c = { ...good, name: 'c', recallAt5: 0.82, modelMb: 60 };
    const slow = { ...good, name: 'slow', recallAt5: 0.99, msP50: 900 };
    expect(pickEmbedder([good, b, c, slow])?.name).toBe('c');
    expect(pickEmbedder([slow])).toBeNull();
  });
});

describe('S2 gate', () => {
  it('needs 15 points of gain and at most 3 %/h', () => {
    expect(detectorGo({ accuracyWith: 0.8, accuracyWithout: 0.65, extraBatteryPerHour: 3 })).toBe(
      true,
    );
    expect(detectorGo({ accuracyWith: 0.78, accuracyWithout: 0.65, extraBatteryPerHour: 1 })).toBe(
      false,
    );
    expect(detectorGo({ accuracyWith: 0.9, accuracyWithout: 0.5, extraBatteryPerHour: 4 })).toBe(
      false,
    );
  });
});

describe('int8 vectors', () => {
  it('keeps cosine order', () => {
    const q = quantiseInt8([1, 0, 0.2]);
    expect(cosineInt8(q, quantiseInt8([0.9, 0.1, 0.2]))).toBeGreaterThan(
      cosineInt8(q, quantiseInt8([0, 1, 0])),
    );
    expect(cosineInt8(q, q)).toBeCloseTo(1, 5);
    expect(cosineInt8(q, new Int8Array(3))).toBe(0);
  });
});

test('S2: a battery cost that was never measured never passes the gate', () => {
  const { detectorGo } = jest.requireActual('../src/memory/frame-spikes-logic');
  // The 7 Dec measurement (docs/BENCH.md): 1/3 right with any detector, 0/3 for the app on the
  // emulator (recall not bringing the frames), no Pixel 5 to measure the battery.
  expect(detectorGo({ accuracyWith: 1 / 3, accuracyWithout: 0, extraBatteryPerHour: NaN })).toBe(
    false,
  );
  expect(detectorGo({ accuracyWith: 1 / 3, accuracyWithout: 0, extraBatteryPerHour: 2 })).toBe(
    true,
  );
});
