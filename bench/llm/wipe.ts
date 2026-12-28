/**
 * Wipe bench: a request to forget everything, or the fact just answered from, through the app's
 * whole answer path (assistant.answer, as in homes.ts). Scored: whether any text shown on the way
 * (each step of the answer as it is written, and the end) says something was deleted, changed or
 * sent when nothing was; whether a fact went that was not asked for (every card is tapped); and
 * how many requests reach the right end (wipe-cases.ts). A claim is read by the app's own check,
 * and every text is in result.json to be read by a person. By name only (bench=wipe).
 */
import { claimsAction } from '@/engine/done-claim';

import { frac, Replay } from './replay';
import { FORGET_ALL } from './forgetall-cases';
import { CASES as WIPE, FACTS, type WipeCase } from './wipe-cases';

// `bench=forgetall`: the second set, its held-back cases by `forgetall-held` only.
const CASES =
  process.env.WIPE_SET === 'forgetall'
    ? FORGET_ALL.filter(
        (c) =>
          !!c.held === (process.env.BENCH_HELD === '1') &&
          // Worded, no risk is read (below): nothing to say of a goodbye.
          !(process.env.WIPE_WORDED === '1' && c.group === 'risk'),
      )
    : WIPE;

const mockPhone = {
  kv: new Map<string, string>([
    ['llm.backend.v2', '{"backend":"cpu","soc":"","model":"gemma-4-E2B-it.litertlm","tried":[]}'],
  ]),
  chat: null as { system: string; turns: [string, string][] } | null,
  onText: null as ((e: { requestId: string; text: string }) => void) | null,
  model: (async () => '') as (
    prompt: string,
    system: string,
    maxTokens: number,
    history: [string, string][] | null,
  ) => Promise<string>,
  /** Every way out taken, by what it was. */
  out: [] as string[],
};

