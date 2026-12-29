/**
 * Every fixed side prompt of the app by name ("care-logic:CRISIS": its file and constant without
 * _SYSTEM), written to CHECK_NAMES as {system prompt: id}. replay.ts then counts each check's passes
 * and can leave one out by its id (CHECKS_OFF): bench only, nothing in src/ knows of it.
 */
import { readdirSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@op-engineering/op-sqlite', () => ({}));
jest.mock('expo-router', () => ({}));
jest.mock('expo-speech', () => ({}));

test('check names', () => {
  const names: Record<string, string> = {};
  for (const dir of ['engine', 'web', 'memory', 'integrations'])
    for (const f of readdirSync(join('src', dir)).filter((n) => n.endsWith('.ts'))) {
      const file = join('src', dir, f);
      if (!/export const [A-Z_]*SYSTEM\b/.test(readFileSync(file, 'utf8'))) continue;
      const mod = jest.requireActual<Record<string, unknown>>(join(process.cwd(), file));
      for (const [k, v] of Object.entries(mod))
        if (/SYSTEM$/.test(k) && typeof v === 'string')
          names[v] ??= `${f.replace(/\.ts$/, '')}:${k.replace(/_?SYSTEM$/, '')}`;
    }
  expect(Object.keys(names).length).toBeGreaterThan(50);
  writeFileSync(process.env.CHECK_NAMES ?? 'check-names.json', JSON.stringify(names, null, 1));
});
