/**
 * The code sandbox's pure part (sandbox.ts runs it): the tool lets the model write a few lines of
 * JavaScript for what has to be exact (long sums, big numbers, many dates or conversions at
 * once) and runs them in a QuickJS with nothing in it, no network and no files, and a time and
 * memory limit. The wrapper below makes the answer one short text whatever the code returns, and
 * turns a thrown error into a line the model or the user can read.
 */

export const SANDBOX_LIMITS = {
  /** The code gets this long (the engine's own interrupt stops an endless loop). */
  timeoutMs: 2000,
  /** The engine's memory limit. */
  memoryBytes: 16 * 1024 * 1024,
  /** Longest program taken. */
  maxCodeChars: 4000,
  /** Longest answer returned. */
  maxResultChars: 1500,
} as const;

/**
 * The program the engine runs: [code] evaluated as a script (its last expression is the answer),
 * or, when it has a top-level `return`, as a function body. Reply: JSON {"v": text} or {"e": text}.
 * Numbers print at full precision, big integers and dates as text, lists and objects as JSON.
 */
export function wrapCode(code: string): string {
  return `(function () {
  var src = ${JSON.stringify(code)};
  var cap = ${SANDBOX_LIMITS.maxResultChars};
  function text(v) {
    if (v === undefined) return null;
    if (typeof v === 'string') return v;
    if (typeof v === 'bigint') return v.toString();
    if (typeof v === 'function') return null;
    if (v instanceof Date) return isNaN(v.getTime()) ? 'Invalid Date' : v.toISOString();
    if (typeof v === 'object' && v !== null) {
      try {
        return JSON.stringify(v, function (k, x) {
          if (typeof x === 'bigint') return x.toString();
          if (typeof x === 'number' && !isFinite(x)) return String(x);
          return x;
        });
      } catch (e) { return String(v); }
    }
    return String(v);
  }
  try {
    var v;
    try { v = (0, eval)(src); }
    catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      v = new Function(src)();
    }
    var t = text(v);
    if (t === null) return JSON.stringify({ e: 'The code gave no value: end it with the value to give.' });
    if (t.length > cap) t = t.slice(0, cap) + '…';
    return JSON.stringify({ v: t });
  } catch (e) {
    // QuickJS reports a spent memory limit (and a too deep recursion) as an InternalError.
    if (e && e.name === 'InternalError') return JSON.stringify({ m: 1 });
    return JSON.stringify({ e: 'The code failed (' + ((e && e.name) || 'an error') + ').' });
  }
})()`;
}

export const SANDBOX_MISSING = 'The sandbox is not available on this phone.';

export type SandboxResult = { ok: true; text: string } | { ok: false; error: string };

/** What the engine handed back (native {ok, result, error}) as one result. */
export function parseSandbox(
  r: { ok: boolean; result?: string; error?: string } | null,
): SandboxResult {
  if (!r) return { ok: false, error: SANDBOX_MISSING };
  if (!r.ok) {
    if (r.error === 'timeout')
      return { ok: false, error: 'The code took too long and was stopped.' };
    if (r.error === 'memory')
      return { ok: false, error: 'The code needed too much memory and was stopped.' };
    return { ok: false, error: r.error || 'The code could not run.' };
  }
  try {
    const j = JSON.parse(r.result ?? '') as { v?: unknown; e?: unknown };
    if (typeof j.v === 'string') return { ok: true, text: j.v };
    if ((j as { m?: unknown }).m) return parseSandbox({ ok: false, error: 'memory' });
    if (typeof j.e === 'string') return { ok: false, error: j.e };
  } catch {
    // fall through
  }
  return { ok: false, error: 'The code gave no readable answer.' };
}

/** The reply shown for a run: the answer, with the code under it so it can be checked. */
export function sandboxReply(code: string, text: string): string {
  return `${text}\n\nWorked out with:\n${code.trim()}`;
}