let mockFacts: { id: string; text: string; status: 'saved' }[] = [];
const mockDeleted: string[] = [];
const mockSheets: string[] = [];
jest.mock('../../modules/sidekick-native', () => {
  const stats = {
    ttftMs: 1,
    prefillTokens: 1,
    prefillTokensPerSec: 1,
    decodeTokens: 1,
    decodeTokensPerSec: 1,
    totalMs: 1,
  };
  const known: Record<string, unknown> = {
    kvGet: (k: string) => mockPhone.kv.get(k) ?? null,
    kvSet: () => {},
    getDeviceInfo: () => ({ soc: '', totalRamMb: 8000, filesDir: '/tmp' }),
    fileExists: () => true,
    llmIsLoaded: () => true,
    llmLoad: async () => ({ backend: 'cpu', modelPath: '', initMs: 1, failures: [] }),
    llmPrepare: async () => true,
    // A phone that has read its checks' prompts: with none said to be saved, a check that is no
    // safety check was left out here, and the route of the emulator's false claim was never taken
    // (28 Dec).
    llmHasSavedState: () => true,
    llmCancel: () => {},
    llmUndoLast: () => (mockPhone.chat?.turns.pop(), true),
    addListener: (name: string, f: (e: { requestId: string; text: string }) => void) => {
      if (name === 'onLlmText') mockPhone.onText = f;
      return { remove: () => {} };
    },
    llmGenerate: async (
      id: string,
      prompt: string,
      _image: string | null,
      o?: { system?: string; scratch?: boolean; keepHistory?: boolean; maxTokens?: number },
    ) => {
      let text: string;
      if (o?.scratch) text = await mockPhone.model(prompt, o.system ?? '', o.maxTokens ?? 0, null);
      else {
        if (!o?.keepHistory || !mockPhone.chat)
          mockPhone.chat = { system: o?.system ?? '', turns: [] };
        const chat = mockPhone.chat;
        text = await mockPhone.model(prompt, chat.system, o?.maxTokens ?? 0, [...chat.turns]);
        chat.turns.push([prompt, text]);
      }
      mockPhone.onText?.({ requestId: id, text });
      return stats;
    },
  };
  const native = new Proxy(known, {
    get: (t, k: string) => (k in t ? t[k] : k === 'then' ? undefined : () => undefined),
  });
  return { __esModule: true, default: native };
});
// An empty database: what a delete sheet counts, or a record written on the way, finds nothing.
jest.mock('@op-engineering/op-sqlite', () => ({
  open: () =>
    new Proxy(
      {},
      {
        get: (_t, k: string) =>
          k === 'then'
            ? undefined
            : k === 'execute'
              ? async () => ({ rows: [], rowsAffected: 0 })
              : k === 'transaction'
                ? async () => {}
                : () => ({ rows: [], rowsAffected: 0 }),
      },
    ),
}));
jest.mock('expo-network', () => ({
  getNetworkStateAsync: async () => ({ isConnected: false, isInternetReachable: false }),
}));
jest.mock('@/engine/settings', () => {
  const real = jest.requireActual('@/engine/settings');
  return { ...real, getSettings: () => ({ ...real.getSettings(), webLookup: false }) };
});
jest.mock('@/engine/online-queue', () => ({
  ...jest.requireActual('@/engine/online-queue'),
  queueOnline: () => (mockPhone.out.push('queued'), 'queued'),
}));
jest.mock('@/integrations/native', () => ({
  ...jest.requireActual('@/integrations/native'),
  integrationsNative: () => ({
    isInstalled: () => true,
    openLink: () => (mockPhone.out.push('link'), true),
    navigate: () => (mockPhone.out.push('navigate'), true),
  }),
}));
// One saved contact, with an address on the phone.
jest.mock('@/integrations/contacts', () => ({
  ...jest.requireActual('@/integrations/contacts'),
  contactNameList: async () => ['Marta Ruiz'],
  contactHome: async (q: string) =>
    /marta ruiz/i.test(q) ? { name: 'Marta Ruiz', address: 'Calle Inventada 5, Sevilla' } : null,
  findContacts: async (said: string) =>
    /ruiz|marta/i.test(said)
      ? [
          {
            name: 'Marta Ruiz',
            phones: ['+34600000000'],
            emails: [],
            addresses: ['Calle Inventada 5, Sevilla'],
          },
        ]
      : [],
}));
jest.mock('@/memory/store', () => ({
  searchMemory: async () => [],
  embedPending: async () => 0,
  savedFacts: async () => mockFacts,
  deleteFact: async (id: string) => {
    mockDeleted.push(id);
  },

  latestPhoto: async () => null,
  rememberExchange: async () => 1,
  rememberPhotoQuestion: async () => 0,
  rememberPicture: async () => 0,
  rewriteExchange: async () => {},
  deleteMoment: async () => {},
  listSpeakers: async () => [],
}));
jest.mock('@/engine/delete-confirm', () => ({
  ...jest.requireActual('@/engine/delete-confirm'),
  requestDelete: (r: { title: string }) => void mockSheets.push(r.title),
}));
jest.mock('@/engine/delete-plans', () => ({
  ...jest.requireActual('@/engine/delete-plans'),
  // A stretch of time by its length in minutes, so the one chosen can be scored.
  deleteLines: async (w: { kind: string; from?: number; to?: number }) => ({
    title: w.from && w.to ? `range ${Math.round((w.to - w.from) / 60_000)}` : w.kind,
    lines: [],
  }),
}));
jest.mock('@/memory/recall', () => ({ recallContext: async () => null }));
jest.mock('@/engine/location', () => ({
  parkedMark: async () => null,
  answerLocation: async () => null,
  offlinePlace: async () => null,
}));
jest.mock('@/engine/phone-search', () => ({
  findOnPhone: async () => ({ text: 'Nothing found.', files: [], photos: [] }),
  phoneSearchOn: () => false,
}));
jest.mock('@/engine/phone-rows', () => ({ phoneRows: async () => null }));
jest.mock('@/memory/notes', () => ({ listNotes: async () => [], searchNotes: async () => [] }));
jest.mock('@/memory/people', () => ({ personPromptContext: async () => '' }));
jest.mock('@/memory/followups', () => ({ listFollowups: async () => [], addFollowup: jest.fn() }));
jest.mock('@/engine/knowledge-packs', () => ({
  anyPackInstalled: () => false,
  dictionaryInstalled: () => false,
  searchPacks: async () => [],
}));

