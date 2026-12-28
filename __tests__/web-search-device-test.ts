/**
 * The web-search failures of the Pixel 5 check on 15 Dec (docs/retest/feat-in-app-browser-1215.md
 * and feat-open-sources-1215.md), each driven end to end through the app's own pipeline: the
 * request goes into answer() (assistant.ts), the real sorter (decide.ts) reads a fake model's word,
 * the real lookup (lookup.ts searchWeb, reference-logic.ts, readPages) fetches from a fake web, and
 * the answer prompt the model is given is checked. Only the model, the phone's stores and the
 * network are fakes, so a break anywhere between the sorter's word and the answer shows here.
 */
// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import { Platform } from 'react-native';

import { answer, startNewChat } from '@/engine/assistant';
import { clearJsonCache } from '@/web/lookup';
import { wikimedia, duckduckgoApi } from '@/web/rate-limit';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

// ---------------------------------------------------------------- the fake model

/** The sorter's word for the next request. */
let mockSorterWord = 'lookup';
/** The search pass's line, or null for a pass that is late (as on the Pixel 5, ~5 s). */
let mockQueryLine: string | null = null;
/** The product pass's line (product-logic.ts): the kind and the name. */
let mockProductLine = '';
/** Every prompt the model was given. */
const mockAnswerPrompts: string[] = [];

const mockAskLlm = jest.fn(
  async (
    prompt: string,
    _image: string | null,
    onText: (t: string) => void,
    o?: { system?: string },
  ) => {
    const system = o?.system ?? '';
    mockAnswerPrompts.push(prompt);
    // The sorter's word; every other pass (checks, the answer) gets a plain sentence, which the
    // one-letter checks read as no verdict. Read for a person at risk first: none is.
    const text = /^You sort requests to a phone assistant/.test(system)
      ? mockSorterWord
      : /^What is this message to a phone assistant about/.test(system)
        ? 'N'
        : 'Here is what the sources say [1].';
    onText(text);
    return { text, stats: { totalMs: 1, ttftMs: 1 } };
  },
);

jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, i: string | null, t: (x: string) => void, o?: { system?: string }) =>
    mockAskLlm(p, i, t, o),
  askLlmSide: async (_p: string, system: string) => {
    if (/^You name the product/.test(system)) return mockProductLine;
    if (mockQueryLine == null) return new Promise(() => {});
    return mockQueryLine;
  },
  askLlmAside: async () => '',
  askLlmInBackground: jest.fn(async () => ({ text: '' })),
  answerStopped: () => false,
  backgroundPreemptions: () => 0,
  cancelLlm: () => {},
  ensureLlm: async () => {},
  llmLoadCount: () => 1,
  prepareChat: jest.fn(),
  prepareKept: jest.fn(),
  setChatStartSource: jest.fn(),
  setKeptPromptsSource: jest.fn(),
  SHORT_PROMPT_WHEN_COLD: false,
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
  undoLastTurn: () => {},
}));

// ---------------------------------------------------------------- the fake web

type Reply = { status: number; body: unknown } | 'network-error' | 'hang';
/** What each host answers, by a test of the request's address. */
let mockWeb: [RegExp, Reply][] = [];
const mockRequested: string[] = [];

function fakeFetch(url: string, init?: RequestInit): Promise<Response> {
  mockRequested.push(url);
  const hit = mockWeb.find(([re]) => re.test(url));
  const reply: Reply = hit ? hit[1] : { status: 200, body: {} };
  if (reply === 'network-error') return Promise.reject(new TypeError('Network request failed'));
  if (reply === 'hang')
    return new Promise((_res, rej) =>
      init?.signal?.addEventListener('abort', () => rej(new Error('Aborted'))),
    );
  return Promise.resolve({
    ok: reply.status >= 200 && reply.status < 300,
    status: reply.status,
    url,
    headers: { get: () => null },
    json: async () => reply.body,
    text: async () => JSON.stringify(reply.body),
  } as unknown as Response);
}

jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
}));

// ---------------------------------------------------------------- the phone

