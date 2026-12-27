/**
 * The side passes' kept prompts (the request sorter's and its reply pass's) are read in after
 * each load, after the chat's, so the first question doesn't wait ~30 s for them on a phone
 * (Pixel 5, 1.0.3: 30.8–34.7 s in [decide] for the first one or two questions).
 */
import { AppState, Platform } from 'react-native';

const mockNative = {
  llmIsLoaded: jest.fn(() => true),
  llmCancel: jest.fn(),
  llmGenerate: jest.fn(),
  addListener: jest.fn(() => ({ remove: () => {} })),
  getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
  kvGet: () => '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}',
  kvSet: () => {},
  fileExists: () => true,
  llmLoad: jest.fn(async () => ({ backend: 'cpu' })),
  llmPrepare: jest.fn(async (..._a: unknown[]) => true),
  llmPrepareAside: jest.fn(async (..._a: unknown[]) => true) as
    ((...a: unknown[]) => Promise<boolean>) | undefined,
  llmUnload: jest.fn(async () => {}),
};
const STATS = {
  ttftMs: 1,
  prefillTokens: 1,
  prefillTokensPerSec: 1,
  decodeTokens: 1,
  decodeTokensPerSec: 1,
  totalMs: 1,
};
/** A promise and its resolve, to hold a native call open. */
function deferred<T>() {
  let resolve: (v: T) => void = () => {};
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: mockNative }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');

const flush = () => new Promise((r) => setTimeout(r, 0));
const asideMock = mockNative.llmPrepareAside as jest.Mock;
/** Every prompt read in, in order: the chat's (llmPrepare) and the side ones (llmPrepareAside). */
const prepared = () =>
  [
    ...mockNative.llmPrepare.mock.invocationCallOrder.map(
      (o, i) => [o, mockNative.llmPrepare.mock.calls[i][0]] as const,
    ),
    ...asideMock.mock.invocationCallOrder.map((o, i) => [o, asideMock.mock.calls[i][0]] as const),
  ]
    .sort((a, b) => a[0] - b[0])
    .map(([, s]) => s);

beforeEach(async () => {
  mockNative.llmIsLoaded.mockReturnValue(false);
  await llm.unloadLlm();
  mockNative.llmIsLoaded.mockReturnValue(true);
  mockNative.llmPrepare.mockClear();
  asideMock.mockClear();
  mockNative.llmPrepareAside = asideMock;
});

test('after a load: the sorter prompt, the other kept prompts (each loaded from disk), then the chat', async () => {
  Platform.OS = 'android';
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  // Every request is sorted before it is answered: the sorter's prompt is read first. The other
  // kept prompts come back from their saved state in a fraction of a second each, so they go
  // before the chat's history: a plain question's care look never reads its prompt fresh behind
  // it (phone, 21 Dec: "base read chars=1581 … 3.9 s" before a first word).
  expect(prepared()).toEqual(['SORTER', 'REPLY', 'CHAT']);
  // Asked again (Smart home switched): read again; the phone skips a prompt it already keeps.
  llm.prepareKept();
  await flush();
  expect(prepared().slice(3)).toEqual(['SORTER', 'REPLY']);
});

test('not on the iPhone, which keeps one prepared chat only', async () => {
  Platform.OS = 'ios';
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(prepared()).not.toContain('SORTER');
  Platform.OS = 'android';
});

test('a failing source never stops the load', async () => {
  Platform.OS = 'android';
  llm.setKeptPromptsSource(() => {
    throw new Error('settings not ready');
  });
  await expect(llm.ensureLlm()).resolves.toBeTruthy();
});

test('not on a build without llmPrepareAside: llmPrepare would hold up every native async call', async () => {
  Platform.OS = 'android';
  mockNative.llmPrepareAside = undefined;
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(prepared()).toEqual(['CHAT']);
});

test('the load does not wait for any prompt to be read', async () => {
  Platform.OS = 'android';
  const chat = deferred<boolean>();
  mockNative.llmPrepare.mockImplementationOnce(() => chat.promise);
  const sorter = deferred<boolean>();
  asideMock.mockImplementationOnce(() => sorter.promise);
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  // Resolves although neither prompt has been read in yet.
  await expect(llm.ensureLlm()).resolves.toBeTruthy();
  sorter.resolve(true);
  chat.resolve(true);
  await flush();
});

