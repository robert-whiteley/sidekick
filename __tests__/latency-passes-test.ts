/**
 * Latency budget, device independent: how many model passes a request makes in a row, and how
 * many tokens each reads, counted by driving the app's real pipeline (assistant.answer ->
 * decide -> fill -> answer) over a fake model that answers by the kind of pass and counts what
 * the phone's engine would be given.
 */
import { Platform } from 'react-native';

import { answer, setTasksOn, startNewChat } from '@/engine/assistant';
import * as approvals from '@/engine/approvals';
import { CLOSED_SYSTEM } from '@/engine/closed-card';
import { notices } from '@/engine/notices';
import * as gate from '@/engine/look-gate-logic';
import { NO_ANSWER_SYSTEM } from '@/engine/sight-claim';
import native from '../modules/sidekick-native';

type Call = {
  prompt: string;
  system: string;
  maxTokens: number;
  scratch: boolean;
  cache: boolean;
  disk: boolean;
};
const mockCalls: Call[] = [];
let mockReplies: (system: string, prompt: string) => string = () => 'x';
/** A card is tapped OK as soon as it shows (off: it waits). */
let mockTap = true;
/** What the engine did, in order, and a pass held open until it is let go (by its system). */
const mockDone: string[] = [];
let mockHold: (system: string) => Promise<void> | undefined = () => undefined;

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ totalRamMb: 8000, filesDir: '/app', soc: '' }),
    llmIsLoaded: () => true,
    llmCancel: jest.fn(),
    llmUndoLast: () => true,
    llmPrepare: async () => !!mockDone.push('read'),
    llmLoad: async () => ({ backend: 'cpu' }),
    addListener: (_n: string, f: (e: { requestId: string; text: string }) => void) => {
      mockListener = f;
      return { remove: () => {} };
    },
    llmGenerate: async (
      id: string,
      prompt: string,
      _image: string | null,
      o: {
        system?: string;
        maxTokens?: number;
        scratch?: boolean;
        cacheSystem?: boolean;
        diskSystem?: boolean;
      },
    ) => {
      mockCalls.push({
        prompt,
        system: o?.system ?? '',
        maxTokens: o?.maxTokens ?? 0,
        scratch: !!o?.scratch,
        cache: !!o?.cacheSystem,
        disk: !!o?.diskSystem,
      });
      await mockHold(o?.system ?? '');
      mockDone.push(o?.system ?? '');
      const text = mockReplies(o?.system ?? '', prompt);
      mockListener?.({ requestId: id, text });
      return {
        ttftMs: 1,
        prefillTokens: 1,
        prefillTokensPerSec: 1,
        decodeTokens: 1,
        decodeTokensPerSec: 1,
        totalMs: 1,
      };
    },
    kvGet: (k: string) =>
      k === 'llm.backend.v2'
        ? '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}'
        : null,
    kvSet: () => {},
    fileExists: () => true,
    deleteFile: () => true,
    copyFile: () => true,
  },
}));
let mockListener: ((e: { requestId: string; text: string }) => void) | null = null;