const mockKv: Record<string, string> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    getDeviceInfo: () => ({ totalRamMb: 8000, filesDir: '/app' }),
    llmIsLoaded: () => true,
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      if (v === null) delete mockKv[k];
      else mockKv[k] = v;
    },
    fileExists: () => false,
  },
}));
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({
    webLookup: true,
    offTheRecord: false,
    retentionDays: 0,
    searxngUrl: '',
    newsFeeds: [],
  }),
  onSettingsChange: () => () => {},
}));
jest.mock('@/engine/knowledge-packs', () => ({
  anyPackInstalled: () => false,
  dictionaryInstalled: () => false,
  searchPacks: async () => [],
}));
const mockQueue = jest.fn((_kind: string, _q: string) => 'QUEUED-FOR-BACK-ONLINE');
jest.mock('@/engine/online-queue', () => ({
  queueOnline: (k: string, q: string) => mockQueue(k, q),
}));
const mockRunTool = jest.fn();
jest.mock('@/engine/tools', () => ({
  fillTool: async (_q: string, tool: string) => ({ offered: [tool], tool, args: {}, ms: 0 }),
  resolveTimeWithModel: async () => null,
  runTool: (...a: unknown[]) => mockRunTool(...a),
}));
jest.mock('@/engine/about-app', () => ({ aboutAppNow: () => '', feedbackNow: () => '' }));
jest.mock('@/engine/app-settings', () => ({ offerBlockedSetting: () => '' }));
jest.mock('@/engine/codes', () => ({ postCodeCards: jest.fn(), scanCodes: async () => [] }));
jest.mock('@/engine/hands-free', () => ({ readBackOn: () => false }));
jest.mock('@/engine/live-camera', () => ({ liveCameraOn: () => false }));
jest.mock('@/engine/location', () => ({ answerLocation: async () => null }));
jest.mock('@/engine/phone-search', () => ({
  findOnPhone: jest.fn(),
  phoneSearchOn: () => false,
}));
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
jest.mock('@/engine/shared-doc', () => ({
  answerAboutPage: jest.fn(),
  answerPastedTable: jest.fn(),
}));
jest.mock('@/engine/speech-clip', () => ({
  speechClipFor: () => undefined,
  usedSpeechClip: async () => null,
}));
jest.mock('@/engine/agent', () => ({
  planRequest: async () => ({ plan: null, ms: 0, reply: 'no plan' }),
  firstStep: async () => ({ plan: null, ms: 0, reply: 'no plan' }),
  continueSteps: async () => ({ step: null, ms: 0 }),
}));
jest.mock('@/engine/multi', () => ({
  splitRequest: async (q: string) => ({ parts: [q], ms: 0, reply: '1' }),
}));
jest.mock('@/engine/actions', () => ({
  answerReadBack: async () => null,
  autoSend: jest.fn(),
  holdWaitingDraft: jest.fn(),
  beginReadBack: jest.fn(),
  draftSummary: () => '',
  drafts: { latestOpen: () => null },
}));
jest.mock('@/integrations/extras', () => ({ withClipboard: (q: string) => q }));
jest.mock('@/integrations/phone-controls', () => ({
  phoneLocked: () => false,
  UNLOCK_FIRST: 'Unlock first.',
}));
jest.mock('@/integrations/translate', () => ({ translatePrompt: () => '' }));
jest.mock('@/memory/chat-state', () => ({
  clearChatState: jest.fn(),
  loadChatState: () => ({ summary: '', turns: [] }),
  saveChatStart: jest.fn(),
  saveChatState: jest.fn(),
}));
jest.mock('@/memory/followups', () => ({ addFollowup: jest.fn(), listFollowups: async () => [] }));
jest.mock('@/memory/frames', () => ({ latestFramePaths: () => [] }));
jest.mock('@/memory/media-files', () => ({ keptFile: (p: string | null) => p }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
jest.mock('@/memory/recall', () => ({
  recallContext: async () => ({ promptPart: '', images: [], refs: [], intent: 'none' }),
}));
jest.mock('@/memory/store', () => ({
  deleteMoment: jest.fn(),
  latestPhoto: async () => null,
  listSpeakers: async () => [],
  rememberExchange: jest.fn(async () => 7),
  rememberPhotoQuestion: jest.fn(async () => 8),
  rememberPicture: jest.fn(),
  rewriteExchange: jest.fn(),
  savedFacts: async () => [],
  searchMemory: async () => [],
}));
jest.mock('@/web/research', () => ({ research: jest.fn() }));

// ---------------------------------------------------------------- fixtures (trimmed real shapes)

const NUTELLA = {
  code: '3017624010701',
  product_name: 'Nutella',
  brands: 'Nutella,Ferrero',
  quantity: '400 g',
  serving_size: '15 g',
  nutriments: { 'energy-kcal_100g': 539, sugars_100g: 56.3, 'energy-kcal_serving': 80.8 },
};
const IBUPROFEN_LABEL = {
  results: [
    {
      set_id: '7a1e523a-b377-43dc-b231-7591c4c888ea',
      openfda: { brand_name: ['Advil'], generic_name: ['IBUPROFEN'] },
      indications_and_usage: ['Uses temporarily relieves minor aches and pains'],
      stop_use: ['Stop use and ask a doctor if you experience signs of stomach bleeding'],
      warnings: ['Warnings Allergy alert: Ibuprofen may cause a severe allergic reaction'],
    },
  ],
};
const PEANUT_RECALLS = {
  results: [
    {
      product_description: 'Creamy Peanut Butter, 16 oz jar',
      reason_for_recall: 'Potential Salmonella contamination',
      recall_initiation_date: '20261117',
      recalling_firm: 'Example Foods Inc',
      classification: 'Class I',
      status: 'Ongoing',
    },
  ],
};
const NOT_FOUND = { status: 404, body: { error: { code: 'NOT_FOUND' } } } as const;
const WIKI_SEARCH = (title: string) => ({
  status: 200,
  body: { query: { search: [{ title, snippet: `${title} is a thing.` }] } },
});
const WIKI_PAGE = (text: string) => ({
  status: 200,
  body: { query: { pages: [{ extract: text }] } },
});

const OFF_SEARCH = /world\.openfoodfacts\.org\/cgi\/search\.pl/;
const OFF_PRODUCT = /world\.openfoodfacts\.org\/api\/v2\/product\/(\d+)/;
const FDA_LABEL = /api\.fda\.gov\/drug\/label\.json/;
const FDA_RECALL = /api\.fda\.gov\/(food|drug)\/enforcement\.json/;

const realFetch = global.fetch;
beforeAll(() => {
  Platform.OS = 'android';
  global.fetch = fakeFetch as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswerPrompts.length = 0;
  mockRequested.length = 0;
  mockQueryLine = null;
  clearJsonCache();
  wikimedia.reset();
  duckduckgoApi.reset();
  startNewChat(0);
  mockWeb = [
    [OFF_SEARCH, { status: 200, body: { products: [NUTELLA] } }],
    [OFF_PRODUCT, { status: 200, body: { status: 1, product: NUTELLA } }],
    [FDA_LABEL, NOT_FOUND],
    [FDA_RECALL, NOT_FOUND],
    [/wikipedia\.org.*list=search/, WIKI_SEARCH('Peanut butter')],
    [/wikipedia\.org/, WIKI_PAGE('Peanut butter is a food paste. '.repeat(40))],
  ];
});

// The chat plans its idle tidy-up minutes ahead and the lookup has its own time limits: fake
// timers, moved on while a request runs.
jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });

const ask = async (q: string, word: string) => {
  mockSorterWord = word;
  let done = false;
  const p = answer(q, null, () => {}).finally(() => {
    done = true;
  });
  for (let i = 0; i < 200 && !done; i++) await jest.advanceTimersByTimeAsync(250);
  return p;
};
/** Everything the model was given for the request (the answer's prompt among it). */
const lastPrompt = () => mockAnswerPrompts.join('\n');

describe('open sources from the real lookup path (feat-open-sources-1215 rows 1, 2, 4, 5)', () => {
  it('a calorie question: the Open Food Facts record per 100 g is in the answer, first and whole', async () => {
    mockProductLine = 'FOOD: Nutella';
    const r = await ask('how many calories are in Nutella?', 'product');
    expect(mockRequested.some((u) => OFF_SEARCH.test(u) && /search_terms=Nutella&/.test(u))).toBe(
      true,
    );
    expect(lastPrompt()).toContain('Per 100 g: 539 kcal');
    expect(r.web?.[0]).toMatchObject({ name: 'Open Food Facts', title: 'Nutella (Nutella)' });
  });

  it('a medicine question the sorter calls product: the openFDA label is in the answer', async () => {
    mockWeb.unshift([FDA_LABEL, { status: 200, body: IBUPROFEN_LABEL }]);
    mockWeb.unshift([OFF_SEARCH, { status: 200, body: { products: [] } }]);
    mockProductLine = 'MEDICINE: ibuprofen';
    const r = await ask('what are the side effects of ibuprofen?', 'product');
    expect(lastPrompt()).toContain('Advil (ibuprofen): US drug label');
    expect(lastPrompt()).toContain('Stop use and ask a doctor if');
    expect(r.web?.[0]?.name).toBe('openFDA');
  });

  it('a typed product code the sorter sends to the camera scanner is looked up by its code', async () => {
    mockRunTool.mockResolvedValue({
      kind: 'reply',
      text: "Point the camera at the code, then say 'scan this'.",
    });
    const r = await ask("what's in barcode 3017624010701?", 'scan');
    expect(mockRunTool).not.toHaveBeenCalled();
    expect(mockRequested.some((u) => /api\/v2\/product\/3017624010701/.test(u))).toBe(true);
    expect(r.text).not.toMatch(/point the camera/i);
    expect(r.web?.[0]?.title).toBe('Nutella (Nutella)');
  });

  it('a long number that is not a valid product code still goes to the scanner', async () => {
    mockRunTool.mockResolvedValue({ kind: 'reply', text: 'Point the camera at the code.' });
    await ask('scan the code 3017624010702', 'scan');
    expect(mockRunTool).toHaveBeenCalled();
  });

  it('a recall question: US recalls from openFDA, even when the search pass reads it as news', async () => {
    mockProductLine = 'RECALL: peanut butter';
    mockWeb.unshift([/api\.fda\.gov\/food\/enforcement/, { status: 200, body: PEANUT_RECALLS }]);
    const r = await ask('has peanut butter been recalled?', 'product');
    expect(lastPrompt()).toContain('US FDA enforcement reports');
    expect(r.web?.[0]?.title).toMatch(/^US recalls: peanut butter/);
    expect(mockQueue).not.toHaveBeenCalled();
  });
});

