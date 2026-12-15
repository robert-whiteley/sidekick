/**
 * No model pass while the phone sits idle on its battery (owner, 15 Dec: "no always-on work, and no
 * idle CPU"). On a Pixel 5 the app ran a background pass of 336 tokens (5.8 s) about every 35 s
 * while it sat idle: the memory tick (AskScreen, every 30 s) started a facts pass, its check was
 * then held back for the budget's gap after that very pass, so the lines were never marked read
 * and the same facts pass ran again at the next tick, for ever. A request sent meanwhile waited
 * for it.
 *
 * Driven here: the tick's model work (facts, follow-ups, saved photos) over ten idle minutes with
 * lines and photos waiting, through the real llm.ts queue and background budget over a fake engine
 * that counts passes. On the battery: none. On the charger: each batch is read once.
 */
const mockPasses: string[] = [];
let mockCharging = false;
let mockLines: { id: number; text: string; at: number }[] = [];
let mockPhotos: { id: number; photoPath: string }[] = [];
let mockFollowLines: { id: number; text: string; at: number }[] = [];

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    llmIsLoaded: () => true,
    llmCancel: () => {},
    llmGenerate: async (id: string, prompt: string) => {
      mockPasses.push(prompt.slice(0, 40));
      mockText?.({ requestId: id, text: mockReply(prompt) });
      return {
        ttftMs: 1,
        prefillTokens: 336,
        prefillTokensPerSec: 58,
        decodeTokens: 20,
        decodeTokensPerSec: 8,
        totalMs: 5800,
      };
    },
    addListener: (_n: string, f: (e: { requestId: string; text: string }) => void) => {
      mockText = f;
      return { remove: () => {} };
    },
    getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
    deviceState: () => ({ thermalStatus: 0, lowMemory: false }),
    thermalLevel: () => 'cool',
    kvGet: () => '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}',
    kvSet: () => {},
    fileExists: () => true,
    llmLoad: async () => ({ backend: 'cpu' }),
    llmPrepare: async () => true,
    llmUnload: async () => {},
  },
}));
let mockText: ((e: { requestId: string; text: string }) => void) | null = null;
const mockReply = (prompt: string) =>
  /numbered lines/.test(prompt) ? 'NONE' : /things I said/.test(prompt) ? 'My dog is Rex.' : 'NONE';

jest.mock('expo-battery', () => ({
  BatteryState: { CHARGING: 2, FULL: 3, UNPLUGGED: 1 },
  getBatteryStateAsync: async () => (mockCharging ? 2 : 1),
  getBatteryLevelAsync: async () => 0.9,
  isLowPowerModeEnabledAsync: async () => false,
}));
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ suggestSensitiveFacts: false, suggestFollowups: true }),
  onSettingsChange: () => () => {},
}));
jest.mock('@/memory/people', () => ({
  uncheckedPersonFacts: async () => [],
  finishPersonFactCheck: async () => {},
}));
jest.mock('@/memory/store', () => ({
  ownerLinesToScan: async () => mockLines,
  markFactsScanned: async (ids: number[]) => {
    mockLines = mockLines.filter((l) => !ids.includes(l.id));
  },
  suggestFacts: async () => {},
  nextUndescribedPhoto: async () => mockPhotos[0] ?? null,
  nextUncaptionedFrame: async () => null,
  savePhotoDescription: async (id: number) => {
    mockPhotos = mockPhotos.filter((p) => p.id !== id);
  },
}));
jest.mock('@/memory/followups', () => ({
  linesForFollowups: async () => mockFollowLines,
  markFollowupsScanned: async (ids: number[]) => {
    mockFollowLines = mockFollowLines.filter((l) => !ids.includes(l.id));
  },
  suggestFollowups: async () => 0,
}));
jest.mock('@/engine/followup-offer', () => ({ offerNewFollowup: async () => false }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const facts = require('@/engine/fact-inference') as typeof import('@/engine/fact-inference');
/* eslint-disable @typescript-eslint/no-require-imports */
const follow =
  require('@/engine/followup-inference') as typeof import('@/engine/followup-inference');
/* eslint-enable @typescript-eslint/no-require-imports */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const photos = require('@/engine/describe-photos') as typeof import('@/engine/describe-photos');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const budget = require('@/engine/background-budget') as typeof import('@/engine/background-budget');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');

const TICK_MS = 30_000;

/** The memory tick's model work (AskScreen), once a tick, over [minutes] of a clock moved by hand. */
async function idleFor(minutes: number) {
  const nowSpy = jest.spyOn(Date, 'now');
  let now = 1_000_000;
  nowSpy.mockImplementation(() => now);
  try {
    for (let t = 0; t < (minutes * 60_000) / TICK_MS; t++) {
      await photos.describeOnePhoto(false);
      await facts.inferFactsIfIdle();
      await follow.inferFollowupsIfIdle();
      now += TICK_MS;
    }
  } finally {
    nowSpy.mockRestore();
  }
}

beforeAll(async () => {
  await llm.ensureLlm();
});

beforeEach(() => {
  mockPasses.length = 0;
  budget.resetBackgroundBudget();
  mockLines = [{ id: 1, text: 'My dog is called Rex', at: 1 }];
  mockFollowLines = [{ id: 2, text: 'I need to call the dentist on Monday', at: 1 }];
  mockPhotos = [{ id: 3, photoPath: '/photo.jpg' }];
});

test('ten idle minutes on the battery: no model pass, with lines and photos waiting', async () => {
  mockCharging = false;
  await idleFor(10);
  expect(mockPasses).toEqual([]);
  // Nothing was lost: the work waits for the charger.
  expect(mockLines).toHaveLength(1);
  expect(mockPhotos).toHaveLength(1);
});

test('on the charger each batch is read once, never again and again', async () => {
  mockCharging = true;
  await idleFor(10);
  // One photo, one facts pass and its two checks, one follow-ups pass: then nothing left to read.
  expect(mockLines).toHaveLength(0);
  expect(mockFollowLines).toHaveLength(0);
  expect(mockPhotos).toHaveLength(0);
  expect(mockPasses.filter((p) => p.startsWith('Below are things I said'))).toHaveLength(1);
  expect(mockPasses).toHaveLength(5);
});

test('the deferrable kinds are the memory passes; Listen’s live passes are not among them', () => {
  expect([...budget.DEFERRABLE_KINDS].sort()).toEqual(['checks', 'facts', 'followups', 'photos']);
  // A later step of a job already allowed is never held back for the gap after the job's first pass.
  const b = new budget.BackgroundBudget();
  b.record(0, 5_800, 'facts');
  expect(b.refusal(5_900, 'cool', 'checks')).toBeNull();
  expect(b.refusal(5_900, 'cool', 'facts')).toBe('just ran');
  expect(b.refusal(5_900, 'hot', 'checks')).toBe('phone hot');
});
