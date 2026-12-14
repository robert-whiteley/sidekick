/**
 * An honest limit says what to do next (blind round 14 Dec, f-008): the chat's own prompt tells the
 * model to add a way forward, and the limits written in code carry one. Wording is the model's;
 * these check that the instruction and the pointers are in the prompts and lines that need them.
 */
import { NOTES_MAY_MISS, NOTHING_KEPT, questionPart, systemPrompt } from '@/engine/prompts';
import { RECAP_POINTER } from '@/memory/recap-logic';

test('the chat prompt asks for a way forward with every limit, in both apps', () => {
  for (const os of ['android', 'ios'] as const)
    expect(systemPrompt(os)).toMatch(/cannot do or know something, say so and add a way forward/);
});

test('a limit about what is saved says how to have it saved', () => {
  for (const line of [NOTHING_KEPT, NOTES_MAY_MISS]) expect(line).toMatch(/remember that/);
});

test('a recap with nothing to tell says how to have something next time', () => {
  expect(RECAP_POINTER).toMatch(/Listen/);
  expect(RECAP_POINTER).toMatch(/longer stretch/);
});

test('the question carries the real date it is asked on', () => {
  expect(questionPart('what day is it', new Date(2027, 0, 9, 8, 5))).toContain(
    'Saturday 9 January 2027, 08:05',
  );
});