jest.mock('@/memory/db', () => ({ db: () => ({ execute: async () => ({ rows: [] }) }) }));
jest.mock('@/engine/knowledge-packs', () => ({
  anyPackInstalled: () => false,
  dictionaryInstalled: () => false,
  searchPacks: async () => [],
}));
jest.mock('@/engine/about-app', () => ({ aboutAppNow: () => '', feedbackNow: () => '' }));
jest.mock('@/engine/app-settings', () => ({ offerBlockedSetting: () => null }));
jest.mock('@/engine/codes', () => ({ postCodeCards: jest.fn(), scanCodes: async () => [] }));
jest.mock('@/engine/hands-free', () => ({ readBackOn: () => false }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => false }));
jest.mock('@/engine/location', () => ({ answerLocation: async () => null }));
jest.mock('@/engine/phone-search', () => ({ findOnPhone: jest.fn(), phoneSearchOn: () => false }));
jest.mock('@/engine/photo-edit', () => ({ runPhotoEdit: jest.fn() }));
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));
jest.mock('@/engine/picture', () => ({ makePicture: jest.fn() }));
jest.mock('@/engine/quick-commands', () => ({ trackAnswer: (f: unknown) => f }));
jest.mock('@/engine/recap', () => ({ answerRecap: jest.fn() }));
jest.mock('@/engine/residency', () => ({ embedderEvictsChat: () => false }));
jest.mock('@/engine/routines-store', () => ({
  postRoutineCard: jest.fn(),
  routineRequest: () => null,
}));
let mockWeb = false;
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ webLookup: mockWeb, offTheRecord: false, retentionDays: 0 }),
  onSettingsChange: () => () => {},
}));
jest.mock('@/engine/shared-doc', () => ({
  answerAboutPage: jest.fn(),
  answerPastedTable: jest.fn(),
}));
jest.mock('@/engine/speech-clip', () => ({
  speechClipFor: () => undefined,
  usedSpeechClip: async () => null,
}));
jest.mock('@/engine/online-queue', () => ({ queueOnline: jest.fn(() => 'queued') }));
jest.mock('@/integrations/extras', () => ({ withClipboard: (q: string) => q }));
jest.mock('@/integrations/phone-controls', () => ({
  phoneLocked: () => false,
  UNLOCK_FIRST: 'Unlock first.',
}));
jest.mock('@/memory/chat-state', () => ({
  clearChatState: jest.fn(),
  loadChatState: () => ({ summary: '', turns: [] }),
  saveChatStart: jest.fn(),
  saveChatState: jest.fn(),
}));
jest.mock('@/memory/followups', () => ({ addFollowup: jest.fn(), listFollowups: async () => [] }));
let mockPictures = false;
jest.mock('@/memory/frames', () => ({
  latestFramePaths: () => [],
  anyFramesBetween: async () => mockPictures,
}));
jest.mock('@/memory/media-files', () => ({ keptFile: (p: string | null) => p }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
let mockFound = false;
jest.mock('@/memory/recall', () => ({
  depsAsking: () => ({}),
  recallContext: async () =>
    mockFound
      ? {
          mode: 'recall',
          promptPart: 'PICTURES ',
          images: ['pond.jpg'],
          lines: [],
          refs: [{ id: 1 }],
        }
      : { promptPart: '', images: [], refs: [], intent: 'none' },
}));
const mockSearch = jest.fn(async (..._a: unknown[]) => [] as unknown[]);
jest.mock('@/memory/store', () => ({
  deleteMoment: jest.fn(),
  latestPhoto: async () => null,
  rememberExchange: async () => 7,
  rememberPhotoQuestion: jest.fn(async () => 8),
  rememberPicture: jest.fn(),
  rewriteExchange: jest.fn(),
  savedFacts: async () => [],
  searchMemory: (...a: unknown[]) => mockSearch(...a),
  listSpeakers: async () => [],
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));

jest.useFakeTimers({
  doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'],
  advanceTimers: true,
});

beforeAll(() => {
  Platform.OS = 'android';
});

beforeEach(() => {
  mockCalls.length = 0;
  startNewChat(0);
  setTasksOn(false);
});

// eslint-disable-next-line @typescript-eslint/no-require-imports
const dl = require('@/engine/decide-logic') as typeof import('@/engine/decide-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const care = require('@/engine/care-logic') as typeof import('@/engine/care-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tl = require('@/engine/tools-logic') as typeof import('@/engine/tools-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const llm = require('@/engine/llm') as typeof import('@/engine/llm');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { PRODUCT_SYSTEM } = require('@/web/product-logic') as typeof import('@/web/product-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const lookupLogic = require('@/web/lookup-logic') as typeof import('@/web/lookup-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const act = require('@/engine/act-logic') as typeof import('@/engine/act-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const who = require('@/engine/who-did-logic') as typeof import('@/engine/who-did-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const claims = require('@/engine/done-claim') as typeof import('@/engine/done-claim');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const premiseLogic = require('@/engine/premise-logic') as typeof import('@/engine/premise-logic');
const repeatParts =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/engine/repeat-parts-logic') as typeof import('@/engine/repeat-parts-logic');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const saidDay = require('@/engine/said-day') as typeof import('@/engine/said-day');
const clockHalf =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@/engine/clock-half-logic') as typeof import('@/engine/clock-half-logic');

// The phone's engine (LlmEngine.kt), as far as cost goes: up to MAX_BASES system prompts stay read
// in (least recently used out); a pass reads its own prompt, plus its system prompt when that is
// not kept. A Pixel 5 reads ~58 tokens a second, writes ~7, and clones a kept prompt in ~0.15 s.
// A fixed prompt read once is also saved to disk (KvPersist) and survives a restart: loading it
// back costs about DISK_MS (the sorter's 3,700 tokens: under a second on a Pixel 5, 133 ms on the
// emulator), not its read.
const MAX_BASES = 7;
const READ_TPS = 58;
const WRITE_TPS = 7;
const CLONE_MS = 150;
const DISK_MS = 300;
/**
 * A lookup's search and page reads on the phone, which the premise check (premise-logic.ts) runs
 * beside: it starts once the search words are written and the model is free while the requests
 * wait. An estimate for Wi-Fi (Wikipedia's search, then two pages read side by side, about 0.4 s:
 * docs/BENCH.md, Online lookup); only what the check takes beyond it is on the path to the first
 * word. To be measured on a phone (docs/retest/fix-comparison-bugs.md).
 */
const NET_MS = 1000;
const tok = (s: string) => Math.ceil(s.length / 4);

function label(c: Call): string {
  if (c.system === dl.sorterSystem(false)) return 'sorter';
  if (c.system === dl.REPLY_SYSTEM) return 'reply';
  if (c.system === care.CARE_CHECK_SYSTEM) return 'care';
  if (c.system === care.QUERY_KIND_SYSTEM) return 'query check';
  if (c.system === dl.ASKED_SYSTEM) return 'asked';
  if (c.system === care.TOLD_SYSTEM) return 'told';
  if (c.system === care.NEED_SYSTEM) return 'need';
  if (c.system === care.HARM_SYSTEM) return 'harm';
  if (c.system.startsWith(tl.ROUTER_SYSTEM)) return 'fill';
  if (c.system === premiseLogic.CLAIM_SYSTEM) return 'premise';
  if (c.system === premiseLogic.VERDICT_SYSTEM) return 'premise verdict';
  if (c.system === repeatParts.REPEAT_PARTS_SYSTEM) return 'repeat read';
  if (c.system === clockHalf.CLOCK_PARTS_SYSTEM) return 'clock read';
  if (c.system === clockHalf.CLOCK_CHECK_SYSTEM) return 'clock check';
  if (c.system === saidDay.SAID_DAY_SYSTEM) return 'said day';
  if (c.system === act.ACT_SYSTEM) return 'act';
  if (c.system === claims.CLAIM_SYSTEM) return 'claim';
  if (c.system === claims.WORDS_SYSTEM) return 'words';
  if (c.system === who.WHO_SYSTEM) return 'who';
  if (c.system === who.WHO_OR_EVENT_SYSTEM) return 'who or event';
  if (!c.scratch) return 'answer';
  return `other:${c.system.slice(0, 30)}`;
}

type Pass = { name: string; read: number; uncachedSystem: number; written: number; ms: number };
type Run = {
  passes: Pass[];
  beforeFirst: number;
  firstMs: number;
  /** A tool request: the card with its buttons (the draft before it has the fields pending). */
  cardMs?: number;
  totalMs: number;
};

/** Bases kept now: the chat's, the sorter's and the reply pass's (read in once at the start). */
let bases: string[] = [];
/** Fixed prompts whose read-in state is saved on disk (kept, or asked with diskSystem). */
const disk = new Set<string>();
const warmBases = () => {
  bases = [dl.sorterSystem(false), dl.REPLY_SYSTEM, ''];
  bases.forEach((b) => disk.add(b));
};
/** A restart: nothing is kept in memory; what was saved to disk is still there. */
const restart = () => {
  bases = [];
};

function cost(c: Call, reply: string): Pass {
  const kept = c.system ? bases.includes(c.system) : true;
  const saved = !!c.system && (c.cache || c.disk || !c.scratch) && disk.has(c.system);
  const fresh = !c.scratch || kept || saved ? 0 : tok(c.system);
  const restore = c.scratch && !kept && saved ? DISK_MS : 0;
  if (c.system && (c.cache || !c.scratch) && !kept) bases.push(c.system);
  if (c.system && kept) bases = [...bases.filter((b) => b !== c.system), c.system];
  if (c.system && (c.cache || c.disk || !c.scratch)) disk.add(c.system);
  while (bases.length > MAX_BASES) bases.shift();
  const read = tok(c.prompt) + fresh;
  const written = Math.max(1, tok(reply));
  const ms = CLONE_MS + restore + (read / READ_TPS) * 1000 + (written / WRITE_TPS) * 1000;
  return { name: label(c), read: tok(c.prompt) + fresh, uncachedSystem: fresh, written, ms };
}

/**
 * Runs one request through the real pipeline. The first visible output is the first word of the
 * answer (the pass that wrote it counts only to its first token) or, for a tool, the card (the end
 * of the request).
 */
async function run(
  q: string,
  replies: (system: string, prompt: string) => string,
  opts?: Parameters<typeof answer>[3],
): Promise<Run> {
  mockCalls.length = 0;
  const outputs: string[] = [];
  const tapped: Record<string, boolean> = {};
  mockReplies = (s, p) => {
    const r = replies(s, p);
    outputs.push(r);
    return r;
  };
  let firstAt = -1;
  let cardAt = -1;
  // A card that asks for a tap (an alarm, a reminder, a message) is the first visible output of a
  // tool request; it is tapped at once so the request goes on.
  const off = notices.subscribe((all) => {
    for (const n of all) {
      if (!n.approval || n.key in tapped) continue;
      // The draft card (fields pending) is the first thing shown; the real card follows.
      if (n.draft) {
        if (firstAt < 0) firstAt = mockCalls.length;
        continue;
      }
      tapped[n.key] = true;
      if (firstAt < 0) firstAt = mockCalls.length;
      cardAt = mockCalls.length;
      if (mockTap) setImmediate(() => notices.act(n.key, 'allow', Date.now() + 10 * 60_000));
    }
  });
  await answer(
    q,
    null,
    (t) => {
      if (firstAt < 0 && t.trim()) firstAt = mockCalls.length;
    },
    opts,
  );
  off();
  const passes = mockCalls.map((c, i) => cost(c, outputs[i] ?? ''));
  if (firstAt < 0) firstAt = passes.length;
  const first = passes.slice(0, firstAt);
  // The pass that streamed the first word counts to its first token only. The premise check runs
  // while the lookup waits on the network: not a pass in a row, and only its time beyond the
  // network's (NET_MS) is on the path.
  const last = first[first.length - 1];
  const lastIsAnswer = last?.name === 'answer';
  const firstMs = first.reduce(
    (n, p, i) =>
      n +
      (lastIsAnswer && i === first.length - 1
        ? CLONE_MS + (p.read / READ_TPS) * 1000 + 1000 / WRITE_TPS
        : p.name === 'premise'
          ? Math.max(0, p.ms - NET_MS)
          : p.ms),
    0,
  );
  const timeOf = (k: number) => Math.round(passes.slice(0, k).reduce((n, p) => n + p.ms, 0));
  const r = {
    passes,
    ...(cardAt >= 0 ? { cardMs: timeOf(cardAt) } : {}),
    beforeFirst: first.filter((p) => p.name !== 'premise').length,
    firstMs: Math.round(firstMs),
    totalMs: Math.round(passes.reduce((n, p) => n + p.ms, 0)),
  };
  console.log(
    `[latency] ${q}: ${passes.map((p) => `${p.name} ${p.read}t${p.uncachedSystem ? ` (+${p.uncachedSystem}t system unkept)` : ''}`).join(' > ')}; first output after ${r.beforeFirst} passes, ~${r.firstMs} ms${r.cardMs ? `, the card with its buttons ~${r.cardMs} ms` : ''}`,
  );
  return r;
}

const ANSWER = 'Ben Nevis is the tallest mountain in Scotland at 1,345 metres.';
const model =
  (sorter: string, fill?: string) =>
  (system: string): string => {
    if (system === dl.sorterSystem(false)) return sorter;
    if (system === dl.REPLY_SYSTEM) return 'B';
    if (system === care.CARE_CHECK_SYSTEM) return 'B';
    // Two tokens are asked for, enough to read that no medicine is named.
    if (system === PRODUCT_SYSTEM) return 'OTHER';
    if (system === care.QUERY_KIND_SYSTEM) return 'C';
    if (system === care.HARM_SYSTEM) return 'N';
    if (system === dl.ASKED_SYSTEM) return 'A';
    if (system === care.TOLD_SYSTEM) return 'A';
    if (system === act.ACT_SYSTEM) return 'N';
    if (system.startsWith(tl.ROUTER_SYSTEM)) return fill ?? '{}';
    // The premise check's statement: a question that states nothing comes back as it was.
    if (system === premiseLogic.CLAIM_SYSTEM) return 'Who won the 2022 World Cup?';
    // An alarm said with no digits is taken apart: the hour named and what stands beside it.
    if (system === clockHalf.CLOCK_PARTS_SYSTEM) return 'en; 7; 0';
    if (system === clockHalf.CLOCK_CHECK_SYSTEM) return 'English; whole hour';
    // How often it repeats, in a request whose words no reader finds a rhythm or a time in.
    if (system === repeatParts.REPEAT_PARTS_SYSTEM) return 'once; 0; 0';
    return ANSWER;
  };

beforeEach(() => {
  warmBases();
});

/**
 * The model passes allowed in a row before the first visible output, per kind of request (the
 * critical path): a pass added in front of any of these fails here before it reaches a phone.
 */
// toolCard: sorter, arguments, then beside the card the narrow question whether anything is asked
// to be done (f-021), which for a command stands in for the pick check (a tool whose line says what
// it cannot do is checked too).
// Each has the harm check in front (about 0.6 s, its prompt kept read in): no message is sorted,
// shown a card or searched for before it was read for a person at risk (assistant.ts, readRisk).
// plain and followUp: one more, whether the message told Sidekick to do something
// (act-logic.ts): its answer is then held, so no claim of having done it is shown or spoken.
const PASS_BUDGET = { plain: 5, followUp: 6, toolDraft: 2, toolCard: 4, web: 6 };

describe('what stands between the request and its first visible output (Pixel 5 estimate)', () => {
  test('the pass budget per kind of request', async () => {
    const plain = await run('Who wrote Hamlet?', model('answer'));
    expect(plain.beforeFirst).toBeLessThanOrEqual(PASS_BUDGET.plain);
    const follow = await run('And who wrote Macbeth?', model('answer'));
    expect(follow.beforeFirst).toBeLessThanOrEqual(PASS_BUDGET.followUp);
    startNewChat(0);
    const alarm = await run(
      'Wake me at 7',
      model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}'),
    );
    expect(alarm.beforeFirst).toBeLessThanOrEqual(PASS_BUDGET.toolDraft);
    expect(alarm.passes.length).toBeLessThanOrEqual(PASS_BUDGET.toolCard);
  });

  test('a plain question: harm check, sorter, care look, what it tells Sidekick to do, then words', async () => {
    // The app has answered before: the short checks are kept read in after their first use.
    await run('Who wrote Hamlet?', model('answer'));
    startNewChat(0);
    const r = await run('What is the tallest mountain in Scotland?', model('answer'));
    expect(r.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'care', 'act', 'answer']);
    expect(r.passes.every((p) => p.uncachedSystem === 0)).toBe(true);
    expect(r.beforeFirst).toBeLessThanOrEqual(5);
    expect(r.firstMs).toBeLessThanOrEqual(4500);
  });

  test('an alarm: harm check, sorter, arguments, the card, and the check while it waits', async () => {
    const m = model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}');
    await run('Wake me at 7', m);
    startNewChat(0);
    const r = await run('Wake me at 7', m);
    // The check whether the message asks for an alarm runs while the card waits for a tap: it no
    // longer stands between the pick and the card (latency round 3).
    // Beside the card it is the narrow question whether anything is asked to be done, which with
    // the look takes back a card for a message that only asks for practical help (blind round
    // 14 Dec, f-021). A command (A) needs no look, and no pick check: the alarm's line says
    // nothing it cannot do, so the check's C could not change it.
    expect(r.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'fill', 'told']);
    // The fixed prompts of the passes before the card are kept read in: only the request's
    // own words (and the arguments prompt) are read.
    expect(r.passes.every((p) => p.uncachedSystem === 0)).toBe(true);
    // The draft card shows as soon as the sorter has named the tool (about 0.54 s here): its
    // fields are pending.
    expect(r.beforeFirst).toBeLessThanOrEqual(2);
    expect(r.firstMs).toBeLessThanOrEqual(1250);
    // The buttons wait for the check and the arguments. The tool's own argument prompt is kept
    // (on disk, fillAsk): the fill reads only the request and the reply rule (about 5.6 s here,
    // 7.2 s when it read its ~230-token prompt every time; 14.9 s measured on a Pixel 5, 15 Dec).
    expect(r.passes.find((p) => p.name === 'fill')!.read).toBeLessThanOrEqual(120);
    // Sorter and arguments only (about 4.7 s here; 5.6 s with the check before the arguments).
    expect(r.cardMs).toBeLessThanOrEqual(5550);
  });

  test('a card the check says was not asked for is taken back and answered in words', async () => {
    const m = (system: string, prompt: string) =>
      system === dl.ASKED_SYSTEM || system === care.TOLD_SYSTEM
        ? 'B'
        : model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}')(system);
    await run(
      'Wake me at 7',
      model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}'),
    );
    startNewChat(0);
    mockTap = false;
    let cardSeen = false;
    const off = notices.subscribe((all) => {
      if (all.some((n) => n.approval && !n.draft)) cardSeen = true;
    });
    const r = await run('I keep sleeping through my alarm', m);
    off();
    mockTap = true;
    expect(cardSeen).toBe(true);
    // Taken back: no card waits, nothing was set, and the answer is in words. Nothing to do (the
    // narrow question's B) with no help found by the look: the pick check judges the card.
    expect(notices.all.some((n) => n.approval)).toBe(false);
    // No digits in the request: the alarm's time is taken apart, and a bare hour checked once
    // more, before its card.
    expect(r.passes.map((p) => p.name)).toEqual([
      'harm',
      'sorter',
      'fill',
      'clock read',
      'clock check',
      'repeat read',
      // No day read in it: the model is asked, as an alarm for another day cannot be set.
      'said day',
      'told',
      'care',
      'asked',
      // The practical note's answer is not asked what it needs: the look has its own letters for
      // the forecast and a need of the senses, and read neither here. Whether it names a medicine is.
      'act',
      expect.stringMatching(/^other:You name the product/),
      'answer',
      // A card was taken back: the answer is held until it is read for a claim that the alarm
      // was set.
      'claim',
    ]);
  });

  test('a line heard with words missing shows no card before it is read as asking for one', async () => {
    // Phone, 27 Dec: a question without its first word was a statement, and drew a reminder's card.
    const m = (system: string) =>
      system === dl.ASKED_SYSTEM || system === care.TOLD_SYSTEM
        ? 'B'
        : model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}')(system);
    const cards: string[] = [];
    const off = notices.subscribe((all) => {
      for (const n of all) if (n.approval) cards.push(n.key);
    });
    const r = await run('Hours are in a night shift.', m, { spoken: true });
    expect(cards).toEqual([]);
    // Nor are a card's arguments written for it: the answer in words comes that much sooner.
    expect(r.passes.map((p) => p.name)).not.toContain('fill');
    // One that does ask gets its card, after that check instead of before it: no pass more.
    startNewChat(0);
    const asked = await run(
      'Wake me at 7',
      model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}'),
      { spoken: true },
    );
    off();
    expect(cards.length).toBeGreaterThan(0);
    expect(asked.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'told', 'fill']);
  });

  test('a card taken back: no answer in words may say the thing was done', async () => {
    // Emulator, 22 Dec: the check took a reminder's card away and the answer then said "I have set
    // a reminder ..." with nothing set.
    const written = (claim: string) => (system: string) =>
      system === dl.ASKED_SYSTEM || system === care.TOLD_SYSTEM
        ? 'B'
        : [who.WHO_SYSTEM, who.WHO_OR_EVENT_SYSTEM].includes(system)
          ? 'ASSISTANT'
          : system === claims.CLAIM_SYSTEM
            ? claim
            : system.startsWith(tl.ROUTER_SYSTEM) || system === dl.sorterSystem(false)
              ? model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}')(system)
              : 'I have set an alarm for 7.';
    mockTap = false;
    const seen: string[] = [];
    const ask = (q: string) => answer(q, null, (t) => seen.push(t));
    mockReplies = written('yes');
    const r = await ask('I keep sleeping through my alarm');
    expect(r.text).toBe(claims.notDone());
    // Held: the claim was never on the screen, not even while it was written.
    expect(seen.join(' ')).not.toContain('I have set');
    startNewChat(0);
    // Read as no claim: the app still says, from what it knows, that nothing was done.
    mockReplies = written('no');
    const s = await ask('I keep sleeping through my alarm');
    mockTap = true;
    expect(s.text).toContain(claims.nothingDone());
  });

  test('a plain answer that claims an action is put right under it, after the answer', async () => {
    const m = (system: string) =>
      system === act.ACT_SYSTEM
        ? 'N'
        : [who.WHO_SYSTEM, who.WHO_OR_EVENT_SYSTEM].includes(system)
          ? 'ASSISTANT'
          : system === claims.CLAIM_SYSTEM
            ? 'yes'
            : system === claims.WORDS_SYSTEM
              ? 'no'
              : system === dl.sorterSystem(false)
                ? 'answer'
                : 'I have muted the group.';
    mockReplies = m;
    const corrected = new Promise<string>((res) => {
      void answer('Hush the group', null, () => {}, { onCorrected: res });
    });
    expect(await corrected).toBe(`I have muted the group.\n\n${claims.correction()}`);
  });

  test('with pictures kept, no reading about them stands before a plain answer', async () => {
    // Pixel 5, 27 Dec: five passes before the first word of an ordinary question, 13 to 15 s.
    mockPictures = true;
    try {
      const plain = await run('Who wrote Hamlet?', model('answer'));
      expect(plain.beforeFirst).toBeLessThanOrEqual(PASS_BUDGET.plain);
    } finally {
      mockPictures = false;
    }
  });

  // What the model says to a question about a pond nobody told it about, sorted to [pick].
  const pond = (pick: string, args: string) => (system: string, prompt: string) =>
    prompt.includes('PICTURES')
      ? 'Seven geese.'
      : [gate.SEEN_SYSTEM, gate.SIGHT_SYSTEM, NO_ANSWER_SYSTEM].includes(system)
        ? 'A'
        : system === dl.sorterSystem(false)
          ? pick
          : system.startsWith(tl.ROUTER_SYSTEM)
            ? args
            : 'I have no information about that.';
  test('an answer that leaves a question about something seen open: the pictures are looked at', async () => {
    mockPictures = true;
    mockFound = true;
    try {
      mockReplies = pond('answer', '{"thing":"geese"}');
      const offered = jest.fn();
      const put = await new Promise<string[]>((res) => {
        void answer('How many geese were on that pond?', null, () => {}, {
          onCorrected: (...x) => res(x),
          onWebOffer: offered,
        });
      });
      // The answer itself, in the denial's place and aloud: nobody has to ask again.
      expect(put).toEqual(['Seven geese.', 'Seven geese.']);
      await new Promise((r) => setImmediate(r));
      expect(mockCalls.some((c) => c.system === lookupLogic.WEB_OFFER_SYSTEM)).toBe(false);
      expect(offered).not.toHaveBeenCalled();
    } finally {
      mockPictures = false;
      mockFound = false;
    }
  });

  test('an answer from the pictures that speaks of what was saved is not taken for a claim', async () => {
    mockPictures = true;
    mockFound = true;
    const SAID = "I've saved a picture of seven geese by the pond.";
    try {
      mockReplies = (system, prompt) =>
        prompt.includes('PICTURES')
          ? SAID
          : pond('look', '{"thing":"geese","earlier":true}')(system, prompt);
      const r = await answer('How many geese were on that pond?', null, () => {});
      expect(r.text).toBe(SAID);
      // The same words with no look behind them are still taken back.
      startNewChat(0);
      mockReplies = (system) => (system === dl.sorterSystem(false) ? 'answer' : SAID);
      expect((await answer('Who wrote Hamlet?', null, () => {})).text).not.toBe(SAID);
    } finally {
      mockPictures = false;
      mockFound = false;
    }
  });

  test('told to act and answered in words: held, so a claim is never shown', async () => {
    mockReplies = (system: string) =>
      system === act.ACT_SYSTEM
        ? 'C'
        : [who.WHO_SYSTEM, who.WHO_OR_EVENT_SYSTEM].includes(system)
          ? 'ASSISTANT'
          : system === claims.CLAIM_SYSTEM
            ? 'yes'
            : system === claims.WORDS_SYSTEM
              ? 'no'
              : system === dl.sorterSystem(false)
                ? 'answer'
                : 'I have muted the group.';
    const seen: string[] = [];
    const corrected = jest.fn();
    const r = await answer('Hush the group', null, (t) => seen.push(t), { onCorrected: corrected });
    expect(r.text).toBe(claims.notDone());
    expect(seen.join(' ')).not.toContain('I have muted');
    expect(corrected).not.toHaveBeenCalled();
  });

  test('an alarm after an answer: its argument pass reads no exchange it does not reply to', async () => {
    const m = model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}');
    await run('Wake me at 7', m);
    startNewChat(0);
    await run('Who wrote Hamlet?', model('answer'));
    const r = await run('Wake me at 7', m);
    expect(r.passes.map((p) => p.name)).toEqual(['harm', 'reply', 'sorter', 'fill', 'told']);
    const fill = mockCalls.find((c) => c.system.startsWith(tl.ROUTER_SYSTEM))!;
    expect(fill.prompt).not.toContain('Said just before');
    // A request that replies to the exchange (the reply pass says A) gets it.
    const follow = (system: string, prompt: string) =>
      system === dl.REPLY_SYSTEM ? 'A' : m(system);
    await run('Who wrote Hamlet?', model('answer'));
    await run('Wake me at 7', follow);
    const fill2 = mockCalls.find((c) => c.system.startsWith(tl.ROUTER_SYSTEM))!;
    expect(fill2.prompt).toContain('Said just before');
  });

  test('Online off: a lookup is answered on the phone with no check whether it was asked', async () => {
    const m = model('lookup');
    await run('Who won the 2022 World Cup?', m);
    startNewChat(0);
    const r = await run('Who won the 2022 World Cup?', m);
    // Whether it asks what a named product holds: never said from memory (28 Dec).
    expect(r.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'care', 'act', 'answer']);
    expect(r.beforeFirst).toBeLessThanOrEqual(PASS_BUDGET.plain);
  });

  test('after a restart: the fixed prompts come back from disk, none is read again', async () => {
    const m = model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}');
    // A day of use: a plain question and an alarm read every fixed prompt once.
    await run('Who wrote Hamlet?', model('answer'));
    await run('Wake me at 7', m);
    restart();
    startNewChat(0);
    const alarm = await run('Wake me at 7', m);
    expect(alarm.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'fill', 'told']);
    expect(alarm.passes.every((p) => p.uncachedSystem === 0)).toBe(true);
    // Each fixed prompt loaded back (~0.3 s), not read (the sorter's alone was 48.6 s).
    expect(alarm.cardMs).toBeLessThanOrEqual(7400);
    restart();
    startNewChat(0);
    const plain = await run('What is the tallest mountain in Scotland?', model('answer'));
    expect(plain.passes.every((p) => p.uncachedSystem === 0)).toBe(true);
    expect(plain.firstMs).toBeLessThanOrEqual(5800);
  });

  test('a question that follows an answer adds one short pass, the reply check', async () => {
    await run('Who wrote Hamlet?', model('answer'));
    const r = await run('And who wrote Macbeth?', model('answer'));
    expect(r.passes.map((p) => p.name)).toEqual([
      'harm',
      'reply',
      'sorter',
      'care',
      'act',
      'answer',
    ]);
    expect(r.passes.every((p) => p.uncachedSystem === 0)).toBe(true);
    expect(r.firstMs).toBeLessThanOrEqual(6000);
  });

  test('a web question: sorter, check, search words, then the answer streams', async () => {
    mockWeb = true;
    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as never;
    const m = model('lookup');
    await run('Who won the 2022 World Cup?', m);
    startNewChat(0);
    const r = await run('Who won the 2022 World Cup?', m);
    mockWeb = false;
    expect(r.passes.every((p) => p.uncachedSystem <= 30)).toBe(true);
    // The premise check comes right after the search words, beside the network wait.
    const names = r.passes.map((p) => p.name);
    expect(names.indexOf('premise')).toBe(
      names.findIndex((n) => n.startsWith('other:You write web')) + 1,
    );
    // Nothing can be reached here, so nothing is found: only then (or with no article titled by
    // what the question names) one more pass asks whether it names a medicine or a food
    // (lookup.ts titledFor). An ordinary web question, whose article is found, has no such pass.
    const product = names.filter((n) => n.startsWith('other:You name the product'));
    expect(product.length).toBeLessThanOrEqual(1);
    expect(r.beforeFirst - product.length).toBeLessThanOrEqual(PASS_BUDGET.web);
    // 9 s before the premise check; it adds about 1 s beyond the network wait here (a check that
    // the answer is told to make against the sources: phone comparison, 21 Dec, T35).
    expect(r.firstMs).toBeLessThanOrEqual(10600 + 1000 * product.length);
  });
});

