/** Writes docs/research/expected-behaviours.md from the scenarios (EXPECT_DOC=1). */
import { writeFileSync } from 'fs';

import { expectedDoc } from '../answers/expect-doc-logic';

test('expected-behaviours.md', () => {
  if (process.env.EXPECT_DOC) writeFileSync('docs/research/expected-behaviours.md', expectedDoc());
  expect(expectedDoc().length).toBeGreaterThan(1000);
});
