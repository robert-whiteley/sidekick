/** Writes the compound-task cases' wanted plans to WANTS_OUT (JSON), for firststep.py. No model. */
import { writeFileSync } from 'fs';

import { AGENT_CASES } from './agent-cases';

test('wants', () => {
  writeFileSync(
    process.env.WANTS_OUT ?? 'wants.json',
    JSON.stringify(
      AGENT_CASES.map((c) => ({ id: c.id, plan: c.plan, held: !!c.held, kind: c.kind })),
    ),
  );
});
