/**
 * The one mapper from an error to words for the owner (friendly-error.ts): whatever the error
 * says, the sentence has no codes, paths, SQL or runtime jargon.
 */
import { friendlyError, friendlyMessage, ANSWER_FAILED_TEXT } from '@/engine/friendly-error';

const LITERT =
  'Status Code: 13. Message: ERROR: [runtime/llm_litert_compiled_model_executor.cc:696]\n' +
  '└ ERROR: [external/litert_tensor_buffer.h:899]';

const withCode = (message: string, code: string) =>
  Object.assign(new Error(message), { code, name: 'Error' });

const TECHNICAL =
  /status code|\bcode\b|ERR_|litert|\.cc|\.h:|\.kt|\.ts|sqlite|SQL|no such|column|SELECT|INSERT|at \S+ \(|\/data\/|stack|\d{3,}/i;

const SAMPLES: [string, unknown][] = [
  ['the LiteRT error', withCode(LITERT, 'ERR_LLM')],
  ['a LiteRT error with no code', new Error(LITERT)],
  [
    'sqlite no such column',
    new Error(
      'Error: no such column: summary_text (code 1 SQLITE_ERROR): , while compiling: SELECT summary_text FROM moments',
    ),
  ],
  [
    'sqlite variable',
    new Error(
      'Error code 25: column index out of range, bind or column index out of range: SELECT * FROM notes WHERE id = ?',
    ),
  ],
  [
    'a path and a stack',
    Object.assign(new Error('ENOENT: /data/user/0/dev.sidekick/files/x.db'), {
      stack: 'Error: x\n at f (/app/src/a.ts:3:4)',
    }),
  ],
  ['a bare string', 'TypeError: undefined is not a function (near ...foo.bar...)'],
  ['an object', { code: 'ERR_SOMETHING', message: 'Native call failed at Foo.kt:12' }],
  [
    'an ONNX node error',
    new Error(
      "Vad_compute: Non-zero status code returned while running If node. Name:'If_0' Status Message: Invalid input shape: {254}",
    ),
  ],
  ['null', null],
];

test.each(SAMPLES)('%s maps to plain words', (_name, err) => {
  const f = friendlyError(err);
  expect(f.message).not.toMatch(TECHNICAL);
  expect(f.message.length).toBeLessThan(100);
  expect(f.message.endsWith('.')).toBe(true);
});

test('a model failure says it went wrong answering, and offers Try again', () => {
  const f = friendlyError(withCode(LITERT, 'ERR_LLM'));
  expect(f.kind).toBe('answer');
  expect(f.message).toBe(ANSWER_FAILED_TEXT);
  expect(f.retry).toBe(true);
});

test('a database error is a data problem, not SQL', () => {
  const f = friendlyError(new Error('no such column: x (code 1 SQLITE_ERROR)'));
  expect(f.kind).toBe('data');
  expect(friendlyMessage(new Error('no such column: x'))).not.toMatch(/column/);
});

test('a stop is not a failure', () => {
  expect(friendlyError(new Error('Task cancelled')).kind).toBe('stopped');
});

test('other kinds', () => {
  expect(friendlyError(new Error('ENOSPC: no space left on device')).kind).toBe('storage');
  expect(friendlyError(new Error('Network request failed')).kind).toBe('network');
  expect(friendlyError(new Error('Permission denied')).kind).toBe('permission');
});
