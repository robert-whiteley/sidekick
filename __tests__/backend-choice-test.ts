import {
  choiceFrom,
  orderBySaved,
  parseChoice,
  pickFastest,
  typicalMs,
} from '../src/engine/backend-choice';
import type { LlmCandidate, LlmStats } from '../modules/sidekick-native';

const stats = (read: number, write: number): LlmStats => ({
  ttftMs: 0,
  prefillTokens: 100,
  prefillTokensPerSec: read,
  decodeTokens: 20,
  decodeTokensPerSec: write,
  totalMs: 0,
});
const cpu: LlmCandidate = { modelPath: '/m', backend: 'cpu' };
const gpu: LlmCandidate = { modelPath: '/m', backend: 'gpu' };
const tensor: LlmCandidate = { modelPath: '/t', backend: 'tensor' };

test('a GPU that reads many times faster wins even though it writes slower', () => {
  const best = pickFastest([
    { candidate: gpu, stats: stats(300, 3.6) },
    { candidate: cpu, stats: stats(77, 5.9) },
  ]);
  expect(best?.candidate.backend).toBe('gpu');
});

test('a GPU that reads only a little faster loses to the faster writer', () => {
  const best = pickFastest([
    { candidate: gpu, stats: stats(90, 2.9) },
    { candidate: cpu, stats: stats(77, 5.9) },
  ]);
  expect(best?.candidate.backend).toBe('cpu');
});

test('a much faster accelerator wins', () => {
  const best = pickFastest([
    { candidate: tensor, stats: stats(1500, 30) },
    { candidate: cpu, stats: stats(77, 5.9) },
  ]);
  expect(best?.candidate.backend).toBe('tensor');
});

test('unusable stats are ignored', () => {
  expect(typicalMs(stats(0, 5))).toBe(Infinity);
  expect(pickFastest([{ candidate: gpu, stats: stats(0, 0) }])).toBeNull();
});

test('saved backend goes first, others stay as fallbacks', () => {
  expect(orderBySaved([tensor, gpu, cpu], 'cpu').map((c) => c.backend)).toEqual([
    'cpu',
    'tensor',
    'gpu',
  ]);
  expect(orderBySaved([gpu, cpu], null)).toEqual([gpu, cpu]);
});

describe('the choice kept per phone', () => {
  const results = [
    { candidate: gpu, stats: stats(147, 3.6) },
    { candidate: cpu, stats: stats(77, 5.9) },
  ];
  const best = results[1];

  test('it records the winner with every chip tried, and reads back on the same phone', () => {
    const c = choiceFrom(results, best, 'lito', 1000);
    expect(c.backend).toBe('cpu');
    expect(c.model).toBe('m');
    expect(c.tried).toEqual([
      { backend: 'gpu', read: 147, write: 3.6 },
      { backend: 'cpu', read: 77, write: 5.9 },
    ]);
    expect(parseChoice(JSON.stringify(c), 'lito', [cpu, gpu])?.backend).toBe('cpu');
  });

  test('a record from another chip, another model file, or an old bare name is ignored', () => {
    const c = JSON.stringify(choiceFrom(results, best, 'lito', 1000));
    expect(parseChoice(c, 'tensor', [cpu])).toBeNull();
    expect(parseChoice(c, 'lito', [{ modelPath: '/x/other.litertlm', backend: 'cpu' }])).toBeNull();
    expect(parseChoice('cpu', 'lito', [cpu])).toBeNull();
    expect(parseChoice(null, 'lito', [cpu])).toBeNull();
  });
});
