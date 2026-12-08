import { captionsContext } from '@/engine/captions-logic';
import { decidePrompt } from '@/engine/decide-logic';
import { VIEW_CHARS, viewLine } from '@/memory/photo-text';

test('the camera view line is empty with no text and cut when long', () => {
  expect(viewLine(null)).toBe('');
  expect(viewLine('  ')).toBe('');
  expect(viewLine('Password: kelp-7731')).toContain('"Password: kelp-7731"');
  expect(viewLine('x'.repeat(1000)).length).toBeLessThan(VIEW_CHARS + 200);
});

test('the sorter is told what the camera shows only with the camera on', () => {
  const view = viewLine('Platform 7');
  expect(
    decidePrompt(
      'Which platform?',
      undefined,
      false,
      false,
      false,
      [],
      true,
      undefined,
      false,
      view,
    ),
  ).toContain('Platform 7');
  expect(
    decidePrompt(
      'Which platform?',
      undefined,
      false,
      false,
      false,
      [],
      false,
      undefined,
      false,
      view,
    ),
  ).not.toContain('Platform 7');
});

test('recent captions go to the sorter; old ones and none do not', () => {
  const now = 10_000_000;
  expect(captionsContext('Hello there', now - 1000, true, now)).toContain('are open');
  expect(captionsContext('Hello there', now - 60_000, false, now)).toContain('were just open');
  expect(captionsContext('Hello there', now - 3_600_000, false, now)).toBe('');
  expect(captionsContext('', now, true, now)).toBe('');
  const p = decidePrompt(
    'What did I just hear?',
    undefined,
    false,
    false,
    false,
    [],
    false,
    undefined,
    false,
    '',
    'CTX\n',
  );
  expect(p.startsWith('CTX\nRequest')).toBe(true);
});
