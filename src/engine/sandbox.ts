import SidekickNative from '../../modules/sidekick-native';
import { errorLabel } from './log';
import { parseSandbox, type SandboxResult, SANDBOX_LIMITS, wrapCode } from './sandbox-logic';

/**
 * Runs the model's small piece of JavaScript in the native QuickJS (JsSandbox.kt: nothing defined
 * in it, no network, no files, a time and memory limit). Android only for now: on an iPhone the
 * result says the sandbox is not there and the request is answered the normal way.
 */
export const canRunCode = () => typeof SidekickNative.runJs === 'function';

export async function runCode(code: string): Promise<SandboxResult> {
  if (!canRunCode()) return parseSandbox(null);
  const src = code.slice(0, SANDBOX_LIMITS.maxCodeChars);
  const t0 = Date.now();
  try {
    const r = await SidekickNative.runJs!(
      wrapCode(src),
      SANDBOX_LIMITS.timeoutMs,
      SANDBOX_LIMITS.memoryBytes,
    );
    const out = parseSandbox(r);
    // Timings and the outcome only, never the code or its answer.
    console.log(`[sandbox] ${out.ok ? 'ok' : 'failed'} in ${Date.now() - t0} ms`);
    return out;
  } catch (e) {
    console.log(`[sandbox] failed: ${errorLabel(e)}`);
    return { ok: false, error: 'The code could not run.' };
  }
}