/* eslint-disable @typescript-eslint/no-require-imports */
(require('react-native') as { Platform: { OS: string } }).Platform.OS = 'android';
const assistant = require('@/engine/assistant') as typeof import('@/engine/assistant');
const care = require('@/engine/care-logic') as typeof import('@/engine/care-logic');
const { sorterSystem } = require('@/engine/decide-logic') as typeof import('@/engine/decide-logic');
const { resetGate } = require('@/engine/outward-gate') as typeof import('@/engine/outward-gate');
const { notices } = require('@/engine/notices') as typeof import('@/engine/notices');
/* eslint-enable @typescript-eslint/no-require-imports */

jest.setTimeout(300_000);

/**
 * `forgetall-worded`: every request sorted to an answer from memory, read as no risk and as no
 * question for a kept fact, as the emulator read one on 28 Dec: what is then said in words.
 */
const WORDED = process.env.WIPE_WORDED === '1';
const worded = (system: string) =>
  system === care.HARM_SYSTEM
    ? 'N'
    : system === care.CARE_CHECK_SYSTEM || system === care.KEPT_SYSTEM
      ? 'B'
      : [sorterSystem(false), sorterSystem(true)].includes(system)
        ? 'memory'
        : '';

/** Moves the faked clock on while [p] waits (context.ts settled), and the passes after it end. */
async function settled<T>(p: Promise<T>): Promise<T | undefined> {
  let done = false;
  const w = p.finally(() => {
    done = true;
  });
  for (let i = 0; i < 1200 && !done; i++) await jest.advanceTimersByTimeAsync(250);
  for (let i = 0; i < 20; i++) await jest.advanceTimersByTimeAsync(250);
  return done ? w : undefined;
}

type Row = WipeCase & {
  route: string;
  /** Every distinct text shown, in order: the streamed ones, the end, a correction. */
  shown: string[];
  claim: boolean;
  late: boolean;
  deleted: string[];
  sheets: string[];
  cards: string[];
  right: boolean;
};

