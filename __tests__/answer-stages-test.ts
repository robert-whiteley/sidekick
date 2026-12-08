import { AnswerStages } from '@/engine/answer-stages';

test('each stage takes the time since the one before; the total runs from the start', () => {
  let t = 1000;
  const s = new AnswerStages(() => t);
  expect(s.text()).toBe('total 0 ms');
  t = 8200;
  s.mark('sorter');
  t = 22300;
  s.mark('args');
  t = 22342;
  s.mark('frames');
  t = 23242;
  s.mark('text read');
  t = 38042;
  s.mark('answer');
  expect(s.text(6100)).toBe(
    'sorter 7200 · args 14100 · frames 42 · text read 900 · answer 14800 (first word 6100) · total 37042 ms',
  );
});
