import { readFileSync } from 'fs';

import { expectedDoc } from '../bench/answers/expect-doc-logic';
import { SCENARIOS } from '../bench/answers/expect-scenarios';

describe('expectations matrix', () => {
  it('has at least 120 scenarios, each id once', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(120);
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
  });

  it('every group has scenarios that run on the model', () => {
    const groups = new Set(SCENARIOS.filter((s) => s.how === 'expect').map((s) => s.group));
    expect(groups.size).toBe(12);
  });

  it('docs/research/expected-behaviours.md is the generated one', () => {
    // Regenerate: EXPECT_DOC=1 npx jest --testMatch '<rootDir>/bench/llm/expect-doc.ts'
    expect(readFileSync('docs/research/expected-behaviours.md', 'utf8')).toBe(expectedDoc());
  });
});
