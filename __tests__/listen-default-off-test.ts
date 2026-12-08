import { readFileSync } from 'fs';
import { join } from 'path';

const kt = (f: string) =>
  readFileSync(
    join(__dirname, '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine', f),
    'utf8',
  );

test('native Listen state is off when nothing was saved (no read defaults to true)', () => {
  const src = kt('ListenService.kt');
  expect(src).not.toMatch(/PREF_ACTIVE,\s*true/);
  expect(src).toMatch(/PREF_ACTIVE,\s*false/);
});

test('the native mic loop starts in the private mode until settings are pushed', () => {
  const src = kt('MicLoop.kt');
  expect(src).toMatch(/var recordAmbient = false/);
  expect(src).toMatch(/var commandsOnly = true/);
});