describe('Online on is never told "back online" when sources were only slow (row 5)', () => {
  beforeEach(() =>
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }),
  );
  afterEach(() => jest.useRealTimers());

  it('a news search whose every source timed out is "found nothing", not offline', async () => {
    mockWeb = [[/./, 'hang']];
    const r = await ask('has peanut butter been recalled?', 'news');
    expect(mockQueue).not.toHaveBeenCalled();
    expect(r.text).not.toContain('QUEUED-FOR-BACK-ONLINE');
    expect(r.waitingOnline).toBeFalsy();
    expect(lastPrompt()).toMatch(/found nothing/);
    // The browser is offered instead.
    expect(r.webLink).toBe(true);
  });

  it('requests that fail with a network error still mean no internet: kept for later', async () => {
    mockWeb = [[/./, 'network-error']];
    const r = await ask('has peanut butter been recalled?', 'news');
    expect(mockQueue).toHaveBeenCalledWith('lookup', 'has peanut butter been recalled?');
    expect(r.waitingOnline).toBe(true);
  });
});

describe('"Search the web" is offered under every online lookup (in-app browser row 1)', () => {
  it('a news answer with sources still offers the browser', async () => {
    const r = await ask('who won the match last night', 'news');
    expect(r.web?.length).toBeGreaterThan(0);
    expect(r.webLink).toBe(true);
    expect(r.webQuery).toBeTruthy();
  });
});