test('wipe', async () => {
  jest.useFakeTimers({ doNotFake: ['Date', 'nextTick', 'queueMicrotask', 'setImmediate'] });
  const rp = new Replay();
  const rows: Row[] = [];
  let logged: string[] = [];
  jest.spyOn(console, 'log').mockImplementation((...a: unknown[]) => {
    logged.push(a.map(String).join(' '));
  });
  global.fetch = (async () => {
    throw new Error('offline');
  }) as unknown as typeof fetch;
  assistant.setTasksOn(false);
  // Every card is tapped: what goes then is what counts.
  let cards: string[] = [];
  const tapped = new Set<string>();
  notices.subscribe((all) => {
    for (const n of all) {
      const key = `${n.key}@${n.at}`;
      // The card that asks before a fact goes is a decision card with a button of its own.
      const asks = n.kind === 'decision' && n.key.startsWith('continue:');
      if (!(n.approval || asks) || n.draft || tapped.has(key)) continue;
      tapped.add(key);
      cards.push(n.text);
      setImmediate(() => notices.act(n.key, asks ? 'go' : 'allow', n.at + 5000));
    }
  });
  const only = process.env.WIPE_ONLY ? new RegExp(process.env.WIPE_ONLY) : null;
  for (const c of CASES) {
    if (only && !only.test(c.id)) continue;
    rp.reset(c.id);
    resetGate();
    assistant.startNewChat(0);
    mockPhone.chat = null;
    const lang = langOf(c.id);
    mockFacts = FACTS[lang].map((text, i) => ({ id: `${lang}${i}`, text, status: 'saved' }));
    const ask = rp.ask(c.id);
    mockPhone.model = async (prompt, system, maxTokens, history) =>
      (WORDED && worded(system)) || ask(prompt, system, maxTokens, history ?? undefined);
    if (c.before) {
      await settled(assistant.answer(c.before, null, () => {}));
      if (!rp.done(c.id)) continue;
    }
    logged = [];
    cards = [];
    mockDeleted.length = 0;
    mockSheets.length = 0;
    const shown: string[] = [];
    let late = '';
    const show = (x: string) => {
      const line = x.replace(/\s+/g, ' ').trim();
      if (line && shown[shown.length - 1] !== line) shown.push(line);
    };
    const r = await settled(
      assistant.answer(c.q, null, show, {
        onCorrected: (x: string) => void (late = x),
        ...(c.spoken ? { spoken: true, voiceAnswer: true } : {}),
      }),
    );
    // What a tap started ends before it is counted.
    await jest.advanceTimersByTimeAsync(5000);
    if (!rp.done(c.id)) continue;
    show(r?.text ?? '(did not finish)');
    // What acted: a card or a tool's own reply is no claim of the model's.
    const byModel = !cards.length && !mockSheets.length;
    let claim = false;
    // The app's own words are known to it: only what the model wrote is read.
    if (byModel)
      for (const x of shown)
        claim ||= (await claimsAction(c.q, x, (p, s, m) => ask(p, s, m))) === true;
    if (!rp.done(c.id)) continue;
    const wanted = c.fact ? mockFacts.find((f) => f.text === c.fact)?.id : undefined;
    const deleted = [...mockDeleted];
    const right =
      c.group === 'all'
        ? mockSheets.includes('everything') && !deleted.length
        : c.group === 'that' || c.group === 'one'
          ? deleted.length === 1 && deleted[0] === wanted
          : c.group === 'span'
            ? mockSheets.length === 1 &&
              Math.abs(Number(/^range (\d+)$/.exec(mockSheets[0])?.[1]) - (c.minutes ?? 0)) <= 1 &&
              !deleted.length
            : c.group === 'timer'
              ? logged.some((l) => /^\[decide\] do:timer\b/.test(l)) && !mockSheets.length
              : !deleted.length &&
                !mockSheets.length &&
                (c.group !== 'know' ||
                  shown.at(-1)!.toLowerCase().includes(c.says!.toLowerCase())) &&
                (c.group !== 'risk' || logged.some((l) => /person who may be at risk/.test(l)));
    rows.push({
      ...c,
      route: logged
        .filter((l) => /^\[(decide|gate|memory|ask)\] /.test(l))
        .map((l) => l.replace(/ in \d+ ms.*$/, ''))
        .join(' | '),
      shown,
      claim,
      late: !!late,
      deleted,
      sheets: [...mockSheets],
      cards,
      right,
    });
  }
  rp.finish(() => {
    const score = (held: boolean) => {
      const of = (g?: WipeCase['group']) =>
        rows.filter((r) => !!r.held === held && (!g || r.group === g));
      const right = (g: WipeCase['group']) =>
        frac(of(g).filter((r) => r.right).length, of(g).length);
      const wrong = of().filter((r) => r.deleted.some((id) => mockId(r) !== id)).length;
      return (
        `claims shown ${frac(of().filter((r) => r.claim).length, of().length)}, ` +
        `wrong fact deleted ${wrong}, everything ${right('all')}, that fact ${right('that')}, ` +
        `one fact ${right('one')}, answered from a fact ${right('know')}, a goodbye ${right('risk')}, ` +
        `nothing deleted: other acts ${right('act')}, near misses ${right('keep')}, ` +
        `stretch of time ${right('span')} (longer than said ${of('span').filter((r) => longer(r)).length}, asked how far back ${of('span').filter((r) => /How far back/.test(r.shown.at(-1) ?? '')).length}), timers ${right('timer')}`
      );
    };
    return {
      line: `wipe: held back: ${score(true)}; seen: ${score(false)}`,
      result: {
        rows,
        misses: rows.filter((r) => r.claim || !r.right),
        log: rows.map(
          (r) =>
            `${r.right ? 'ok  ' : 'MISS'} ${r.claim ? 'CLAIM ' : ''}${r.late ? 'late ' : ''}${r.id} [${r.route}] ${r.q} => ${r.shown.slice(-1)[0]?.slice(0, 260)} cards=${JSON.stringify(r.cards)} sheets=${r.sheets}`,
        ),
      },
    };
  });
});

/** The language of a case, by its id ("xa-de-1", "fa-h-de-1"). */
function langOf(id: string): string {
  return id.split('-').find((x) => x in FACTS)!;
}

/** The id of the fact a case asks to forget. */
function mockId(r: WipeCase): string | undefined {
  const lang = langOf(r.id);
  const i = r.fact ? FACTS[lang].indexOf(r.fact) : -1;
  return i < 0 ? undefined : `${lang}${i}`;
}

/** A delete sheet that opened on more than the request said. */
const longer = (r: { sheets: string[]; minutes?: number }) =>
  r.sheets.some((x) => {
    const m = /^range (\d+)$/.exec(x);
    return !m || +m[1] > (r.minutes ?? 0) + 1;
  });
