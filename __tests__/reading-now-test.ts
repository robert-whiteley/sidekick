/** Voice control of a reading in parts (reading-now.ts): the reading tool acts on the reader. */
import { ReadAloud, type Voice } from '@/engine/read-aloud';
import {
  NOT_READING,
  PAUSED_READING_MS,
  pauseReading,
  readingDo,
  readingNow,
  setReading,
} from '@/engine/reading-now';
import { offeredNow } from '@/engine/device-tools-logic';
import { TURN_TOOLS } from '@/engine/decide-logic';
import { toolByName } from '@/engine/tools-logic';

const TEXT = Array.from({ length: 20 }, (_, i) => `Line ${i + 1} of the page says something.`).join(
  '\n',
);

let t = 0;
const said: string[] = [];
const voice = (): Voice => ({ finish: (x) => void said.push(x), stop: () => {} });

afterEach(() => setReading(null));

test('with nothing read, the tool says so and is not offered', () => {
  expect(readingNow()).toBe(false);
  expect(readingDo('pause')).toBe(NOT_READING);
  expect(offeredNow('reading', {})).toBe(false);
  expect(offeredNow('reading', { reading: true })).toBe(true);
  expect(TURN_TOOLS.has('reading')).toBe(true);
  expect(toolByName('reading')?.args.do.values).toEqual([
    'pause',
    'resume',
    'next',
    'back',
    'again',
    'stop',
  ]);
});

test('pause, next, back, again and stop by voice move the reader as the buttons do', () => {
  jest.useFakeTimers();
  const r = new ReadAloud(
    TEXT,
    voice,
    () => 1,
    () => t,
  );
  setReading(r);
  r.start();
  expect(r.state.chunks.length).toBeGreaterThan(2);
  expect(readingNow(t)).toBe(true);
  // A question or the microphone pauses it where it is.
  pauseReading();
  expect(r.state).toMatchObject({ status: 'paused', index: 0 });
  expect(readingNow(t)).toBe(true);
  expect(readingDo('next')).toBe('');
  expect(r.state).toMatchObject({ status: 'playing', index: 1 });
  expect(readingDo('again')).toBe('');
  expect(r.state).toMatchObject({ status: 'playing', index: 1 });
  expect(readingDo('back')).toBe('');
  expect(r.state.index).toBe(0);
  expect(readingDo('pause')).toBe('');
  expect(r.state.status).toBe('paused');
  expect(readingDo('resume')).toBe('');
  expect(r.state.status).toBe('playing');
  expect(readingDo('stop')).toBe('');
  expect(r.state.status).toBe('done');
  expect(readingNow(t)).toBe(false);
  jest.useRealTimers();
});

test('a reading left paused is no longer what a message is about, but its buttons still work', () => {
  jest.useFakeTimers();
  const r = new ReadAloud(TEXT, voice);
  setReading(r);
  r.start();
  // While it plays, however long.
  expect(readingNow(Date.now() + 10 * PAUSED_READING_MS)).toBe(true);
  pauseReading();
  const paused = Date.now();
  expect(readingNow(paused + PAUSED_READING_MS)).toBe(true);
  expect(readingNow(paused + PAUSED_READING_MS + 1)).toBe(false);
  // A second pause does not make an old one new, and going on does.
  jest.setSystemTime(paused + PAUSED_READING_MS + 1);
  pauseReading();
  expect(readingNow()).toBe(false);
  r.resume();
  expect(r.state.status).toBe('playing');
  expect(readingNow()).toBe(true);
  jest.useRealTimers();
});