test('a question asked at once waits only for the sorter prompt being read, not the chat or reply ones', async () => {
  Platform.OS = 'android';
  const order: string[] = [];
  const sorter = deferred<boolean>();
  asideMock.mockImplementation(async (s: unknown) => {
    order.push(String(s));
    if (s === 'SORTER') await sorter.promise;
    return true;
  });
  mockNative.llmPrepare.mockImplementation(async (s: unknown) => {
    order.push(String(s));
    return true;
  });
  mockNative.llmGenerate.mockImplementation(async () => {
    order.push('ask');
    return STATS;
  });
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  expect(order).toEqual(['SORTER']);
  // The chat screen holds background work while it answers (AskScreen).
  llm.holdBackground();
  const asked = llm.askLlm('q', null, () => {}, { system: 'SORTER', scratch: true });
  await flush();
  sorter.resolve(true);
  await asked;
  await flush();
  // Sorted as soon as the sorter's prompt is in; the rest waits until the answer is over.
  expect(order).toEqual(['SORTER', 'ask']);
  llm.releaseBackground();
  await flush();
  expect(order).toEqual(['SORTER', 'ask', 'REPLY', 'CHAT']);
  asideMock.mockImplementation(async () => true);
  mockNative.llmPrepare.mockImplementation(async () => true);
});

test('a reload drops what was left to read from the load before', async () => {
  Platform.OS = 'android';
  const sorter = deferred<boolean>();
  asideMock.mockImplementationOnce(() => sorter.promise);
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  await llm.ensureLlm();
  await flush();
  mockNative.llmIsLoaded.mockReturnValue(false);
  await llm.unloadLlm();
  sorter.resolve(true);
  await flush();
  expect(prepared()).toEqual(['SORTER']);
});

test('a question about to be asked: the sorter is still read first (the short prompt is off)', async () => {
  // vc18: held, the sorter's prompt was read only when the question asked for it (29956 ms).
  Platform.OS = 'android';
  llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
  llm.holdSideReads();
  await llm.ensureLlm();
  await flush();
  expect(prepared()).toEqual(['SORTER', 'REPLY', 'CHAT']);
  llm.releaseSideReads();
});

describe('the sorter prompt read in natively at the start (EarlyLoad), ahead of the JS', () => {
  afterEach(() => {
    delete (mockNative as { llmKeepAtStart?: unknown }).llmKeepAtStart;
    delete (mockNative as { llmKeptState?: unknown }).llmKeptState;
    asideMock.mockImplementation(async () => true);
    mockNative.llmGenerate.mockReset();
  });

  test('the sorter prompt (only it) is kept for the next start, written once until it changes', async () => {
    // vc21: left to the JS, the read began after its load call came back, and a question sorted
    // at about +10 s waited for all of it ("[decide] answer (answer) in 30675 ms").
    Platform.OS = 'android';
    const keep = jest.fn((_s: string) => true);
    Object.assign(mockNative, { llmKeepAtStart: keep });
    let sorter = 'SORTER';
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(() => [sorter, 'REPLY']);
    await llm.ensureLlm();
    await flush();
    llm.prepareKept();
    await flush();
    expect(keep.mock.calls).toEqual([['SORTER']]);
    // Smart home switched on: the sorter's prompt has another line; that one is read at the start.
    sorter = 'SORTER + smart_home';
    llm.prepareKept();
    await flush();
    expect(keep.mock.calls).toEqual([['SORTER'], ['SORTER + smart_home']]);
  });

  test('a build without it: nothing kept, the JS reads the prompts in as before', async () => {
    Platform.OS = 'android';
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
    await llm.ensureLlm();
    await flush();
    expect(prepared()).toEqual(['SORTER', 'REPLY', 'CHAT']);
  });

  test('a question asked during the start read waits for it and never reads the sorter prompt again', async () => {
    // The phone is reading the sorter's prompt in (started at the start): the JS's own read of it
    // is the same read (the engine's lock), and the question is sorted once it is in.
    Platform.OS = 'android';
    const state = jest.fn((_s: string) => 'reading');
    Object.assign(mockNative, { llmKeptState: state });
    const startRead = deferred<boolean>();
    const order: string[] = [];
    asideMock.mockImplementation(async (s: unknown) => {
      order.push(`prepare ${String(s)}`);
      if (s === 'SORTER') await startRead.promise;
      return true;
    });
    mockNative.llmGenerate.mockImplementation(async (..._a: unknown[]) => {
      order.push('ask');
      return STATS;
    });
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
    await llm.ensureLlm();
    await flush();
    expect(llm.sidePromptState('SORTER')).toBe('reading');
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    llm.holdBackground();
    const asked = llm.askLlm('q', null, () => {}, {
      system: 'SORTER',
      scratch: true,
      cacheSystem: true,
    });
    await flush();
    // Not asked while the read is under way: it would only wait for it natively.
    expect(order).toEqual(['prepare SORTER']);
    state.mockReturnValue('kept');
    startRead.resolve(true);
    await asked;
    expect(order).toEqual(['prepare SORTER', 'ask']);
    expect(asideMock.mock.calls.filter(([s]) => s === 'SORTER')).toHaveLength(1);
    llm.releaseBackground();
    await flush();
  });

  test('sidePromptState: from the phone, else from the reads since the load', async () => {
    Platform.OS = 'android';
    llm.setKeptPromptsSource(() => ['SORTER']);
    expect(llm.sidePromptState('SORTER')).toBe('none');
    await llm.ensureLlm();
    await flush();
    expect(llm.sidePromptState('SORTER')).toBe('kept');
    Object.assign(mockNative, { llmKeptState: () => 'none' });
    expect(llm.sidePromptState('SORTER')).toBe('none');
    Platform.OS = 'ios';
    expect(llm.sidePromptState('SORTER')).toBeNull();
    Platform.OS = 'android';
  });
});

