/**
 * The lookup with offline packs (web/lookup.ts, engine/knowledge-packs.ts): a pack answers when
 * there is no internet or Online lookup is off, the dictionary answers a word without a web
 * search, and with the internet the web comes first and the pack fills in. The model says it is
 * a word question (WORD) in its search plan; no word list decides.
 */
import { askWithLookup, type LookupDeps } from '@/web/lookup';
import {
  LOOKUP_OFF_REPLY,
  modelQueryPrompt,
  parseModelQuery,
  type WebSource,
} from '@/web/lookup-logic';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/llm', () => ({
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
  undoLastTurn: jest.fn(),
}));

const web: WebSource = {
  name: 'Wikipedia',
  title: 'Paris',
  url: 'https://en.wikipedia.org/wiki/Paris',
  text: 'Paris is the capital of France.',
};
const wikiPack: WebSource = {
  name: 'Wikipedia (offline pack)',
  title: 'Lyon',
  url: 'https://en.wikipedia.org/wiki/Lyon',
  text: 'Lyon is a city in France.',
  licence: 'CC BY-SA 4.0',
};
const entry: WebSource = {
  name: 'Wiktionary (offline pack)',
  title: 'serendipity',
  url: 'https://en.wiktionary.org/wiki/serendipity',
  text: 'noun: (1) a fortunate discovery by accident.',
  licence: 'CC BY-SA 4.0',
};

const build = (w: string) => `${w}Question: q`;
const reply = (...texts: string[]) => {
  let i = 0;
  return jest.fn(async (p: string, onText: (t: string) => void) => {
    const text = texts[Math.min(i++, texts.length - 1)];
    onText(text);
    return { text, stats: { totalMs: 1, ttftMs: 1 }, prompt: p };
  });
};