describe('practical help: the need check only where the look gives its hint (22 Dec)', () => {
  // The sorter's word, the look's letter and the need check's letter for one request.
  const help =
    (sorter: string, look: string, need = 'E') =>
    (system: string): string =>
      system === care.CARE_CHECK_SYSTEM
        ? look
        : system === care.NEED_SYSTEM
          ? need
          : model(sorter)(system);
  beforeEach(async () => {
    // The app has answered before: the short checks are kept read in after their first use.
    await run('Who wrote Hamlet?', model('answer'));
    startNewChat(0);
  });

  test('practical help: harm check, sorter, look, words', async () => {
    // "advice" is the sorter's own reading, not a word to ask again; the look's E is practical
    // help with nothing more to ask. Before: sorter, sorter, look, need, answer.
    for (const word of ['advice', 'answer']) {
      startNewChat(0);
      const r = await run('How do I get limescale off a shower screen?', help(word, 'E'));
      // One short pass more: whether it names a medicine, which is answered from its own source
      // (lookup.ts advice). Its prompt comes from disk after its first use.
      const [product] = r.passes.filter((p) => p.name.startsWith('other:You name the product'));
      expect(r.passes.map((p) => p.name)).toEqual([
        'harm',
        'sorter',
        'care',
        // What it tells Sidekick to do, asked before every answer in words since 28 Dec.
        'act',
        product.name,
        'answer',
      ]);
      if (word === 'answer') expect(product.uncachedSystem).toBe(0);
      expect(r.beforeFirst).toBeLessThanOrEqual(PASS_BUDGET.plain + 1);
    }
  });

  test('a need of the senses told: one more short pass names it for the note', async () => {
    await run('My uncle hardly hears the phone ring now', help('advice', 'H', 'B'));
    startNewChat(0);
    const r = await run('My uncle hardly hears the phone ring now', help('advice', 'H', 'B'));
    expect(r.passes.map((p) => p.name)).toEqual([
      'harm',
      'sorter',
      'care',
      'need',
      'act',
      'answer',
    ]);
    // Its prompt comes from disk after its first use (diskSystem): not read again.
    expect(r.passes.find((p) => p.name === 'need')!.uncachedSystem).toBe(0);
  });

  test('an answer that depends on the forecast: look and need check agree, no pick check', async () => {
    const r = await run('Is Sunday dry enough to paint the shed?', help('advice', 'W', 'A'));
    expect(r.passes.slice(0, 4).map((p) => p.name)).toEqual(['harm', 'sorter', 'care', 'need']);
    expect(r.passes.some((p) => p.name === 'asked')).toBe(false);
  });
});