describe('sidePromptCold: asking with it now would read all of it in first', () => {
  afterEach(() => {
    delete (mockNative as { llmKeptState?: unknown }).llmKeptState;
    asideMock.mockImplementation(async () => true);
  });

  test('the phone says (kept, being read, neither)', () => {
    Platform.OS = 'android';
    llm.setKeptPromptsSource(() => ['SORTER']);
    const state = jest.fn((_s: string) => 'none');
    Object.assign(mockNative, { llmKeptState: state });
    expect(llm.sidePromptCold('SORTER')).toBe(true);
    state.mockReturnValue('reading');
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    state.mockReturnValue('kept');
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    expect(state).toHaveBeenCalledWith('SORTER');
  });

  test('a build that can not say: known from the reads since the load', async () => {
    Platform.OS = 'android';
    const sorter = deferred<boolean>();
    asideMock.mockImplementationOnce(() => sorter.promise);
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(() => ['SORTER', 'REPLY']);
    expect(llm.sidePromptCold('SORTER')).toBe(true);
    await llm.ensureLlm();
    await flush();
    // Being read in: a question waits for that read rather than reading it again.
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    sorter.resolve(true);
    await flush();
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    // Unloaded: read in again after the next load.
    mockNative.llmIsLoaded.mockReturnValue(false);
    await llm.unloadLlm();
    expect(llm.sidePromptCold('SORTER')).toBe(true);
  });

  test('never where side prompts are read with each question (iPhone, older builds)', () => {
    llm.setKeptPromptsSource(() => ['SORTER']);
    Platform.OS = 'ios';
    expect(llm.sidePromptCold('SORTER')).toBe(false);
    Platform.OS = 'android';
    mockNative.llmPrepareAside = undefined;
    expect(llm.sidePromptCold('SORTER')).toBe(false);
  });
});

