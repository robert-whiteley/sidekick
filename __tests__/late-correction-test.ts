import { LateCorrections } from '@/engine/late-correction';

const LINE = 'Correction: not done.';
const BEFORE = 'About the answer before:';

test('a correction of an answer already spoken is spoken', () => {
  const said: string[] = [];
  new LateCorrections().add(LINE, {
    of: 'a1',
    heard: true,
    busy: false,
    say: (x) => said.push(x),
  });
  expect(said).toEqual([LINE]);
});

test('an answer nobody heard is put right on the screen only', () => {
  const said: string[] = [];
  const late = new LateCorrections();
  late.add(LINE, { of: 'a1', heard: false, busy: false, say: (x) => said.push(x) });
  expect(said).toEqual([]);
  expect(late.take(BEFORE)).toBeNull();
});

test('while an answer is being given it waits for its end, once, and says which one it is about', () => {
  const say = jest.fn();
  const late = new LateCorrections();
  late.add(LINE, { of: 'a1', heard: true, busy: true, say });
  expect(say).not.toHaveBeenCalled();
  expect(late.withOwed('It is noon.', 'a2', BEFORE)).toBe(`It is noon.\n\n${BEFORE} ${LINE}`);
  expect(late.withOwed('Next.', 'a3', BEFORE)).toBe('Next.');
  late.add(LINE, { of: 'a4', heard: true, busy: true, say });
  expect(late.withOwed('Done.', 'a4', BEFORE)).toBe(`Done.\n\n${LINE}`);
  late.add(LINE, { of: 'a5', heard: true, busy: true, say });
  expect(late.take(BEFORE)).toBe(`${BEFORE} ${LINE}`);
  expect(late.take(BEFORE)).toBeNull();
});

test('one that comes after the next answer was given says first which answer it is about', () => {
  const say = jest.fn();
  new LateCorrections().add(LINE, { of: 'a1', heard: true, busy: false, say, before: BEFORE });
  expect(say.mock.calls).toEqual([[`${BEFORE} ${LINE}`]]);
});
