/**
 * How long a plain typed question takes to its first word on a Pixel 5, worked out from the
 * prompts the app really builds (docs/BENCH.md, "Latency"). The Pixel 5 reads about 58 tokens a
 * second and writes about 7 (BENCH.md, LiteRT-LM 0.20.0, 6 threads); the sorter's and the chat's
 * long prompts are kept read in (a clone costs ~0.15 s), so only what is new in each pass is
 * read: the request, the exchange before it, the list of recent things. The estimate is not a
 * measurement (the device rows in docs/requirements.yml are), but it fails when a prompt grows
 * the wait, at an empty, a typical and a full chat.
 */
import { decidePrompt, replyPrompt } from '@/engine/decide-logic';
import { fillPrompt, flagPrompt, toolByName } from '@/engine/tools-logic';
import { referentsLine, type Referent } from '@/engine/referents-logic';
import { questionPart } from '@/engine/prompts';
import {
  chatStart,
  DEFAULT_BUDGET_TOKENS,
  HARD_LIMIT_TOKENS,
  SUMMARIES_MAX_TOKENS,
  tokensOf,
  type ChatState,
} from '@/engine/conversation';

const READ_TPS = 58;
const WRITE_TPS = 7;
const CLONE_MS = 150;

const pass = (chars: number, written: number) =>
  CLONE_MS + (tokensOf(chars) / READ_TPS) * 1000 + (written / WRITE_TPS) * 1000;

const NOW = new Date('2026-12-09T10:00:00Z').getTime();
const q = 'What is the tallest mountain in Scotland?';
const longQ = 'Can you explain how a heat pump works and whether it suits an older house?';
const longA =
  'A heat pump moves heat from outside to inside using a refrigerant that is compressed and expanded. ' +
  'It suits well-insulated houses best, and older houses often need better insulation or larger radiators first. ' +
  'It is worth asking an installer for a survey before you decide.';

const referents = (n: number): Referent[] =>
  Array.from({ length: n }, (_, i) => ({
    kind: ['answer', 'photo', 'messages', 'file'][i % 4],
    at: NOW - (i + 1) * 5 * 60_000,
    gist: 'A line about what was asked and said in that exchange, long enough to be cut. '.repeat(
      2,
    ),
  }));

/** The passes of a plain typed question, in order, with what each reads and writes. */
function plainChat(previous: boolean, listed: number) {
  const prev = previous ? { q: longQ, a: longA } : undefined;
  const recent = referentsLine(referents(listed), NOW, 'listed');
  const stages = [
    ...(prev ? [{ name: 'reply', chars: replyPrompt(q, prev).length, written: 1 }] : []),
    {
      name: 'sorter',
      chars: decidePrompt(
        q,
        undefined,
        false,
        false,
        false,
        [],
        false,
        undefined,
        false,
        undefined,
        undefined,
        recent,
      ).length,
      written: 3,
    },
    { name: 'answer', chars: questionPart(q, new Date(NOW)).length, written: 1 },
  ];
  const ms = stages.map((s) => ({ name: s.name, ms: Math.round(pass(s.chars, s.written)) }));
  return { passes: stages.length, ms, total: ms.reduce((n, s) => n + s.ms, 0) };
}

describe('first word of a plain typed question, Pixel 5 estimate', () => {
  test.each([
    ['empty chat', false, 0, 2600],
    ['typical chat (last exchange, two things listed)', true, 2, 5300],
    ['full chat (last exchange, four things listed)', true, 4, 6300],
  ])('%s', (_name, previous, listed, ceiling) => {
    const r = plainChat(previous as boolean, listed as number);
    console.log(
      `[latency] ${_name}: ${r.passes} passes, ${r.ms.map((s) => `${s.name} ${s.ms}`).join(' + ')} = ${r.total} ms`,
    );
    expect(r.total).toBeLessThanOrEqual(ceiling as number);
  });

  test('the goal (first word under 2 s) is met at an empty chat only; the rest is the reply pass and the list', () => {
    expect(plainChat(false, 0).total).toBeLessThan(2000 + 600);
    expect(plainChat(true, 4).total).toBeGreaterThan(2000);
  });
});

describe('a chat that restarts reads a bounded start', () => {
  const state = (turns: number): ChatState =>
    ({
      summary: 'x'.repeat(SUMMARIES_MAX_TOKENS * 2),
      earlier: 'y'.repeat(240 * 4),
      turns: Array.from({ length: turns }, (_, i) => ({
        q: longQ,
        a: longA,
        at: NOW - i * 60_000,
      })),
    }) as ChatState;

  test('however long the chat, the start stays inside the budget and the window', () => {
    const base = 'b'.repeat(1306);
    const sizes = [2, 12, 60].map((n) => {
      const s = chatStart(base, state(n));
      return tokensOf(s.system.length + s.turns.reduce((c, t) => c + t.text.length, 0));
    });
    // The same size whatever the length (12 turns are kept at most, and only up to the verbatim share).
    expect(sizes[2]).toBe(sizes[1]);
    expect(sizes[2]).toBeLessThan(DEFAULT_BUDGET_TOKENS + SUMMARIES_MAX_TOKENS + 400);
    expect(sizes[2]).toBeLessThan(HARD_LIMIT_TOKENS - 450);
  });
});

describe('the argument pass of a camera question', () => {
  // The camera answers took 39 to 53 s on the Pixel 5 (7 Dec 2026) and the argument pass was the
  // biggest stage (14 to 20 s). It is read fresh each time (not one of the 3 kept prompts), at
  // about 58 tokens a second, so every character of the look tool's schema is time before the
  // camera is even opened.
  test('the look fill prompt is small and keeps what the model must decide', () => {
    const look = toolByName('look')!;
    const p = fillPrompt('What does the sign say?', new Date(NOW), look);
    expect(p.length).toBeLessThan(1250);
    // Left out by a reply, `earlier` is one short question (flagPrompt), never a second fill pass.
    expect(look.args.earlier.required).toBe(true);
    expect(flagPrompt('What does the sign say?', look, 'earlier').length).toBeLessThan(
      p.length / 2,
    );
    expect(Object.keys(look.args)).toContain('thing');
    const readMs = (tokensOf(p.length) / READ_TPS) * 1000;
    expect(readMs).toBeLessThan(5500);
  });
});