describe("the chat's history read in a few exchanges at a time", () => {
  const turns = Array.from({ length: 24 }, (_, i) => ({
    role: (i % 2 ? 'model' : 'user') as 'user' | 'model',
    text: `turn ${i} `.padEnd(200, 'x'),
  }));

  test('a question asked while the history is read waits for one step, not for all of it', async () => {
    // Phone, 21 Dec: a 24-turn history read as one native call took 17.8 s, and an alarm asked
    // after a start had its card at about 29 s.
    Platform.OS = 'android';
    const order: string[] = [];
    const first = deferred<boolean>();
    mockNative.llmPrepare.mockImplementation(async (_s: unknown, t: unknown) => {
      order.push(`read ${(t as unknown[]).length}`);
      if (order.length === 1) await first.promise;
      return true;
    });
    mockNative.llmGenerate.mockImplementation(async () => {
      order.push('ask');
      return STATS;
    });
    llm.setChatStartSource(() => ({ system: 'CHAT', turns }));
    llm.setKeptPromptsSource(() => []);
    await llm.ensureLlm();
    await flush();
    expect(order).toEqual(['read 0']);
    llm.holdBackground();
    const asked = llm.askLlm('q', null, () => {}, { system: 'SORTER', scratch: true });
    first.resolve(true);
    await asked;
    // Asked straight after the step it found running; no more of the history before it.
    expect(order).toEqual(['read 0', 'ask']);
    llm.releaseBackground();
    for (let i = 0; i < 20; i++) await flush();
    const reads = order.slice(2).map((o) => Number(o.split(' ')[1]));
    // The rest in growing steps, whole exchanges each, up to all 24 turns.
    expect(reads.length).toBeGreaterThan(1);
    expect(reads.every((n, i) => n % 2 === 0 && (i === 0 || n > reads[i - 1]))).toBe(true);
    expect(reads.at(-1)).toBe(24);
    mockNative.llmPrepare.mockImplementation(async () => true);
    mockNative.llmGenerate.mockReset();
  });
  test('a request that only waits for a tap on its card lets the history be read', async () => {
    // Phone, 21 Dec: an alarm after a cold start left its card up; the next question closed the
    // card and started at once, so the history never had a turn and the answer read all of it
    // (`pass=answer kept=miss prepare=3633ms`).
    Platform.OS = 'android';
    const reads: number[] = [];
    mockNative.llmPrepare.mockImplementation(async (_s: unknown, t: unknown) => {
      reads.push((t as unknown[]).length);
      return true;
    });
    let waiting = false;
    const cardUp = llm.setWaitingOnTap(() => waiting);
    llm.setChatStartSource(() => ({ system: 'CHAT', turns }));
    llm.setKeptPromptsSource(() => []);
    llm.holdBackground();
    await llm.ensureLlm();
    for (let i = 0; i < 20; i++) await flush();
    // The request is being worked on: nothing is read in front of it.
    expect(reads).toEqual([]);
    waiting = true;
    cardUp();
    for (let i = 0; i < 40; i++) await flush();
    expect(reads.at(-1)).toBe(24);
    llm.releaseBackground();
    llm.setWaitingOnTap(() => false);
    mockNative.llmPrepare.mockImplementation(async () => true);
  });

  test('the tap comes and the request works again: the next step waits for it to end', async () => {
    Platform.OS = 'android';
    const reads: number[] = [];
    let waiting = true;
    const cardUp = llm.setWaitingOnTap(() => waiting);
    mockNative.llmPrepare.mockImplementation(async (_s: unknown, t: unknown) => {
      reads.push((t as unknown[]).length);
      // Tapped while the first step is read.
      waiting = false;
      return true;
    });
    llm.setChatStartSource(() => ({ system: 'CHAT', turns }));
    llm.setKeptPromptsSource(() => []);
    llm.holdBackground();
    await llm.ensureLlm();
    cardUp();
    for (let i = 0; i < 40; i++) await flush();
    expect(reads).toEqual([0]);
    llm.releaseBackground();
    for (let i = 0; i < 40; i++) await flush();
    expect(reads.at(-1)).toBe(24);
    llm.setWaitingOnTap(() => false);
    mockNative.llmPrepare.mockImplementation(async () => true);
  });
});

