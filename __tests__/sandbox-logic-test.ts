/**
 * The code sandbox's wrapper (src/engine/sandbox-logic.ts) and its reading of the engine's reply.
 * The wrapper is plain JavaScript that QuickJS runs; here Node's vm runs it in a fresh context
 * (also with nothing defined in it), which is the same language. The native engine's limits
 * (timeout, memory, no network or files) are enforced in JsSandbox.kt and checked on the
 * emulator flow `sandbox`.
 */
import { SANDBOX_LIMITS, parseSandbox, sandboxReply, wrapCode } from '@/engine/sandbox-logic';

const vm = jest.requireActual<{ runInNewContext: (code: string, ctx?: object) => string }>('vm');
const run = (code: string) =>
  parseSandbox({ ok: true, result: vm.runInNewContext(wrapCode(code), {}) });

describe('the sandbox wrapper', () => {
  it('gives the last expression', () => {
    expect(run('let s = 0; for (let i = 1; i <= 100; i++) s += i * i; s')).toEqual({
      ok: true,
      text: '338350',
    });
  });
  it('runs a body with a return too', () => {
    expect(
      run('const xs = [4, 8, 15, 16, 23, 42]; return xs.reduce((a, b) => a + b) / xs.length;'),
    ).toEqual({
      ok: true,
      text: '18',
    });
  });
  it('keeps big integers exact', () => {
    expect(run('2n ** 100n')).toEqual({ ok: true, text: '1267650600228229401496703205376' });
  });
  it('prints numbers at full precision, for the model to round', () => {
    expect(run('0.1 + 0.2')).toEqual({ ok: true, text: '0.30000000000000004' });
  });
  it('turns lists, objects and dates into text', () => {
    expect(run('[1, 2, 3].map((x) => x * 2)')).toEqual({ ok: true, text: '[2,4,6]' });
    expect(run('({ a: 1n, b: Infinity })')).toEqual({ ok: true, text: '{"a":"1","b":"Infinity"}' });
    expect(run('new Date(Date.UTC(2028, 1, 29))')).toEqual({
      ok: true,
      text: '2028-02-29T00:00:00.000Z',
    });
  });
  it('reports a thrown error and a missing value as text', () => {
    expect(run('null.x')).toMatchObject({ ok: false });
    expect(run('undefinedName + 1')).toMatchObject({
      ok: false,
      error: expect.stringContaining('ReferenceError'),
    });
    expect(run('let x = 1;')).toMatchObject({
      ok: false,
      error: expect.stringContaining('no value'),
    });
  });
  it('cuts a very long answer', () => {
    const r = run('"x".repeat(100000)');
    expect(r.ok && r.text.length).toBe(SANDBOX_LIMITS.maxResultChars + 1);
  });
  it('is code in a string, not spliced into the program', () => {
    expect(run('"\\u2028 */ ); throw 1; (/*"')).toMatchObject({ ok: true });
  });
  it('has nothing to reach the phone with in a fresh engine', () => {
    expect(
      run(
        'typeof fetch + typeof require + typeof XMLHttpRequest + typeof process + typeof setTimeout',
      ),
    ).toEqual({
      ok: true,
      text: 'undefinedundefinedundefinedundefinedundefined',
    });
  });
});

describe('the engine reply', () => {
  it('turns the out-of-memory error of the engine into the memory message', () => {
    expect(run("const e = new Error('x'); e.name = 'InternalError'; throw e")).toMatchObject({
      ok: false,
      error: expect.stringContaining('too much memory'),
    });
  });
  it('names a timeout, a memory stop and a missing sandbox', () => {
    expect(parseSandbox({ ok: false, error: 'timeout' })).toMatchObject({
      error: expect.stringContaining('too long'),
    });
    expect(parseSandbox({ ok: false, error: 'memory' })).toMatchObject({
      error: expect.stringContaining('memory'),
    });
    expect(parseSandbox(null)).toMatchObject({ ok: false });
    expect(parseSandbox({ ok: true, result: 'not json' })).toMatchObject({ ok: false });
  });
  it('shows the code under the answer', () => {
    expect(sandboxReply(' 1 + 1 ', '2')).toBe('2\n\nWorked out with:\n1 + 1');
  });
});
