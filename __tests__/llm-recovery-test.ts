/** A fake engine that fails with ERR_LLM once, then twice (llm-recovery.ts). */
import { trimTurns, withRecovery, type Attempt } from '@/engine/llm-recovery';

const llmError = () =>
  Object.assign(new Error('Status Code: 13. Message: ERROR: [litert_tensor_buffer.h:899]'), {
    code: 'ERR_LLM',
  });

function setup(failures: number, opts: { cpuAvailable?: boolean; stopped?: boolean } = {}) {
  const log: string[] = [];
  const attempts: Attempt[] = [];
  let chats = 0;
  let cpu = false;
  let failed = 0;
  const hooks = {
    resetChat: jest.fn(() => {
      chats++;
    }),
    switchBackend: jest.fn(async () => {
      if (opts.cpuAvailable === false) return false;
      cpu = true;
      return true;
    }),
    stopped: () => opts.stopped ?? false,
    log: (step: string, cause: unknown) => log.push(`${step}: ${(cause as Error).message}`),
  };
  const engine = async (a: Attempt) => {
    attempts.push(a);
    if (failed < failures) {
      failed++;
      throw llmError();
    }
    return { text: 'Lima.', cpu };
  };
  const run = () => withRecovery(engine, hooks);
  return { run, attempts, hooks, log, chats: () => chats };
}

test('no failure: one try, the chat is kept', async () => {
  const s = setup(0);
  await expect(s.run()).resolves.toMatchObject({ text: 'Lima.', cpu: false });
  expect(s.attempts).toEqual([{ n: 1, fresh: false, trim: false }]);
  expect(s.hooks.resetChat).not.toHaveBeenCalled();
});

test('one ERR_LLM: a fresh chat with fewer turns answers, no CPU switch', async () => {
  const s = setup(1);
  await expect(s.run()).resolves.toMatchObject({ text: 'Lima.', cpu: false });
  expect(s.attempts.map((a) => [a.n, a.fresh, a.trim])).toEqual([
    [1, false, false],
    [2, true, true],
  ]);
  expect(s.hooks.resetChat).toHaveBeenCalledTimes(1);
  expect(s.hooks.switchBackend).not.toHaveBeenCalled();
  expect(s.log[0]).toMatch(/Status Code: 13/); // the cause is logged, not shown
});

test('two ERR_LLM: the CPU (or smaller model) answers; the failed chat is never reused', async () => {
  const s = setup(2);
  await expect(s.run()).resolves.toMatchObject({ text: 'Lima.', cpu: true });
  expect(s.attempts.map((a) => a.n)).toEqual([1, 2, 3]);
  expect(s.attempts.slice(1).every((a) => a.fresh)).toBe(true);
  expect(s.hooks.resetChat).toHaveBeenCalledTimes(2);
  expect(s.hooks.switchBackend).toHaveBeenCalledTimes(1);
});

test('three ERR_LLM: the error reaches the caller (which shows the friendly line)', async () => {
  const s = setup(3);
  await expect(s.run()).rejects.toMatchObject({ code: 'ERR_LLM' });
  expect(s.attempts).toHaveLength(3);
});

test('nothing to switch to: the second failure reaches the caller', async () => {
  const s = setup(2, { cpuAvailable: false });
  await expect(s.run()).rejects.toMatchObject({ code: 'ERR_LLM' });
  expect(s.attempts).toHaveLength(2);
});

test('an error that is not the model, or a Stop, is not retried', async () => {
  const hooks = {
    resetChat: jest.fn(),
    switchBackend: jest.fn(),
    stopped: () => false,
    log: jest.fn(),
  };
  const run = jest.fn(async () => {
    throw new Error('network down');
  });
  await expect(withRecovery(run, hooks)).rejects.toThrow('network down');
  expect(run).toHaveBeenCalledTimes(1);
  const s = setup(1, { stopped: true });
  await expect(s.run()).rejects.toMatchObject({ code: 'ERR_LLM' });
  expect(s.attempts).toHaveLength(1);
});

test('a trimmed retry keeps the newest turns', () => {
  const turns = Array.from({ length: 10 }, (_, i) => i);
  expect(trimTurns(turns)).toEqual([6, 7, 8, 9]);
});

describe('a pass cancelled that nobody cancelled', () => {
  const cancelled = () => new Error('Conversation was cancelled');
  test('is asked again in a fresh chat instead of showing "Stopped."', async () => {
    let n = 0;
    const r = await withRecovery(
      async () => {
        if (n++ === 0) throw cancelled();
        return 'ok';
      },
      {
        resetChat: jest.fn(),
        switchBackend: async () => false,
        stopped: () => false,
        log: () => {},
      },
    );
    expect(r).toBe('ok');
    expect(n).toBe(2);
  });
  test('Stop pressed by the owner is not retried', async () => {
    let n = 0;
    await expect(
      withRecovery(
        async () => {
          n++;
          throw cancelled();
        },
        {
          resetChat: jest.fn(),
          switchBackend: async () => false,
          stopped: () => true,
          log: () => {},
        },
      ),
    ).rejects.toThrow('cancelled');
    expect(n).toBe(1);
  });
});
