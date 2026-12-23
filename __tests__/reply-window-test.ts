/**
 * The reply window (reply-window.ts, decide.ts): after anything Sidekick answers or shows, the
 * next heard line is taken as said to it with no wake word, and the model says whether it was.
 */
import { decideRequest } from '@/engine/decide';
import {
  decidePrompt,
  heardLine,
  IGNORE_LINE,
  REPLY_IGNORE_LINE,
  sorterSystem,
} from '@/engine/decide-logic';
import { opensReplyWindow, replyWindowLabel } from '@/engine/reply-window';

const mockAsk = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
jest.mock('@/engine/llm', () => ({
  // What the message tells Sidekick to do (act-logic.ts), asked before an answer in words: nothing.
  askLlm: (...a: unknown[]) =>
    (a[3] as { system?: string }).system?.includes('A: it tells the assistant to forget')
      ? Promise.resolve({ text: 'N' })
      : mockAsk(...a),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const base = { android: true, spoken: false, voiced: false, listening: false };

describe('when the app opens the window itself', () => {
  it('opens after something only shown, when it was asked aloud or Listen is on', () => {
    expect(opensReplyWindow({ ...base, voiced: true })).toBe(true);
    expect(opensReplyWindow({ ...base, listening: true })).toBe(true);
  });
  it("leaves it to the voice's end while Sidekick talks", () => {
    expect(opensReplyWindow({ ...base, voiced: true, listening: true, spoken: true })).toBe(false);
  });
  it('never switches the microphone on after a typed request with Listen off', () => {
    expect(opensReplyWindow(base)).toBe(false);
    expect(replyWindowLabel(base)).toBe('not opened (typed, Listen off)');
  });
  it('is Android only', () => {
    expect(opensReplyWindow({ ...base, android: false, voiced: true, listening: true })).toBe(
      false,
    );
  });
  it('labels hold no words of the request', () => {
    for (const s of [base, { ...base, voiced: true }, { ...base, listening: true }])
      expect(replyWindowLabel(s)).toMatch(/^[a-zA-Z ,()]+$/);
  });
});

describe('a line heard in the window with no name', () => {
  const previous = { q: 'What is the weather tomorrow?', a: 'Light rain, 12 degrees.' };
  const e = {
    text: 'x',
    heard: 'Come on, shoes on',
    called: false,
    followUp: true,
    voice: 'owner',
  };

  it('is a heard line of its own kind', () => {
    expect(heardLine(e)).toEqual({ line: 'Come on, shoes on', voice: 'owner', reply: true });
    // Named: the wake-word line, as before, also inside the window.
    expect(heardLine({ ...e, called: true })).toEqual({
      line: 'Come on, shoes on',
      voice: 'owner',
    });
    // Neither named nor in the window (the app took it itself): no heard line.
    expect(heardLine({ ...e, followUp: false })).toBeUndefined();
  });

  it('is offered ignore with its own line, and the kept prompt stays as it was', () => {
    const p = decidePrompt('x', undefined, false, false, false, [], false, heardLine(e));
    expect(p).toContain(REPLY_IGNORE_LINE);
    expect(p).not.toContain(IGNORE_LINE);
    expect(p).toMatch(
      /Request \(heard by the microphone just after your answer, in my voice\): Come on, shoes on$/,
    );
    expect(sorterSystem()).not.toContain('ignore');
    expect(REPLY_IGNORE_LINE.length).toBeLessThanOrEqual(480);
  });

  const run = async (replies: string[]) => {
    mockAsk.mockClear();
    for (const text of replies) mockAsk.mockResolvedValueOnce({ text });
    const r = await decideRequest('Come on, shoes on', { previous, heard: heardLine(e) });
    return { r, prompts: mockAsk.mock.calls.map((c) => c[0] as string) };
  };

  it('called a line of its own by the model, it may be ignored', async () => {
    const { r, prompts } = await run(['B', 'ignore']);
    expect(r.decision).toEqual({ kind: 'ignore' });
    expect(prompts[1]).toContain('ignore: ');
    expect(prompts[1]).not.toContain('Earlier, for context only');
  });

  it('called a reply to the last exchange, it is sorted as any reply: ignore is not offered', async () => {
    const { r, prompts } = await run(['A', 'ignore']);
    expect(r.follow).toBe(true);
    expect(prompts[1]).not.toContain('ignore: ');
    expect(prompts[1]).toContain('Earlier, for context only');
    expect(r.decision).toEqual({ kind: 'answer' });
  });

  it('a new request in the window is still sorted to its tool', async () => {
    const { r } = await run(['B', 'timer']);
    expect(r.decision).toEqual({ kind: 'do', tool: 'timer' });
  });
});
