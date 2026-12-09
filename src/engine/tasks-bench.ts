/**
 * Bench for background tasks (docs/BENCH.md, "Background tasks"; run by `sidekick://bench?run=tasks`
 * on a phone set up for testing). One question only the app can answer: can two conversations on
 * the one loaded model run at the same time, and is it any faster? Two short side passes are timed
 * alone, then started together straight on the native engine (past the JS queue, which would
 * serialise them). The log lines are "[bench] tasks …"; memory and heat are read by the flow
 * (scripts/android-emu.sh, flow tasks_limits).
 */
import SidekickNative from '../../modules/sidekick-native';
import { ensureLlm } from './llm';
import { setPreempt } from './tasks';
import { errorLabel } from './log';

const SYSTEM = 'You answer in one short sentence.';
const A = 'Name three fruits.';
const B = 'Name three colours.';

let n = 0;
async function pass(prompt: string): Promise<{ ms: number; chars: number }> {
  const t0 = Date.now();
  let chars = 0;
  const id = `tb-${++n}`;
  const sub = SidekickNative.addListener('onLlmText', (e) => {
    if (e.requestId === id) chars += e.text.length;
  });
  try {
    await SidekickNative.llmGenerate(id, prompt, null, {
      system: SYSTEM,
      maxTokens: 48,
      scratch: true,
    });
  } finally {
    sub.remove();
  }
  return { ms: Date.now() - t0, chars };
}

export async function runTasksBench(log: (line: string) => void, only?: string): Promise<void> {
  log('[bench] tasks start');
  if (only === 'preempt-on' || only === 'preempt-off') {
    setPreempt(only === 'preempt-on');
    log(
      `[bench] tasks chat first: ${only === 'preempt-on' ? 'stops a running step' : 'waits for the step'}`,
    );
    return;
  }
  await ensureLlm();
  if (!only || only === 'concurrency') {
    // A first pass reads the system prompt in; it is not timed.
    await pass(A);
    const a = await pass(A);
    const b = await pass(B);
    log(
      `[bench] tasks concurrency alone: A ${a.ms} ms, B ${b.ms} ms, together if run in turn ${a.ms + b.ms} ms`,
    );
    const t0 = Date.now();
    const both = await Promise.allSettled([pass(A), pass(B)]);
    const ms = Date.now() - t0;
    const ok = both.map((r) =>
      r.status === 'fulfilled'
        ? `${r.value.ms} ms ${r.value.chars} chars`
        : `failed ${errorLabel(r.reason)}`,
    );
    log(`[bench] tasks concurrency started together: ${ms} ms in all (${ok.join('; ')})`);
    log(
      `[bench] tasks concurrency: ${ms < (a.ms + b.ms) * 0.8 ? 'faster together' : 'no faster together'}`,
    );
  }
}
