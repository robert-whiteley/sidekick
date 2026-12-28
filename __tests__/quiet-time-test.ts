import {
  noteQuestion,
  QUIET_ALONE_MS,
  QUIET_MS,
  quietNow,
  watchQuestions,
} from '@/engine/quiet-time';

afterEach(() => watchQuestions(() => false));

it('slow work waits for a quiet spell after the last question, and after the app is opened', () => {
  noteQuestion(1_000);
  expect(quietNow(1_000 + QUIET_MS - 1)).toBe(false);
  expect(quietNow(1_000 + QUIET_MS)).toBe(true);
  expect(quietNow(1_000 + QUIET_MS, QUIET_ALONE_MS)).toBe(false);
});

it('while a question is typed, answered or read out there is none, and the spell starts after it', () => {
  noteQuestion(0);
  let near = true;
  watchQuestions(() => near);
  expect(quietNow(5 * QUIET_MS)).toBe(false);
  near = false;
  expect(quietNow(5 * QUIET_MS + 1)).toBe(false);
  expect(quietNow(6 * QUIET_MS)).toBe(true);
});