describe('the checks’ prompts, asked from their saved state on disk (Pixel 5, 22 Dec)', () => {
  // A phone's store: the note of which prompts were read in outlives the app.
  const store: Record<string, string> = {};
  const kv = mockNative as unknown as {
    kvGet: (k: string) => string | null;
    kvSet: (k: string, v: string | null) => void;
  };
  const kvGet = kv.kvGet;
  beforeAll(() => {
    kv.kvGet = (k) => store[k] ?? kvGet(k);
    kv.kvSet = (k, v) => {
      if (v === null) delete store[k];
      else store[k] = v;
    };
  });
  afterAll(() => {
    kv.kvGet = kvGet;
    kv.kvSet = () => {};
  });
  const more = async () => {
    for (let i = 0; i < 6; i++) await flush();
  };

  test('each is read in once, after the kept prompts and the chat; what they pushed out comes back', async () => {
    Platform.OS = 'android';
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(
      () => ['SORTER', 'LOOK'],
      () => ['TOLD', 'NEED'],
    );
    expect(llm.checkPromptUnread('TOLD')).toBe(false); // no model yet: nothing to say
    await llm.ensureLlm();
    expect(llm.checkPromptUnread('NEED')).toBe(true);
    expect(llm.checkPromptUnread('SORTER')).toBe(false); // not one of the checks
    await more();
    // The kept prompts and the chat first (a question needs those), then the checks; then the
    // kept ones and the chat again, each from its saved state (the phone skips what it holds).
    // The first of the checks (the crisis check's in the app) goes right behind the first two kept
    // ones, the sorter's and the check for a person at risk (decide.ts startPrompts).
    expect(prepared()).toEqual(['SORTER', 'LOOK', 'TOLD', 'CHAT', 'NEED', 'SORTER', 'LOOK']);
    expect(llm.checkPromptUnread('TOLD')).toBe(false);
    expect(llm.checkPromptUnread('NEED')).toBe(false);
    // The next start reads none of them: their states are on disk, loaded by the pass that asks.
    mockNative.llmIsLoaded.mockReturnValue(false);
    await llm.unloadLlm();
    mockNative.llmIsLoaded.mockReturnValue(true);
    mockNative.llmPrepare.mockClear();
    asideMock.mockClear();
    await llm.ensureLlm();
    await more();
    expect(prepared()).toEqual(['SORTER', 'LOOK', 'CHAT']);
    // A prompt whose text changed with an update is unread again.
    llm.setKeptPromptsSource(
      () => ['SORTER', 'LOOK'],
      () => ['TOLD', 'NEED, reworded'],
    );
    expect(llm.checkPromptUnread('NEED, reworded')).toBe(true);
    await more();
    expect(prepared()).toContain('NEED, reworded');
    expect(prepared().filter((p) => p === 'TOLD')).toEqual([]);
  });

  test('a state the phone no longer has saved is unread again, whatever was noted here', async () => {
    Platform.OS = 'android';
    const native = mockNative as unknown as { llmHasSavedState?: (s: string) => boolean };
    const onDisk = new Set<string>();
    native.llmHasSavedState = (s) => onDisk.has(s);
    asideMock.mockImplementation(async (s: unknown) => {
      onDisk.add(s as string);
      return true;
    });
    try {
      llm.setKeptPromptsSource(
        () => ['SORTER'],
        () => ['RISK', 'HABIT'],
      );
      await llm.ensureLlm();
      await more();
      expect(llm.checkPromptUnread('RISK')).toBe(false);
      // Other prompts' files pushed it out (the phone keeps so many): it is read in again in the
      // background at the next chance, and a pass asked before that says it is getting ready.
      onDisk.delete('RISK');
      expect(llm.checkPromptUnread('RISK')).toBe(true);
      asideMock.mockClear();
      llm.setKeptPromptsSource(
        () => ['SORTER'],
        () => ['RISK', 'HABIT'],
      );
      await more();
      expect(asideMock.mock.calls.map((c) => c[0])).toContain('RISK');
      expect(asideMock.mock.calls.map((c) => c[0])).not.toContain('HABIT');
      expect(llm.checkPromptUnread('RISK')).toBe(false);
    } finally {
      delete native.llmHasSavedState;
      asideMock.mockImplementation(async () => true);
    }
  });

  test('they never go through the prompts kept in memory: the chat’s start stays read in', async () => {
    // Pixel 5, 27 Dec: three checks read at a start pushed the chat's history out of memory, and
    // the next answer read it again (`pass=answer kept=miss prepare=3661ms`).
    Platform.OS = 'android';
    const native = mockNative as unknown as {
      llmReadToDisk?: (s: string) => Promise<boolean>;
    };
    const toDisk: string[] = [];
    native.llmReadToDisk = async (s) => !!toDisk.push(s);
    // The phone's kept prompts, least recently used out (LlmEngine.bases).
    let bases: string[] = [];
    const keep = async (s: unknown) => {
      bases = [...bases.filter((b) => b !== s), String(s)].slice(-4);
      return true;
    };
    asideMock.mockImplementation(keep);
    mockNative.llmPrepare.mockImplementation(keep);
    try {
      llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
      llm.setKeptPromptsSource(
        () => ['SORTER', 'LOOK', 'REPLY'],
        () => ['K1', 'K2', 'K3', 'K4', 'K5'],
      );
      await llm.ensureLlm();
      for (let i = 0; i < 4; i++) await more();
      expect(toDisk).toEqual(['K1', 'K2', 'K3', 'K4', 'K5']);
      expect(bases).toEqual(['SORTER', 'LOOK', 'REPLY', 'CHAT']);
    } finally {
      delete native.llmReadToDisk;
      asideMock.mockImplementation(async () => true);
      mockNative.llmPrepare.mockImplementation(async () => true);
    }
  });

  test('none starts while a message is typed or a card waits; the chat’s start does', async () => {
    Platform.OS = 'android';
    let waiting = true;
    llm.setWaitingOnTap(() => waiting);
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(
      () => ['SORTER'],
      () => ['R1', 'R2'],
    );
    llm.holdBackground();
    await llm.ensureLlm();
    await more();
    expect(prepared()).toEqual(['SORTER', 'CHAT']);
    // Answered; the next message is being typed: still none (each holds a question 4 to 8 s).
    llm.holdSideReads();
    waiting = false;
    llm.releaseBackground();
    await more();
    expect(prepared()).toEqual(['SORTER', 'CHAT']);
    llm.releaseSideReads();
    await more();
    expect(prepared()).toEqual(expect.arrayContaining(['R1', 'R2']));
    llm.setWaitingOnTap(() => false);
  });

  test('one the phone has no room for is read ahead once more, not at every start', async () => {
    Platform.OS = 'android';
    const native = mockNative as unknown as { llmHasSavedState?: (s: string) => boolean };
    // Its saved state is always pushed out again (Pixel 5, 27 Dec: the last three of the list).
    native.llmHasSavedState = (s) => s !== 'LAST' && s !== 'FIRST';
    const reads: number[] = [];
    try {
      for (let start = 0; start < 4; start++) {
        mockNative.llmIsLoaded.mockReturnValue(false);
        await llm.unloadLlm();
        mockNative.llmIsLoaded.mockReturnValue(true);
        asideMock.mockClear();
        llm.setKeptPromptsSource(
          () => ['SORTER'],
          () => ['FIRST', 'LAST'],
        );
        await llm.ensureLlm();
        await more();
        reads.push(asideMock.mock.calls.filter((c) => c[0] === 'LAST').length);
        // The crisis check's is read ahead at every start it is not saved.
        expect(asideMock.mock.calls.map((c) => c[0])).toContain('FIRST');
      }
      expect(reads).toEqual([1, 1, 0, 0]);
      // The pass that needs it still says it is getting ready.
      expect(llm.checkPromptUnread('LAST')).toBe(true);
    } finally {
      delete native.llmHasSavedState;
    }
  });

  test('a check that failed to read in stays unread; the iPhone and the GPU read none', async () => {
    Platform.OS = 'android';
    asideMock.mockImplementation(async (s: unknown) => s !== 'CRISIS');
    llm.setKeptPromptsSource(
      () => ['SORTER'],
      () => ['CRISIS'],
    );
    await llm.ensureLlm();
    await more();
    expect(llm.checkPromptUnread('CRISIS')).toBe(true);
    asideMock.mockImplementation(async () => true);
    Platform.OS = 'ios';
    expect(llm.checkPromptUnread('CRISIS')).toBe(false);
    Platform.OS = 'android';
  });
});

