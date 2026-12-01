import { namesLanguage } from '@/engine/interpreter-logic';
import { PendingQuestions, QUESTION_WINDOW_MS } from '@/engine/pending-question';

const T = 1_000_000;
const language = {
  tool: 'translate',
  args: { talk: true },
  arg: 'to',
  answers: (r: string) => namesLanguage(r),
};

test("a reply to the app's question goes back to its tool with the reply in place", () => {
  // Phone, vc16: "Japanese" after "Which language does the other person speak?" was sorted
  // afresh and went to the text translator.
  const p = new PendingQuestions();
  p.ask(language, T);
  expect(p.waiting(T + 1000)).toBe(true);
  expect(p.take('Japanese', T + 1000)).toEqual({
    tool: 'translate',
    args: { talk: true, to: 'Japanese' },
  });
  // Answered once only.
  expect(p.take('Japanese', T + 2000)).toBeNull();
});

test('a reply that does not answer it drops the question and is sorted as usual', () => {
  const p = new PendingQuestions();
  p.ask(language, T);
  expect(p.take("What's the weather tomorrow?", T + 1000)).toBeNull();
  expect(p.waiting(T + 1000)).toBe(false);
  expect(p.take('Japanese', T + 2000)).toBeNull();
});

test('a bare "no" is not Norwegian', () => {
  const p = new PendingQuestions();
  p.ask(language, T);
  expect(p.take('no', T)).toBeNull();
  p.ask(language, T);
  expect(p.take('Norwegian', T)?.args.to).toBe('Norwegian');
});

test('too late, empty, or cleared: nothing', () => {
  const p = new PendingQuestions();
  p.ask(language, T);
  expect(p.take('Japanese', T + QUESTION_WINDOW_MS + 1)).toBeNull();
  p.ask(language, T);
  expect(p.take('  ', T)).toBeNull();
  p.ask(language, T);
  p.clear();
  expect(p.take('Japanese', T)).toBeNull();
});