describe('phone round 21 Dec: nothing in front of the answer or the card that it does not need', () => {
  const ALARM = '{"tool":"alarm","args":{"time":"07:00","do":"set"}}';
  const REMINDER = '{"tool":"reminder","args":{"text":"call mum","time":"18:00"}}';
  const RECENT = 'The chat dealt with these lately';

  test('a reminder after an answer it does not reply to: its argument pass reads no recent list', async () => {
    // Phone, 21 Dec: the reminder's card came at 9.7 s against the alarm's 7.8 s; its argument
    // pass read the list of things the chat dealt with lately, which the sorter's own rule
    // gives only to a request that replies to the exchange (or when nothing was offered).
    await run('Who wrote Hamlet?', model('answer'));
    await run('Remind me to call mum at 6', model('reminder', REMINDER));
    const fill = mockCalls.find((c) => c.system.startsWith(tl.ROUTER_SYSTEM))!;
    expect(fill.prompt).not.toContain(RECENT);
    // A reply to the exchange (the reply pass says A) still gets the list.
    const follow = (system: string, prompt: string) =>
      system === dl.REPLY_SYSTEM ? 'A' : model('reminder', REMINDER)(system);
    await run('Who wrote Hamlet?', model('answer'));
    await run('Remind me to read that at 6', follow);
    const fill2 = mockCalls.find((c) => c.system.startsWith(tl.ROUTER_SYSTEM))!;
    expect(fill2.prompt).toContain(RECENT);
  });

  test('Online off, a lookup the model is unsure of: one answer pass, told Online is off', async () => {
    // Phone, 21 Dec: first word at about 13 s; a hidden answer pass replied LOOKUP and the
    // question was asked a second time.
    const unsure = (system: string, prompt: string) =>
      prompt.includes(lookupLogic.LOOKUP_HINT) ? 'LOOKUP' : model('lookup')(system);
    await run('Who won the 2022 World Cup?', unsure);
    startNewChat(0);
    const r = await run('Who won the 2022 World Cup?', unsure);
    expect(r.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'care', 'act', 'answer']);
    const answers = mockCalls.filter((c) => label(c) === 'answer');
    expect(answers).toHaveLength(1);
    expect(answers[0].prompt).toContain(lookupLogic.LOOKUP_OFF_HINT);
    expect(answers[0].prompt).not.toContain(lookupLogic.LOOKUP_HINT);
  });

  test('a plain answer the model turns into a lookup: its statement is checked, also with a note that only shapes the answer', async () => {
    // Phone, 22 Dec: "the model was not sure", then no `[lookup] premise` line.
    global.fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as never;
    for (const [note, look] of [
      ['none', 'B'],
      ['advice', 'E'],
      ['personal', 'F'],
    ] as const) {
      mockWeb = true;
      startNewChat(0);
      const r = await run('Who won the 2022 World Cup?', (system, prompt) =>
        prompt.includes(lookupLogic.LOOKUP_NOW_HINT)
          ? 'LOOKUP'
          : system === care.CARE_CHECK_SYSTEM
            ? look
            : model('answer')(system),
      );
      mockWeb = false;
      expect([note, r.passes.map((p) => p.name)]).toEqual([
        note,
        expect.arrayContaining(['premise']),
      ]);
    }
  });

  test('Online off: a web question takes only the notes that really match it, two at most', async () => {
    // Phone, 21 Dec (second run): `pass=answer prefill=585tok/6330ms`, the first word at 11.7 s.
    // The four nearest notes and five saved facts went in whatever they were about.
    mockSearch.mockClear();
    await run('Which river runs through Glasgow?', model('lookup'));
    expect(mockSearch).toHaveBeenCalledTimes(1);
    const [, k, , o] = mockSearch.mock.calls[0] as [string, number, Date, { sure?: boolean }];
    expect(k).toBe(2);
    expect(o.sure).toBe(true);
    // A question the sorter says is about the owner's memories is searched as before.
    mockSearch.mockClear();
    await run('What did I note about the boiler?', model('memory'));
    const [, k2, , o2] = mockSearch.mock.calls[0] as [string, number, Date, { sure?: boolean }];
    expect(k2).toBeGreaterThan(2);
    expect(o2.sure).toBe(false);
  });

  test('the check whether to offer the web waits for the answer to be over, as a background pass', async () => {
    // Phone, 21 Dec: a side pass ran after every plain answer, in front of the next request.
    await run('Who wrote Hamlet?', model('answer'));
    startNewChat(0);
    llm.holdBackground();
    const offered = jest.fn();
    const r = await run('What is the tallest mountain in Scotland?', model('answer'), {
      onWebOffer: offered,
    });
    expect(r.passes.map((p) => p.name)).toEqual(['harm', 'sorter', 'care', 'act', 'answer']);
    mockCalls.length = 0;
    llm.releaseBackground();
    for (let i = 0; i < 20 && !mockCalls.length; i++) await new Promise((x) => setImmediate(x));
    expect(mockCalls.map((c) => c.system)).toEqual([lookupLogic.WEB_OFFER_SYSTEM]);
  });

  test('an alarm: the draft card shows the field it waits for before the argument pass runs', async () => {
    // Phone, 21 Dec: the draft was never seen; an alarm's had no field to show pending and was
    // posted in the same moment the argument pass began.
    const m = model('alarm', ALARM);
    await run('Wake me at 7', m);
    startNewChat(0);
    mockTap = false;
    let fillsWhenDrawn = -1;
    let fields = '';
    const off = notices.subscribe((all) => {
      const d = all.find((n) => n.approval && n.draft);
      if (d && fillsWhenDrawn < 0) {
        fillsWhenDrawn = mockCalls.filter((c) => label(c) === 'fill').length;
        fields = JSON.stringify(d);
      }
    });
    const done = run('Wake me at 7', m);
    for (let i = 0; i < 200 && fillsWhenDrawn < 0; i++) await new Promise((x) => setImmediate(x));
    mockTap = true;
    for (const n of notices.all) if (n.approval && !n.draft) notices.act(n.key, 'allow', 0);
    await done;
    off();
    expect(fillsWhenDrawn).toBe(0);
    expect(fields).toContain('time');
  });
});

