/**
 * An answer that says the app has no pictures while it has some is told apart from any other
 * (sight-claim.ts). The words here are made up.
 */
import { DENY_SYSTEM, deniesSight, denyPrompt } from '@/engine/sight-claim';

test('only a clear yes counts; a check that fails or cannot tell adds nothing', async () => {
  const said = (r: string) => deniesSight('I cannot see that.', async () => r);
  expect(await said('A')).toBe(true);
  expect(await said('B')).toBe(false);
  expect(await said('')).toBe(false);
  expect(await deniesSight('x', () => Promise.reject(new Error('stopped')))).toBe(false);
});

test('the reply alone is read, cut when long', async () => {
  const ask = jest.fn(async (..._a: [string, string, number]) => 'B');
  await deniesSight('w'.repeat(2000), ask);
  expect(ask.mock.calls[0][1]).toBe(DENY_SYSTEM);
  expect(denyPrompt('w'.repeat(2000)).length).toBeLessThan(450);
});
