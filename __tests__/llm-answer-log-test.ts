/**
 * The `[hw] llm-answer` line of the Android engine: one per generation, with the time to the first
 * output measured for that generation (the runtime's own figure is kept per conversation and
 * repeated across passes), and the pass it is for.
 */
import * as fs from 'fs';
import * as path from 'path';

const kt = fs.readFileSync(
  path.join(
    __dirname,
    '../modules/sidekick-native/android/src/main/java/dev/sidekick/engine/LlmEngine.kt',
  ),
  'utf8',
);

test('the line names its pass and prints the ttft measured for this generation', () => {
  const line = kt.slice(kt.indexOf('"llm-answer"'), kt.indexOf('"llm-answer"') + 400);
  expect(line).toContain('"pass" to passLabel');
  expect(line).toContain('"ttft" to "${firstTokenMs}ms"');
  expect(kt).not.toContain('timeToFirstTokenInSecond');
  // Reset per generation: declared inside generate(), next to the generation's own start time.
  expect(kt).toMatch(
    /val start = System\.nanoTime\(\)\n\s+var firstTextMs = 0L\n[^]*var firstTokenMs = 0L/,
  );
});

test('the sorter, the argument fill and the answer say which they are', () => {
  const read = (f: string) => fs.readFileSync(path.join(__dirname, '../src/engine', f), 'utf8');
  expect(read('decide.ts')).toContain("pass: 'sorter'");
  expect(read('tools.ts')).toContain("pass: 'arguments'");
  expect(read('assistant.ts')).toContain("pass: 'answer'");
});