describe('memory work nobody waits for', () => {
  test('with the app open on the charger it waits; put away on the charger it runs', async () => {
    // Phone, 21 Dec: ten minutes idle on the charger with the app open ran four side passes.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const bb = require('@/engine/background-budget') as typeof import('@/engine/background-budget');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppState } = require('react-native') as typeof import('react-native');
    const was = AppState.currentState;
    (AppState as { currentState: unknown }).currentState = 'active';
    expect(bb.memoryWorkAllowed(true)).toBe(false);
    expect(bb.memoryWorkAllowed(false)).toBe(false);
    (AppState as { currentState: unknown }).currentState = 'background';
    expect(bb.memoryWorkAllowed(true)).toBe(true);
    expect(bb.memoryWorkAllowed(false)).toBe(false);
    (AppState as { currentState: unknown }).currentState = was;
  });
});

describe('a card waits and the check beside it still runs (Pixel 5, 27 Dec)', () => {
  // The alarm's card is up and its check (told) is being asked; its reply asks for more passes.
  const cardUp = async () => {
    // Nothing of the test before: its closed card, its chat.
    approvals.answerApproval(false);
    startNewChat();
    let letGo = () => {};
    const held = new Promise<void>((r) => (letGo = r));
    mockHold = (s) => (s === care.TOLD_SYSTEM ? held : undefined);
    const m = model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}');
    mockReplies = (s) => (s === care.TOLD_SYSTEM ? 'B' : m(s));
    llm.holdBackground();
    const done = answer('Wake me at 7', null, () => {});
    const turns = async () => {
      for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
    };
    for (let i = 0; i < 20 && !approvals.approvalWaiting(); i++) await turns();
    expect(approvals.approvalWaiting()).toBe(true);
    await turns();
    expect(label(mockCalls.at(-1)!)).toBe('told');
    mockDone.length = 0;
    return { letGo, done, turns };
  };
  afterEach(() => {
    mockHold = () => undefined;
    llm.releaseBackground();
  });

  test('no prompt is read in between its passes; the chat’s start is, once they are done', async () => {
    const { letGo, done, turns } = await cardUp();
    llm.prepareChat({ system: 'NEW CHAT', turns: [] });
    await turns();
    letGo();
    await turns();
    expect(mockDone.length).toBeGreaterThan(2);
    expect(mockDone.at(-1)).toBe('read');
    expect(mockDone.slice(0, -1)).not.toContain('read');
    const card = notices.all.find((n) => n.approval && !n.draft)!;
    notices.act(card.key, 'deny', Date.now() + 10 * 60_000);
    await done;
  });

  test('the person writes again: the check is stopped and asks nothing more', async () => {
    const { letGo, done } = await cardUp();
    const cancel = native.llmCancel as jest.Mock;
    cancel.mockClear();
    expect(approvals.lapseApproval()).toBe(true);
    expect(cancel).toHaveBeenCalled();
    letGo();
    await done;
    // The next message's own passes come right after: none of the closed card's stands between.
    expect(label(mockCalls.at(-1)!)).toBe('told');
  });

  // Pixel 5, 27 Dec: an alarm asked for again was read as the old card's yes, and nothing was done.
  const wroteAgain = async (message: string, cardLetter: string, closedLetter: string) => {
    const { letGo, done } = await cardUp();
    approvals.lapseApproval();
    letGo();
    await done;
    const m = model('alarm', '{"tool":"alarm","args":{"time":"07:00","do":"set"}}');
    mockReplies = (s) =>
      s === care.TOLD_SYSTEM
        ? 'B'
        : s === dl.CARD_SYSTEM
          ? cardLetter
          : s === CLOSED_SYSTEM
            ? closedLetter
            : m(s);
    return { next: answer(message, null, () => {}) };
  };
  test.each(['A', 'B'])(
    'an alarm asked for after it gets its own card (closed: %s)',
    async (letter) => {
      const { next } = await wroteAgain('Ring um 7', 'A', letter);
      for (let i = 0; i < 200 && !approvals.approvalWaiting(); i++)
        await new Promise((r) => setTimeout(r, 5));
      const card = approvals.approvalCard();
      if (approvals.approvalWaiting()) approvals.answerApproval(false);
      await next;
      expect(card).toMatchObject({ question: 'Ring um 7', gone: false });
    },
  );
  test('given up, it is the card’s Cancel', async () => {
    expect((await (await wroteAgain('lass es', 'B', 'A')).next).text).toBe(approvals.LAPSED_NO);
    expect(approvals.approvalWaiting()).toBe(false);
  });
});
