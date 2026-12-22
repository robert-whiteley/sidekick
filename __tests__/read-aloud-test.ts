/** Reading a screen aloud with Pause, Back, Skip and Stop. */
import { ReadAloud, type Voice } from '@/engine/read-aloud';
import {
  chunkMs,
  indexAfter,
  readStep,
  startReading,
  textFrom,
  toChunks,
} from '@/engine/read-aloud-logic';

const TEXT = Array.from(
  { length: 12 },
  (_, i) => `This is sentence number ${i + 1} of the page.`,
).join(' ');

describe('chunks', () => {
  it('whole sentences, none far over the limit, nothing lost', () => {
    const c = toChunks(TEXT, 100);
    expect(c.length).toBeGreaterThan(3);
    for (const x of c) expect(x.length).toBeLessThanOrEqual(110);
    expect(c.join(' ')).toBe(TEXT);
  });

  it('a very long sentence is cut at a space', () => {
    const long = 'word '.repeat(200).trim();
    for (const c of toChunks(long, 100)) expect(c.length).toBeLessThanOrEqual(160);
  });

  it('nothing to read is done', () => {
    expect(startReading('   ').status).toBe('done');
  });
});

describe('the position', () => {
  const chunks = ['one two three four five six', 'seven eight nine ten', 'eleven twelve'];
  it('moves on with the time spoken', () => {
    const first = chunkMs(chunks[0]);
    expect(indexAfter(chunks, 0, 0)).toBe(0);
    expect(indexAfter(chunks, 0, first + 10)).toBe(1);
    expect(indexAfter(chunks, 1, 10)).toBe(1);
    expect(indexAfter(chunks, 0, 1e9)).toBe(3);
  });

  it('a slower voice takes longer', () => {
    expect(chunkMs(chunks[0], 0.5)).toBeGreaterThan(chunkMs(chunks[0], 1));
  });
});

describe('the buttons', () => {
  const s0 = { chunks: ['a', 'b', 'c'], index: 0, status: 'playing' as const };
  it('skip goes on, and past the end finishes', () => {
    expect(readStep(s0, 'next', 0).index).toBe(1);
    expect(readStep(s0, 'next', 2)).toMatchObject({ status: 'done', index: 3 });
  });
  it('back goes to the chunk before, not below the first', () => {
    expect(readStep(s0, 'back', 2).index).toBe(1);
    expect(readStep(s0, 'back', 0).index).toBe(0);
  });
  it('pause keeps the place and resume plays on', () => {
    const p = readStep(s0, 'pause', 1);
    expect(p).toMatchObject({ status: 'paused', index: 1 });
    expect(readStep(p, 'resume')).toMatchObject({ status: 'playing', index: 1 });
    expect(textFrom(p)).toBe('b c');
  });
  it('stop ends it', () => {
    expect(readStep(s0, 'stop').status).toBe('done');
  });
});

describe('the reader', () => {
  let t = 0;
  const said: string[] = [];
  let stops = 0;
  const make = (): Voice => ({
    finish: (x) => void said.push(x),
    stop: () => void stops++,
  });
  beforeEach(() => {
    jest.useFakeTimers();
    t = 0;
    said.length = 0;
    stops = 0;
  });
  afterEach(() => jest.useRealTimers());

  const reader = () =>
    new ReadAloud(
      TEXT,
      make,
      () => 1,
      () => t,
    );

  it('speaks everything from the start', () => {
    const r = reader();
    r.start();
    expect(said[0]).toBe(TEXT);
    expect(r.state.status).toBe('playing');
  });

  it('pauses where the time has got to and resumes from that chunk', () => {
    const r = reader();
    r.start();
    t = chunkMs(r.state.chunks[0]) + 50;
    r.pause();
    expect(r.state.status).toBe('paused');
    expect(r.state.index).toBe(1);
    expect(stops).toBeGreaterThan(0);
    r.resume();
    expect(said.at(-1)).toBe(r.state.chunks.slice(1).join(' '));
    expect(r.state.status).toBe('playing');
  });

  it('skips and goes back', () => {
    const r = reader();
    r.start();
    r.next();
    expect(r.state.index).toBe(1);
    expect(said.at(-1)).toBe(r.state.chunks.slice(1).join(' '));
    r.back();
    expect(r.state.index).toBe(0);
  });

  it('finishes by itself after the time it takes, and stop cuts it off', () => {
    const r = reader();
    r.start();
    jest.advanceTimersByTime(10 * 60_000);
    expect(r.state.status).toBe('done');
    const r2 = reader();
    r2.start();
    r2.stop();
    expect(r2.state.status).toBe('done');
  });
});

describe('parts follow the screen', () => {
  it('keeps the screen lines as lines inside a part, and a new block starts a part', () => {
    const screen = 'Inbox\nSettings\nWelcome back. You have 3 new messages.\n\nTerms of use';
    const c = toChunks(screen, 240);
    expect(c).toEqual(['Inbox\nSettings\nWelcome back. You have 3 new messages.', 'Terms of use']);
  });

  it('again starts the same part over', () => {
    const s = startReading(TEXT);
    expect(readStep(s, 'again', 1)).toMatchObject({ status: 'playing', index: 1 });
    expect(readStep({ ...s, status: 'paused', index: 0 }, 'again')).toMatchObject({
      status: 'playing',
      index: 0,
    });
    expect(readStep({ ...s, status: 'done' }, 'again').status).toBe('done');
  });
});
