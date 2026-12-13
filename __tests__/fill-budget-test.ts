/**
 * The argument-fill pass is the biggest stage of a tool request (14 to 20 s in the 7 Dec phone
 * logs): the model reads the tool's prompt (about 58 tokens a second on a Pixel 5) and writes the
 * arguments (about 7 a second). The prompt of every tool, for a request that matches it, stays
 * inside the sizes reached on 13 Dec (docs/BENCH.md, Speed): help and app_setting carried about
 * 180 setting ids (3,500 characters, about 14 s of prompt) and now carry the 20 nearest the request.
 */
import { fillPrompt, TOOLS } from '../src/engine/tools-logic';
import { tokensOf } from '../src/engine/conversation';

const READ_TPS = 58;
const WRITE_TPS = 7;
const CLONE_MS = 150;
const NOW = new Date(2026, 11, 13, 12, 0);

/** Estimated fill pass, Pixel 5: the clone, reading the prompt and writing about 30 tokens. */
const fillMs = (chars: number) =>
  Math.round(CLONE_MS + (tokensOf(chars) / READ_TPS) * 1000 + (30 / WRITE_TPS) * 1000);

describe('fill prompt sizes (characters), matching request', () => {
  test.each([
    ['help', 'what does the app lock do', 1800],
    ['app_setting', 'turn off the vibration when I send a message', 1700],
    ['app_setting', 'delete everything from the last hour', 1700],
  ])('%s: %s', (name, q, max) => {
    const tool = TOOLS.find((t) => t.name === name)!;
    const chars = fillPrompt(q, NOW, tool).length;
    // eslint-disable-next-line no-console
    console.log(`[latency] fill ${name}: ${chars} chars, about ${fillMs(chars)} ms`);
    expect(chars).toBeLessThanOrEqual(max);
  });

  test('no other tool needs more than 1550 characters', () => {
    const big = TOOLS.filter((t) => t.name !== 'help' && t.name !== 'app_setting')
      .map((t) => [t.name, fillPrompt('what is this', NOW, t).length] as const)
      .filter(([, n]) => n > 1550);
    expect(big).toEqual([]);
  });

  test('a fill pass for the longest prompt is under 12 s on a Pixel 5 (it was about 19 s)', () => {
    const worst = Math.max(...TOOLS.map((t) => fillPrompt('turn off vibrate', NOW, t).length));
    expect(fillMs(worst)).toBeLessThan(12000);
  });
});