describe('after an app update: the sorter prompt of the version before sorts until the new one is read (22 Dec)', () => {
  const native = mockNative as unknown as {
    llmStartPromptBefore?: () => string | null;
    llmHasSavedState?: (s: string) => boolean;
    llmKeepAtStart?: jest.Mock;
    llmDropSavedState?: jest.Mock;
    llmKeepSavedFirst?: jest.Mock;
  };
  /** The assistant's rules: which older prompt may stand in, which prompts are this version's. */
  const rules = {
    may: (_old: string, _now: string) => true,
    ours: (s: string) => s === 'SORTER v2' || s === 'SORTER v2 home',
  };
  const saved = new Set<string>();
  beforeEach(() => {
    Platform.OS = 'android';
    saved.clear();
    saved.add('SORTER v1');
    native.llmStartPromptBefore = () => 'SORTER v1';
    native.llmHasSavedState = (s) => saved.has(s);
    native.llmKeepAtStart = jest.fn(() => true);
    native.llmDropSavedState = jest.fn((s: string) => saved.delete(s));
    rules.may = () => true;
    asideMock.mockImplementation(async () => true);
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
  });
  afterEach(async () => {
    jest.useRealTimers();
    mockNative.llmIsLoaded.mockReturnValue(false);
    await llm.unloadLlm();
    mockNative.llmIsLoaded.mockReturnValue(true);
    delete native.llmStartPromptBefore;
    delete native.llmHasSavedState;
    delete native.llmKeepAtStart;
    delete native.llmDropSavedState;
    delete native.llmKeepSavedFirst;
  });
  const settle = async () => {
    for (let i = 0; i < 12; i++) await jest.advanceTimersByTimeAsync(0);
  };

  test('the old prompt is loaded and sorts; the new one is read after a quiet while, then kept for the start', async () => {
    jest.useFakeTimers();
    llm.setKeptPromptsSource(
      () => ['SORTER v2', 'LOOK'],
      () => [],
      rules,
    );
    await llm.ensureLlm();
    await settle();
    // Nothing of the new sorter prompt is read in front of a first question.
    expect(prepared()).toEqual(['SORTER v1', 'LOOK', 'CHAT']);
    expect(llm.sorterStandIn('SORTER v2')).toBe('SORTER v1');
    // The new one is not kept for the next start before it is read: that start would read all
    // of it at once, with the question behind it.
    expect(native.llmKeepAtStart).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(llm.QUIET_MS - 5000);
    expect(prepared()).not.toContain('SORTER v2');
    // Nor with the app put away (Android may freeze it midway through the read).
    const state = Object.getOwnPropertyDescriptor(AppState, 'currentState');
    Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true });
    await jest.advanceTimersByTimeAsync(20_000);
    expect(prepared()).not.toContain('SORTER v2');
    if (state) Object.defineProperty(AppState, 'currentState', state);
    else Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    await jest.advanceTimersByTimeAsync(10_000);
    await settle();
    expect(prepared().slice(3)).toEqual(['SORTER v2', 'SORTER v2', 'LOOK']);
    expect(prepared().filter((p) => p === 'SORTER v1')).toHaveLength(1);
    expect(llm.sorterStandIn('SORTER v2')).toBeNull();
    expect(native.llmKeepAtStart).toHaveBeenCalledWith('SORTER v2');
    // The older version's saved state is cleared once it sorts no more.
    expect(native.llmDropSavedState).toHaveBeenCalledWith('SORTER v1');
    expect(saved.has('SORTER v1')).toBe(false);
  });

  test('an older prompt with other words to choose from never stands in; with no rule none does', async () => {
    for (const may of [() => false, null]) {
      mockNative.llmIsLoaded.mockReturnValue(false);
      await llm.unloadLlm();
      mockNative.llmIsLoaded.mockReturnValue(true);
      asideMock.mockClear();
      mockNative.llmPrepare.mockClear();
      if (may) rules.may = may;
      llm.setKeptPromptsSource(
        () => ['SORTER v2', 'LOOK'],
        () => [],
        may ? rules : { may: () => false, ours: rules.ours },
      );
      await llm.ensureLlm();
      for (let i = 0; i < 6; i++) await flush();
      // This version's prompt is read at once, in front of whatever is asked: slower, never wrong.
      expect(prepared().slice(0, 3)).toEqual(['SORTER v2', 'LOOK', 'CHAT']);
      expect(prepared()).not.toContain('SORTER v1');
      expect(llm.sorterStandIn('SORTER v2')).toBeNull();
    }
  });

  test('the saved states kept longest are named: the sorter, the risk check, what answers ask, the rest', async () => {
    native.llmKeepSavedFirst = jest.fn();
    native.llmStartPromptBefore = () => null;
    llm.setKeptPromptsSource(
      () => ['SORTER v2', 'LOOK', 'REPLY'],
      () => ['RISK', 'DOSE', 'TOLD'],
      rules,
    );
    await llm.ensureLlm();
    for (let i = 0; i < 6; i++) await flush();
    expect(native.llmKeepSavedFirst).toHaveBeenLastCalledWith([
      'SORTER v2',
      'RISK',
      'LOOK',
      'REPLY',
      'DOSE',
      'TOLD',
    ]);
    // This version's other sorter prompt (Smart home) is never cleared as an older one.
    native.llmStartPromptBefore = () => 'SORTER v2 home';
    saved.add('SORTER v2 home').add('SORTER v2');
    llm.prepareKept();
    for (let i = 0; i < 6; i++) await flush();
    expect(native.llmDropSavedState).not.toHaveBeenCalledWith('SORTER v2 home');
  });

  test('the task after an update reads the new prompt at once', async () => {
    llm.setKeptPromptsSource(
      () => ['SORTER v3', 'LOOK'],
      () => [],
      rules,
    );
    await llm.warmAfterUpdate();
    expect(prepared()).toContain('SORTER v3');
    expect(llm.sorterStandIn('SORTER v3')).toBeNull();
    expect(native.llmKeepAtStart).toHaveBeenCalledWith('SORTER v3');
  });

  test('no stand-in: the same prompt, the new one saved already, or the old one not saved', async () => {
    for (const setup of [
      () => (native.llmStartPromptBefore = () => 'SORTER v2'),
      () => saved.add('SORTER v2'),
      () => saved.clear(),
      () => (native.llmStartPromptBefore = () => null),
    ]) {
      mockNative.llmIsLoaded.mockReturnValue(false);
      await llm.unloadLlm();
      mockNative.llmIsLoaded.mockReturnValue(true);
      asideMock.mockClear();
      mockNative.llmPrepare.mockClear();
      saved.clear();
      saved.add('SORTER v1');
      native.llmStartPromptBefore = () => 'SORTER v1';
      setup();
      llm.setKeptPromptsSource(
        () => ['SORTER v2', 'LOOK'],
        () => [],
      );
      await llm.ensureLlm();
      for (let i = 0; i < 6; i++) await flush();
      expect(prepared().slice(0, 3)).toEqual(['SORTER v2', 'LOOK', 'CHAT']);
      expect(llm.sorterStandIn('SORTER v2')).toBeNull();
    }
  });

  test('about how long a read still takes, for the line the chat shows', async () => {
    native.llmStartPromptBefore = () => null;
    llm.setKeptPromptsSource(() => ['S'.repeat(12_000)]);
    // Kept: nothing to wait for.
    await llm.ensureLlm();
    for (let i = 0; i < 6; i++) await flush();
    expect(llm.sideReadLeftMs('S'.repeat(12_000))).toBeNull();
    // Not read: its size at a Pixel 5's reading speed (3,000 tokens at 75 a second).
    expect(llm.sideReadLeftMs('T'.repeat(12_000))).toBe(40_000);
  });
});

