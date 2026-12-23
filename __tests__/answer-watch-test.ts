/**
 * No answer sits on one line with no sign of life (answer-watch.ts): a slow step counts its
 * seconds, and nothing new for STALL_MS (no step, no words) means the chat stops waiting.
 */
import {
  AnswerWatch,
  endsWithin,
  progressLine,
  SHOW_SECONDS_AFTER_MS,
  STALL_MS,
  STALLED_PHOTO_TEXT,
  STOP_WAIT_MS,
  WIND_DOWN_MS,
  woundDown,
} from '@/features/ask/answer-watch';

test('a slow step shows its seconds; a quick one stays plain', () => {
  expect(progressLine('Looking at the picture…', 2_900)).toBe('Looking at the picture…');
  expect(progressLine('Looking at the picture…', 23_400)).toBe('Looking at the picture · 23 s');
  expect(progressLine('', 60_000)).toBe('');
});

test('each new step starts its own count', () => {
  const w = new AnswerWatch(0);
  w.step('Loading the model…', 0);
  expect(w.line(30_000)).toBe('Loading the model · 30 s');
  w.step('Looking at the picture…', 30_000);
  expect(w.line(30_000 + SHOW_SECONDS_AFTER_MS - 1)).toBe('Looking at the picture…');
  expect(w.line(42_000)).toBe('Looking at the picture · 12 s');
});

test('stalled only after STALL_MS with no step and no words', () => {
  const w = new AnswerWatch(0);
  w.step('Looking at the picture…', 0);
  expect(w.stalled(STALL_MS - 1)).toBe(false);
  expect(w.stalled(STALL_MS)).toBe(true);
  // Words (or a new step) keep it alive.
  w.alive(STALL_MS);
  expect(w.stalled(STALL_MS + 1_000)).toBe(false);
  w.step('Writing…', 2 * STALL_MS - 1);
  expect(w.stalled(2 * STALL_MS)).toBe(false);
  // A finished answer never stalls.
  w.finish();
  expect(w.stalled(10 * STALL_MS)).toBe(false);
});

test('the photo timeout says what happened in plain words', () => {
  expect(STALL_MS).toBeLessThanOrEqual(120_000);
  expect(STALLED_PHOTO_TEXT).toMatch(/took too long/);
  expect(STALLED_PHOTO_TEXT).toMatch(/try again/i);
});

test('the passes a question stops are waited on only so long (phone, vc17)', async () => {
  jest.useFakeTimers();
  try {
    const never = new Promise(() => {});
    const waited = endsWithin(never, STOP_WAIT_MS);
    jest.advanceTimersByTime(STOP_WAIT_MS);
    await expect(waited).resolves.toBe(false);
    await expect(endsWithin(Promise.resolve(), STOP_WAIT_MS)).resolves.toBe(true);
    await expect(endsWithin(Promise.reject(new Error('x')), STOP_WAIT_MS)).resolves.toBe(true);
  } finally {
    jest.useRealTimers();
  }
});

test("a card waiting for the user's tap is not a stall; the clock starts again after it", () => {
  const w = new AnswerWatch(0);
  w.step('Thinking…', 0);
  // The card is up for longer than STALL_MS: never stalled meanwhile.
  expect(w.stalled(STALL_MS - 1, true)).toBe(false);
  expect(w.stalled(STALL_MS * 2, true)).toBe(false);
  // Answered at STALL_MS * 2: the full STALL_MS runs from there.
  expect(w.stalled(STALL_MS * 3 - 1)).toBe(false);
  expect(w.stalled(STALL_MS * 3)).toBe(true);
});

test('Thinking shows no number for 3 s, then "Thinking · 7 s"', () => {
  expect(progressLine('Thinking…', 2_999)).toBe('Thinking…');
  expect(progressLine('Thinking…', 7_400)).toBe('Thinking · 7 s');
});

test('the model at work counts as something happening: the clock runs from its last sign', () => {
  const w = new AnswerWatch(0);
  w.step('Getting ready, about 20 s…', 0);
  // Still reading its prompts in after two minutes (emulator, 23 Dec: 99 s for the first).
  expect(w.stalled(STALL_MS + 5_000, false, STALL_MS + 5_000)).toBe(false);
  // Read in, then nothing at all: given up on STALL_MS after that.
  expect(w.stalled(2 * STALL_MS + 4_999, false, STALL_MS + 5_000)).toBe(false);
  expect(w.stalled(2 * STALL_MS + 5_000, false, STALL_MS + 5_000)).toBe(true);
});

test('an answer given up on is waited out while the model still works, not for ever', async () => {
  jest.useFakeTimers();
  try {
    let life = Date.now();
    let over: boolean | null = null;
    void woundDown(new Promise(() => {}), () => life).then((x) => (over = x));
    // The read it waits behind goes on: so does the wait.
    for (let i = 0; i < 90; i++) {
      life = Date.now();
      await jest.advanceTimersByTimeAsync(1000);
    }
    expect(over).toBeNull();
    // Then no sign of anything.
    await jest.advanceTimersByTimeAsync(WIND_DOWN_MS + 2000);
    expect(over).toBe(false);
    await expect(woundDown(Promise.resolve(), () => life)).resolves.toBe(true);
    await expect(woundDown(Promise.reject(new Error('x')), () => life)).resolves.toBe(true);
  } finally {
    jest.useRealTimers();
  }
});
