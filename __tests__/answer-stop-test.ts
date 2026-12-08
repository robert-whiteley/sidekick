const mockNative = {
  llmIsLoaded: jest.fn(() => true),
  llmCancel: jest.fn(),
  llmGenerate: jest.fn(async () => ({
    ttftMs: 1,
    prefillTokens: 1,
    prefillTokensPerSec: 1,
    decodeTokens: 1,
    decodeTokensPerSec: 1,
    totalMs: 1,
  })),
  addListener: jest.fn(() => ({ remove: () => {} })),
  getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
  kvGet: () => '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}',
  kvSet: () => {},
  fileExists: () => true,
  llmLoad: jest.fn(async () => ({ backend: 'cpu' })),
  llmPrepare: jest.fn(async () => {}),
};
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: mockNative }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');

test('after Stop, the answer’s later model steps get nothing and no action can follow', async () => {
  await llm.ensureLlm();
  llm.stopAnswer();
  expect(mockNative.llmCancel).toHaveBeenCalled();
  expect(llm.answerStopped()).toBe(true);
  mockNative.llmGenerate.mockClear();
  const r = await llm.askLlm('which tool?', null, () => {});
  expect(r.text).toBe('');
  expect(mockNative.llmGenerate).not.toHaveBeenCalled();
  // Background passes are not the answer's: they still run.
  await llm.askLlm('facts', null, () => {}, undefined, true);
  expect(mockNative.llmGenerate).toHaveBeenCalledTimes(1);
  llm.answerOver();
  expect(llm.answerStopped()).toBe(false);
  await llm.askLlm('next question', null, () => {});
  expect(mockNative.llmGenerate).toHaveBeenCalledTimes(2);
});

test('Stop while it writes keeps what was written, though the model ends with an error', async () => {
  await llm.ensureLlm();
  let send: (e: { requestId: string; text: string }) => void = () => {};
  mockNative.addListener.mockImplementationOnce(((_: string, f: typeof send) => {
    send = f;
    return { remove: () => {} };
  }) as never);
  mockNative.llmGenerate.mockImplementationOnce((async (id: string) => {
    send({ requestId: id, text: 'Water thoroughly when' });
    llm.stopAnswer();
    throw new Error('Task cancelled');
  }) as never);
  const r = await llm.askLlm('five tips', null, () => {});
  expect(r.text).toBe('Water thoroughly when');
  llm.answerOver();
  // Not stopped: a failure is still a failure.
  mockNative.llmGenerate.mockImplementationOnce((async () => {
    throw new Error('Task cancelled');
  }) as never);
  await expect(llm.askLlm('next', null, () => {})).rejects.toThrow('Task cancelled');
});

test('each turn reports its own time to the first text, in whole ms', async () => {
  await llm.ensureLlm();
  let now = 1000;
  const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
  // The runtime's own figure is the chat's first turn's, repeated on every later turn.
  const stale = { ...(await mockNative.llmGenerate()), ttftMs: 3004.1409635, totalMs: 900 };
  const turn = async (firstTextAfter: number) => {
    let send: (e: { requestId: string; text: string }) => void = () => {};
    mockNative.addListener.mockImplementationOnce(((_: string, f: typeof send) => {
      send = f;
      return { remove: () => {} };
    }) as never);
    mockNative.llmGenerate.mockImplementationOnce((async (id: string) => {
      now += firstTextAfter;
      send({ requestId: id, text: 'Hel' });
      now += 500;
      send({ requestId: id, text: 'lo' });
      return stale;
    }) as never);
    return (await llm.askLlm('q', null, () => {})).stats;
  };
  expect((await turn(412.6)).ttftMs).toBe(413);
  expect((await turn(250)).ttftMs).toBe(250);
  const s = await turn(700);
  expect(s.ttftMs).toBe(700);
  expect(s.totalMs).toBe(900);
  // Never more than the pass took; Android's own per-pass figure is used when it gives one.
  expect((await turn(2000)).ttftMs).toBe(900);
  mockNative.llmGenerate.mockImplementationOnce((async () => ({
    ...stale,
    firstTextMs: 321.4,
  })) as never);
  expect((await llm.askLlm('q', null, () => {})).stats.ttftMs).toBe(321);
  clock.mockRestore();
});