describe('a question while prompts are read in (emulator, 23 Dec 2026)', () => {
  const start = async (kept: string[]) => {
    Platform.OS = 'android';
    llm.setChatStartSource(() => ({ system: 'CHAT', turns: [] }));
    llm.setKeptPromptsSource(() => kept);
    await llm.ensureLlm();
    await flush();
  };

  test('a read queued before the question does not go in between two of its passes', async () => {
    const sorter = deferred<boolean>();
    const order: string[] = [];
    asideMock.mockImplementation((s: string) => {
      order.push(s);
      return s === 'SORTER' ? sorter.promise : Promise.resolve(true);
    });
    mockNative.llmPrepare.mockImplementation(async () => {
      order.push('CHAT');
      return true;
    });
    mockNative.llmGenerate.mockImplementation(async () => {
      order.push('ask');
      return STATS;
    });
    await start(['SORTER']);
    // Queued behind the running read while nobody asks: it has had its turn from the gate.
    llm.prepareChat({ system: 'CHAT', turns: [] });
    await flush();
    llm.holdBackground();
    const asked = (async () => {
      await llm.askLlm('sort', null, () => {}, { system: 'SORTER', scratch: true });
      await flush();
      await llm.askLlm('answer', null, () => {}, { system: 'S', scratch: true });
    })();
    await flush();
    sorter.resolve(true);
    await asked;
    expect(order).toEqual(['SORTER', 'ask', 'ask']);
    llm.releaseBackground();
    for (let i = 0; i < 10; i++) await flush();
    // Put off, not dropped.
    expect(order).toContain('CHAT');
    asideMock.mockImplementation(async () => true);
    mockNative.llmPrepare.mockImplementation(async () => true);
    mockNative.llmGenerate.mockReset();
  });

  test('a prompt being read in is a sign of life, though not for ever; its end is one too', async () => {
    const sorter = deferred<boolean>();
    asideMock.mockImplementationOnce(() => sorter.promise);
    const t0 = Date.now();
    await start(['SORTER']);
    expect(llm.readingPromptIn(t0 + 100_000)).toBe(true);
    expect(llm.lastSignOfLife(t0 + 100_000)).toBe(t0 + 100_000);
    // A read that never ends is a hang: the chat may give up on it.
    const late = t0 + llm.READ_MAX_MS + 10_000;
    expect(llm.readingPromptIn(late)).toBe(false);
    expect(llm.lastSignOfLife(late)).toBeLessThan(late - 5_000);
    sorter.resolve(true);
    for (let i = 0; i < 5; i++) await flush();
    expect(llm.readingPromptIn(Date.now())).toBe(false);
    expect(llm.lastSignOfLife(Date.now() + 60_000)).toBeLessThanOrEqual(Date.now());
    expect(llm.lastSignOfLife(Date.now())).toBeGreaterThanOrEqual(t0);
  });

  test('a pass that ends is a sign of life; one that hangs is not', async () => {
    await start([]);
    for (let i = 0; i < 5; i++) await flush();
    const pass = deferred<typeof STATS>();
    mockNative.llmGenerate.mockImplementationOnce(() => pass.promise);
    const asked = llm.askLlm('q', null, () => {}, { system: 'S', scratch: true });
    await flush();
    const begun = Date.now();
    expect(llm.lastSignOfLife(begun + 90_000)).toBeLessThanOrEqual(begun);
    await new Promise((r) => setTimeout(r, 20));
    pass.resolve(STATS);
    await asked;
    expect(llm.lastSignOfLife(begun + 90_000)).toBeGreaterThanOrEqual(begun + 15);
    mockNative.llmGenerate.mockReset();
  });
});