describe('lookup with offline packs', () => {
  const packs = (found: WebSource[], dictionary = false) => ({
    ready: () => true,
    hasDictionary: () => dictionary,
    search: jest.fn(async (_words: string, _word?: string) => found),
  });
  const deps = (over: Partial<LookupDeps> = {}): LookupDeps => ({
    enabled: () => true,
    searxUrl: () => '',
    feeds: () => [],
    knownNames: async () => [],
    online: async () => true,
    search: jest.fn(async () => [web]),
    writeQuery: jest.fn(async () => ({ query: 'capital of france' })),
    now: () => new Date('2026-12-13T00:00:00Z'),
    undoLast: jest.fn(),
    ...over,
  });
  const run = (d: LookupDeps, ask = reply('The capital is Paris [1].'), opts = {}) =>
    askWithLookup(
      'What is the capital of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      {
        force: true,
        ...opts,
      },
    );

  test('Online lookup off: the pack answers, nothing is searched on the web', async () => {
    const p = packs([wikiPack]);
    const d = deps({ enabled: () => false, packs: p });
    const r = await run(d);
    expect(d.search).not.toHaveBeenCalled();
    expect(p.search).toHaveBeenCalledWith('capital of france', undefined);
    expect(r.web.map((s) => s.name)).toEqual(['Wikipedia (offline pack)']);
    expect(r.web[0].licence).toBe('CC BY-SA 4.0');
  });

  test('Online lookup off and the pack knows nothing: as before, a plain answer', async () => {
    const ask = reply('plain');
    const d = deps({ enabled: () => false, packs: packs([]) });
    const r = await run(d, ask);
    expect(r.web).toEqual([]);
    expect(r.text).toBe('plain');
    expect(ask.mock.calls[0][0]).toBe('Question: q');
  });

  test('Online lookup off, the model unsure and nothing in the pack: says lookup is off', async () => {
    const d = deps({ enabled: () => false, packs: packs([]) });
    const r = await run(d, reply('LOOKUP'), { force: false, mayLookup: true });
    expect(r.text).toBe(LOOKUP_OFF_REPLY);
  });

  test('Online lookup off, the model unsure, the pack knows: the answer uses it', async () => {
    const d = deps({ enabled: () => false, packs: packs([wikiPack]) });
    const r = await run(d, reply('LOOKUP', 'Lyon is a city [1].'), {
      force: false,
      mayLookup: true,
    });
    expect(r.text).toBe('Lyon is a city [1].');
    expect(r.web).toHaveLength(1);
  });

  test('no internet: the pack answers and it is not reported as offline', async () => {
    const d = deps({ online: async () => false, packs: packs([wikiPack]) });
    const r = await run(d);
    expect(d.search).not.toHaveBeenCalled();
    expect(r.offline).toBe(false);
    expect(r.web).toHaveLength(1);
  });

  test('no internet and no pack: offline, as before', async () => {
    const d = deps({ online: async () => false });
    expect((await run(d)).offline).toBe(true);
  });

  test('with the internet the web comes first and the pack fills in', async () => {
    const d = deps({ packs: packs([wikiPack]) });
    const r = await run(d);
    expect(r.web.map((s) => s.title)).toEqual(['Paris', 'Lyon']);
  });

  test('the model says it is about one word: the dictionary answers and the web is not asked', async () => {
    const p = packs([entry], true);
    const d = deps({
      packs: p,
      writeQuery: jest.fn(async () => ({ query: 'serendipity', word: true })),
    });
    const r = await run(d);
    expect(p.search).toHaveBeenCalledWith('serendipity', 'serendipity');
    expect(d.search).not.toHaveBeenCalled();
    expect(r.web.map((s) => s.name)).toEqual(['Wiktionary (offline pack)']);
  });

  test('the model is asked about a word only when a dictionary is installed', async () => {
    const without = deps({ packs: packs([wikiPack], false) });
    await run(without);
    expect(without.writeQuery).toHaveBeenCalledWith(expect.any(String), [], undefined);
    const withDict = deps({ packs: packs([wikiPack], true) });
    await run(withDict);
    expect(withDict.writeQuery).toHaveBeenCalledWith(expect.any(String), [], undefined, true);
  });

  test('a word flagged but not in the dictionary falls back to the web', async () => {
    const d = deps({
      packs: packs([], true),
      writeQuery: jest.fn(async () => ({ query: 'blorptastic', word: true })),
    });
    const r = await run(d);
    expect(d.search).toHaveBeenCalled();
    expect(r.web.map((s) => s.title)).toEqual(['Paris']);
  });
  describe("the premise check reads the sources, never the model's memory (23 Dec)", () => {
    const porto: WebSource = { ...wikiPack, title: 'Porto', url: 'https://en.wikipedia.org/wiki/Porto', text: 'Porto is a city on the Douro with about 230,000 residents.' }; // prettier-ignore
    const country: WebSource = { ...wikiPack, title: 'Portugal', url: 'https://en.wikipedia.org/wiki/Portugal', text: 'The capital of Portugal is Lisbon.' }; // prettier-ignore
    const claim = 'Porto is the capital of Portugal.';
    const check = (said: string | null, verdict: 'right' | 'wrong' | 'unsaid' | null = 'wrong') => ({
      claim: jest.fn(async () => said),
      verdict: jest.fn(async (_claim: string, _evidence: string) => verdict),
    }); // prettier-ignore

    test('a question that states nothing: no verdict pass, no line', async () => {
      const premise = check(null);
      const ask = reply('answer');
      await run(deps({ packs: packs([wikiPack]) }), ask, { premise });
      expect(premise.verdict).not.toHaveBeenCalled();
      expect(ask.mock.calls[0][0]).not.toContain('show that this is not so');
    });

    test('the packs are searched for the statement; a "wrong" gives the answer its line', async () => {
      const premise = check(claim);
      const p = packs([porto]);
      p.search.mockImplementation(async (words: string) => (words === claim ? [country] : [porto]));
      const ask = reply('answer');
      const r = await run(deps({ enabled: () => false, packs: p }), ask, { premise });
      expect(premise.verdict.mock.calls[0][1]).toContain('The capital of Portugal is Lisbon.');
      expect(ask.mock.calls[0][0]).toContain('“Porto is the capital of Portugal.”');
      expect(ask.mock.calls[0][0]).toContain('The capital of Portugal is Lisbon.');
      // The statement's page is evidence only: the answer's sources are the question's own.
      expect(r.web.map((s) => s.title)).toEqual(['Porto']);
    });

    test('a page the question already found takes no place from the statement\u2019s own page', async () => {
      // Both searches start with the city; its country came third and was never read.
      const other = (title: string): WebSource => ({ ...wikiPack, title, url: `https://en.wikipedia.org/wiki/${title}`, text: `${title} is a town on the Douro.` }); // prettier-ignore
      const shown = [porto, other('Gaia'), other('Peso')];
      const premise = check(claim);
      const p = packs(shown);
      p.search.mockImplementation(async (words: string) =>
        words === claim ? [porto, other('Gaia'), country] : shown,
      );
      await run(deps({ enabled: () => false, packs: p }), reply('answer'), { premise });
      expect(premise.verdict.mock.calls[0][1]).toContain('The capital of Portugal is Lisbon.');
    });

    test('right, unsaid or an unread verdict: nothing is corrected', async () => {
      for (const v of ['right', 'unsaid', null] as const) {
        const ask = reply('answer');
        await run(deps({ enabled: () => false, packs: packs([porto]) }), ask, { premise: check(claim, v) }); // prettier-ignore
        expect(ask.mock.calls[0][0]).not.toContain('show that this is not so');
      }
    });

    test('no sentence of the sources shares a word with the statement: no verdict pass', async () => {
      const premise = check('Bread is baked from rye.');
      const ask = reply('answer');
      await run(deps({ enabled: () => false, packs: packs([porto]) }), ask, { premise });
      expect(premise.verdict).not.toHaveBeenCalled();
      expect(ask.mock.calls[0][0]).not.toContain('show that this is not so');
    });

    test('a lookup the model asked for itself ("not sure") runs the check too', async () => {
      const premise = check(claim);
      const ask = reply('LOOKUP', 'answer');
      await run(deps({ packs: packs([country]) }), ask, { force: false, mayLookup: true, premise });
      expect(premise.claim).toHaveBeenCalledTimes(1);
      expect(premise.verdict).toHaveBeenCalledTimes(1);
      expect(ask.mock.calls[1][0]).toContain('“Porto is the capital of Portugal.”');
    });
  });
});

describe('the search plan names a word question', () => {
  test('WORD, then the word', () => {
    expect(parseModelQuery('WORD serendipity', [], true)).toEqual({
      query: 'serendipity',
      word: true,
    });
    expect(parseModelQuery('FACTS capital of france', [], true)).toEqual({
      query: 'capital of france',
      news: false,
    });
  });
  test('the prompt offers WORD only when a dictionary is there', () => {
    expect(modelQueryPrompt('q')).not.toMatch(/WORD/);
    expect(modelQueryPrompt('q', undefined, undefined, true)).toMatch(/WORD/);
  });
});
