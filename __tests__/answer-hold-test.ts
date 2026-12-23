import { AnswerHold } from '@/engine/answer-hold';

const go = () => false;

test('no check: nothing is held and the answer stands', async () => {
  const h = new AnswerHold();
  const read = jest.fn(async () => 'x');
  h.add(false, read);
  expect(h.on).toBe(false);
  expect(await h.settle('Said.', go)).toBe('Said.');
  expect(read).not.toHaveBeenCalled();
});

test('each check reads the answer; the first that replaces it ends it', async () => {
  const h = new AnswerHold();
  const last = jest.fn(async () => 'third');
  h.add(true, async () => null);
  h.add(true, async (t) => `not: ${t}`);
  h.add(true, last);
  expect(h.on).toBe(true);
  expect(await h.settle('Said.', go)).toBe('not: Said.');
  expect(last).not.toHaveBeenCalled();
});

test('stopped before or while it was read: nothing of it is shown', async () => {
  const h = new AnswerHold();
  let stop = false;
  h.add(true, async () => {
    stop = true;
    return null;
  });
  expect(await h.settle('Said.', () => stop)).toBe('');
  expect(await h.settle('Said.', () => true)).toBe('');
});
