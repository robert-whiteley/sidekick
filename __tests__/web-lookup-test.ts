// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import ddgAbstract from './fixtures/web/ddg-abstract.json';
import ddgAnswer from './fixtures/web/ddg-answer.json';
import searx from './fixtures/web/searxng.json';
import wikiEmpty from './fixtures/web/wikipedia-empty.json';
import wiki from './fixtures/web/wikipedia-search.json';
import {
  buildQuery,
  clipText,
  duckDuckGoUrl,
  followUpQuery,
  LOOKUP_OFFLINE_NOTE,
  lookupFailedNote,
  mergeSources,
  modelQueryPrompt,
  normaliseSearxUrl,
  parseDuckDuckGo,
  parseSearx,
  parseWikipedia,
  parseWikipediaPages,
  ANSWER_SOURCE_CHARS,
  cleanCitations,
  fitSources,
  holdBack,
  LOOKUP_HINT,
  LOOKUP_NOW_HINT,
  LOOKUP_OFF_REPLY,
  requestsLookup,
  searchAgainWords,
  beforeWords,
  SOURCE_CHARS,
  stripNames,
  type WebSource,
  webContext,
  wikipediaUrl,
} from '@/web/lookup-logic';

import {
  askWithLookup,
  clearJsonCache,
  earlierSources,
  fetchJson,
  keepSources,
  readPages,
  type LookupDeps,
  onServerReachedAgain,
  searchWeb,
} from '@/web/lookup';
import { rankCandidates } from '@/web/research-logic';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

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

describe('query building', () => {
  test('strips question words, polite lead-ins and known names', () => {
    expect(buildQuery('Who is the president of France?', [])).toBe('president of France');
    expect(buildQuery('Can you look up the boiling point of ethanol please?', [])).toBe(
      'boiling point of ethanol',
    );
    expect(buildQuery('Search online for Sam Smith songs', ['Sam'])).toBe('Smith songs');
    expect(buildQuery('How tall is Mount Everest?', [])).toBe('Mount Everest');
    expect(buildQuery('Tell me about the Eiffel Tower online', [])).toBe('Eiffel Tower');
  });

  test('stripNames removes possessives and is case-insensitive', () => {
    expect(stripNames("look up priya shah's company and sams' dog", ['Priya Shah', 'Sam'])).toBe(
      'look up company and dog',
    );
    expect(stripNames('Samuel Beckett', ['Sam'])).toBe('Samuel Beckett');
  });

  test('URLs carry only the query', () => {
    const w = new URL(wikipediaUrl('president of France'));
    expect(w.host).toBe('en.wikipedia.org');
    expect(w.searchParams.get('gsrsearch')).toBe('president of France');
    const d = new URL(duckDuckGoUrl('Eiffel Tower'));
    expect(d.searchParams.get('q')).toBe('Eiffel Tower');
    expect(d.searchParams.get('format')).toBe('json');
  });

  test('SearXNG URL must be plain https', () => {
    expect(normaliseSearxUrl('https://searx.example.org/')).toBe('https://searx.example.org');
    expect(normaliseSearxUrl('https://example.org/searx/search')).toBe('https://example.org/searx');
    expect(normaliseSearxUrl('http://searx.example.org')).toBeNull();
    expect(normaliseSearxUrl('https://user:pw@searx.example.org')).toBeNull();
    expect(normaliseSearxUrl('not a url')).toBeNull();
    expect(normaliseSearxUrl('')).toBeNull();
  });
});

describe('parsing recorded responses', () => {
  test('Wikipedia search + extract', () => {
    const r = parseWikipedia(wiki);
    expect(r).toMatchObject({
      name: 'Wikipedia',
      title: 'President of France',
      url: 'https://en.wikipedia.org/wiki/President_of_France',
      licence: 'CC BY-SA 4.0',
    });
    expect(r!.text.length).toBeLessThanOrEqual(SOURCE_CHARS + 1);
    expect(r!.text.startsWith('The president of France')).toBe(true);
    expect(parseWikipedia(wikiEmpty)).toBeNull();
    expect(parseWikipedia(null)).toBeNull();
  });

  test('Wikipedia: more than one page is read, best match first', () => {
    const u = new URL(wikipediaUrl('2026 Formula One season'));
    expect(Number(u.searchParams.get('gsrlimit'))).toBeGreaterThan(1);
    expect(u.searchParams.get('exlimit')).toBe(u.searchParams.get('gsrlimit'));
    const page = (index: number, title: string, extract = `${title} text.`) => ({
      index,
      title,
      extract,
      fullurl: `https://en.wikipedia.org/wiki/${title.replace(/ /g, '_')}`,
    });
    const json = {
      query: {
        pages: [
          page(2, '2026 Formula One World Championship'),
          page(1, 'List of Formula One drivers'),
          page(3, 'No text', ''),
        ],
      },
    };
    expect(parseWikipediaPages(json).map((x) => x.title)).toEqual([
      'List of Formula One drivers',
      '2026 Formula One World Championship',
    ]);
    expect(parseWikipediaPages(null)).toEqual([]);
  });

  test('DuckDuckGo abstract keeps its source; empty answer is null', () => {
    const r = parseDuckDuckGo(ddgAbstract);
    expect(r).toMatchObject({
      name: 'DuckDuckGo / Wikipedia',
      title: 'Eiffel Tower',
      url: 'https://en.wikipedia.org/wiki/Eiffel_Tower',
      licence: 'CC BY-SA 4.0',
    });
    expect(parseDuckDuckGo(ddgAnswer)).toBeNull();
    expect(parseDuckDuckGo({ Answer: '84', Heading: '' })).toMatchObject({ text: '84' });
  });

  test('SearXNG results skip non-http links and are clipped', () => {
    const r = parseSearx(searx);
    expect(r.map((x) => x.name)).toEqual(['rust-lang.org', 'en.wikipedia.org']);
    expect(parseSearx({})).toEqual([]);
  });

  test('merge drops a DuckDuckGo copy of the same Wikipedia page', () => {
    const w = {
      name: 'Wikipedia',
      title: 'Eiffel Tower',
      url: 'https://en.wikipedia.org/wiki/Eiffel_Tower',
      text: 'a',
    };
    const merged = mergeSources([w, parseDuckDuckGo(ddgAbstract), parseSearx(searx)]);
    expect(merged.map((m) => m.name)).toEqual(['Wikipedia', 'rust-lang.org', 'en.wikipedia.org']);
  });

  test('clipText ends on a sentence or word', () => {
    expect(clipText('One. Two. Three.', 100)).toBe('One. Two. Three.');
    expect(clipText('Aaaa bbbb. Cccc dddd eeee ffff', 20)).toBe('Aaaa bbbb.');
    expect(clipText('word '.repeat(20), 22)).toBe('word word word word…');
  });

  test('prompt part names the source and date', () => {
    const p = webContext([parseWikipedia(wiki)!], new Date('2026-11-23T10:00:00Z'));
    expect(p).toContain('Today is 2026-11-23');
    expect(p).toContain('[1] President of France (Wikipedia):');
    expect(webContext([], new Date())).toBe('');
  });

  test('prompt part: the search ran, so sources without the answer are said as such', () => {
    const p = webContext([parseWikipedia(wiki)!], new Date('2026-11-23T10:00:00Z'));
    expect(p).toMatch(/search .* just ran/);
    expect(p).toMatch(/did not find/);
    expect(p).toMatch(/what it found instead/);
    const none = lookupFailedNote('formula one latest race 2026');
    expect(none).toContain('searched for: formula one latest race 2026');
    expect(none).toMatch(/found nothing/);
    // No search ran at all: a different note, the only one that may be read as "not online".
    expect(LOOKUP_OFFLINE_NOTE).toMatch(/could not run/);
    expect(LOOKUP_OFFLINE_NOTE).not.toMatch(/just ran/);
  });
});

describe('fetch and orchestration', () => {
  const stats = (ms: number) => ({ totalMs: ms, ttftMs: ms / 2 });
  const deps = (over: Partial<LookupDeps> = {}): LookupDeps => ({
    enabled: () => true,
    searxUrl: () => '',
    feeds: () => [],
    knownNames: async () => ['Sam'],
    online: async () => true,
    search: jest.fn(async () => [parseWikipedia(wiki)!]),
    writeQuery: async () => null,
    now: () => new Date('2026-11-23T00:00:00Z'),
    ...over,
  });
  const build = (web: string) => `${web}Question: q`;

  test('off: one offline ask, nothing searched', async () => {
    const d = deps({ enabled: () => false });
    const ask = jest.fn(async (p: string) => ({ text: 'a', stats: stats(10), prompt: p }));
    const r = await askWithLookup(
      'Who is the president of France?',
      false,
      build,
      ask,
      () => {},
      d,
    );
    expect(r.web).toEqual([]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toBe('Question: q');
    expect(d.search).not.toHaveBeenCalled();
  });

  test('stopped before the lookup: no search words, nothing goes online', async () => {
    const d = deps({ stopped: () => true, writeQuery: jest.fn(async () => null) });
    const ask = jest.fn(async () => ({ text: '', stats: stats(10) }));
    const steps: string[] = [];
    const r = await askWithLookup(
      'Who is the president of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      (s) => steps.push(s),
      { force: true },
    );
    expect(d.search).not.toHaveBeenCalled();
    expect(d.writeQuery).not.toHaveBeenCalled();
    expect(steps).toEqual([]);
    expect(r.text).toBe('');
    expect(r.web).toEqual([]);
  });

  test('stopped while the search words are written, or during the search: nothing after it', async () => {
    let stopped = false;
    const ask = jest.fn(async () => ({ text: '', stats: stats(10) }));
    const words = deps({
      stopped: () => stopped,
      writeQuery: async () => {
        stopped = true;
        return null;
      },
    });
    const go = (d: LookupDeps) =>
      askWithLookup('Who leads France?', false, build, ask, () => {}, d, undefined, undefined, {
        force: true,
      });
    await go(words);
    expect(words.search).not.toHaveBeenCalled();
    stopped = false;
    const read = jest.fn(async () => null);
    const search = deps({
      stopped: () => stopped,
      search: jest.fn(async () => {
        stopped = true;
        return [parseWikipedia(wiki)!];
      }),
      read,
    });
    await go(search);
    expect(search.search).toHaveBeenCalledTimes(1);
    expect(read).not.toHaveBeenCalled();
  });

  test('not asked for: one plain answer, nothing searched', async () => {
    const d = deps();
    const ask = jest.fn(async (p: string) => ({ text: 'a', stats: stats(10), prompt: p }));
    const r = await askWithLookup('Why do cats purr?', false, build, ask, () => {}, d);
    expect(r.web).toEqual([]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0][0]).toBe('Question: q');
    expect(d.search).not.toHaveBeenCalled();
  });

  test('a plain answer written as the bare word LOOKUP is never shown: it is looked up (h2h W11)', async () => {
    const d = deps({ undoLast: jest.fn() });
    const shown: string[] = [];
    let n = 0;
    const ask = jest.fn(async (p: string, t: (full: string) => void) => {
      const text = ++n === 1 ? 'LOOKUP' : 'Macron.';
      t(text);
      return { text, stats: stats(10), prompt: p };
    });
    const r = await askWithLookup('Who leads France?', false, build, ask, (t) => shown.push(t), d);
    expect(shown.some((t) => /LOOKUP/.test(t))).toBe(false);
    expect(r.text).toBe('Macron.');
    expect(d.search).toHaveBeenCalled();
    expect(d.undoLast).toHaveBeenCalled();
    // Online off: said plainly, not the bare word.
    const off = deps({ enabled: () => false, undoLast: jest.fn() });
    const ask2 = jest.fn(async () => ({ text: 'LOOKUP', stats: stats(10) }));
    const r2 = await askWithLookup('Who leads France?', false, build, ask2, () => {}, off);
    expect(r2.text).not.toMatch(/^LOOKUP$/);
    expect(r2.offAsked).toBe(true);
  });

  test('the model asked for a lookup: only the question words are searched', async () => {
    const d = deps();
    const ask = jest.fn(async () => ({ text: 'Macron.', stats: stats(10) }));
    const r = await askWithLookup(
      'Who is the president of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      { force: true },
    );
    expect(d.search).toHaveBeenCalledWith(
      'president of France',
      expect.objectContaining({ searx: '', news: false, feeds: [] }),
    );
    expect(r.webQuery).toBe('president of France');
    expect(r.web[0].name).toBe('Wikipedia');
    expect((ask.mock.calls[0] as unknown[])[0]).toContain('[1] President of France (Wikipedia):');
  });

  test('online by Android but no server reached: marked offline (kept for later)', async () => {
    const d = deps({ search: jest.fn(async () => []), unreachable: () => true });
    const ask = jest.fn(async () => ({ text: 'a', stats: stats(10) }));
    const r = await askWithLookup(
      'Who is the president of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      { force: true },
    );
    expect(r.offline).toBe(true);
    const found = deps({ search: jest.fn(async () => []), unreachable: () => false });
    const r2 = await askWithLookup(
      'Who is the president of France?',
      false,
      build,
      ask,
      () => {},
      found,
      undefined,
      undefined,
      { force: true },
    );
    expect(r2.offline).toBe(false);
  });

  test('no network: offline answer', async () => {
    const d = deps({ online: async () => false });
    const ask = jest.fn(async () => ({ text: 'a', stats: stats(10) }));
    const r = await askWithLookup(
      'Who is the president of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      { force: true },
    );
    expect(r.web).toEqual([]);
    expect(d.search).not.toHaveBeenCalled();
    expect((ask.mock.calls[0] as unknown[])[0]).toContain('could not check');
  });

  test('found nothing, or no search at all: the model is told which', async () => {
    const ask = jest.fn(async () => ({ text: 'a', stats: stats(10) }));
    const run = (d: LookupDeps) =>
      askWithLookup('Who won?', false, build, ask, () => {}, d, undefined, undefined, {
        force: true,
      });
    await run(
      deps({ search: jest.fn(async () => []), writeQuery: async () => ({ query: 'cup' }) }),
    );
    await run(deps({ online: async () => false }));
    await run(deps({ search: jest.fn(async () => []), unreachable: () => true }));
    const prompts = ask.mock.calls.map((c) => String((c as unknown[])[0]));
    expect(prompts[0]).toContain(lookupFailedNote('cup'));
    expect(prompts[1]).toContain(LOOKUP_OFFLINE_NOTE);
    expect(prompts[2]).toContain(LOOKUP_OFFLINE_NOTE);
  });

  test('a lookup the model reads as news when writing the words: news sources too', async () => {
    const ask = jest.fn(async () => ({ text: 'a', stats: stats(10) }));
    for (const [news, want] of [
      [true, true],
      [false, false],
      [undefined, false],
    ] as const) {
      const d = deps({ writeQuery: async () => ({ query: 'formula one 2026 last race', news }) });
      await askWithLookup('q', false, build, ask, () => {}, d, undefined, undefined, {
        force: true,
      });
      expect(d.search).toHaveBeenCalledWith(
        'formula one 2026 last race',
        expect.objectContaining({ news: want }),
      );
    }
    // The sorter said news: it stays news whatever the query pass says.
    const d = deps({ writeQuery: async () => ({ query: 'x y', news: false }) });
    await askWithLookup('q', false, build, ask, () => {}, d, undefined, undefined, {
      force: true,
      news: true,
    });
    expect(d.search).toHaveBeenCalledWith('x y', expect.objectContaining({ news: true }));
  });

  test('news and follow-ups: the model reading is passed on', async () => {
    const writeQuery = jest.fn(async () => ({ query: 'mars rover landing date' }));
    const d = deps({ writeQuery });
    const ask = jest.fn(async () => ({ text: 'a', stats: stats(10) }));
    await askWithLookup(
      'and when did it land?',
      false,
      build,
      ask,
      () => {},
      d,
      'what is the new Mars rover called?',
      undefined,
      { force: true, news: true },
    );
    expect(writeQuery).toHaveBeenCalledWith(
      'and when did it land?',
      ['Sam'],
      'what is the new Mars rover called?',
    );
    expect(d.search).toHaveBeenCalledWith(
      'mars rover landing date',
      expect.objectContaining({ news: true }),
    );
  });

  test('searchWeb survives a failing source', async () => {
    const json = async (url: string) => {
      if (url.includes('wikipedia')) throw new Error('down');
      return ddgAbstract;
    };
    const r = await searchWeb(
      'Eiffel Tower',
      { searx: '', news: false, feeds: [], now: new Date() },
      { json, text: async () => null },
    );
    expect(r.map((x) => x.title)).toContain('Eiffel Tower');
    expect(r[0].name).toMatch(/DuckDuckGo/);
  });

  test('a server reached after a failed request wakes what waits for the internet, once', async () => {
    const woken = jest.fn();
    const off = onServerReachedAgain(woken);
    const ok = (async () => ({ ok: true, json: async () => ({}) })) as unknown as typeof fetch;
    const down = (async () => {
      throw new Error('network blocked');
    }) as unknown as typeof fetch;
    await fetchJson('https://example.org/a', 4000, ok);
    expect(woken).not.toHaveBeenCalled(); // never failed: nothing came back
    await fetchJson('https://example.org/b', 4000, down);
    await fetchJson('https://example.org/c', 4000, down);
    await fetchJson('https://example.org/d', 4000, ok);
    await fetchJson('https://example.org/e', 4000, ok);
    expect(woken).toHaveBeenCalledTimes(1);
    off();
  });

  test('fetchJson times out and sends the app User-Agent', async () => {
    jest.useFakeTimers();
    let headers: Record<string, string> = {};
    const hang = ((_u: string, init: RequestInit) => {
      headers = init.headers as Record<string, string>;
      return new Promise((_res, rej) =>
        init.signal!.addEventListener('abort', () => rej(new Error('aborted'))),
      );
    }) as unknown as typeof fetch;
    const p = fetchJson('https://example.org', 4000, hang);
    jest.advanceTimersByTime(4000);
    await expect(p).resolves.toBeNull();
    expect(headers['User-Agent']).toMatch(/^SidekickApp\//);
    jest.useRealTimers();
  });
});

describe('follow-up search words (phone check, 30 Nov: "its population" searched Canada)', () => {
  const earlier = { q: 'Capital of Peru?', a: 'The capital of Peru is Lima.' };

  test("the model's prompt has the exchange before, answer included", () => {
    const p = modelQueryPrompt('And what is its population?', earlier);
    expect(p).toContain(
      'Earlier question (use it only if this one refers to it): Capital of Peru?',
    );
    expect(p).toContain('Earlier answer: The capital of Peru is Lima.');
  });

  test('without the model, a follow-up keeps the earlier words', () => {
    const q = followUpQuery('And what is its population?', [], earlier);
    expect(q).toMatch(/Peru/);
    expect(q).toMatch(/population/);
  });

  test('askWithLookup searches the joined words when the sorter said follow-up', async () => {
    const search = jest.fn(async () => [parseWikipedia(wiki)!]);
    const d: LookupDeps = {
      enabled: () => true,
      searxUrl: () => '',
      feeds: () => [],
      knownNames: async () => [],
      online: async () => true,
      search,
      writeQuery: async () => null,
      now: () => new Date('2026-11-30T00:00:00Z'),
    };
    const ask = jest.fn(async (p: string) => ({
      text: 'a',
      stats: { totalMs: 1, ttftMs: 1 },
      prompt: p,
    }));
    await askWithLookup(
      'And what is its population?',
      false,
      (w) => w,
      ask,
      () => {},
      d,
      earlier,
      undefined,
      { force: true, follows: true },
    );
    expect((search.mock.calls[0] as unknown[])[0]).toMatch(/Peru.*population/);
  });
});

describe('the model decides when and how to look up (sources, citations, a second search)', () => {
  const now = new Date('2026-12-08T11:00:00Z');
  const src = (title: string, text: string, name = 'Wikipedia'): WebSource => ({
    name,
    title,
    url: `https://en.wikipedia.org/wiki/${title.replace(/ /g, '_')}`,
    text,
  });
  const deps = (over: Partial<LookupDeps> = {}): LookupDeps => ({
    enabled: () => true,
    searxUrl: () => '',
    feeds: () => [],
    knownNames: async () => [],
    online: async () => true,
    search: jest.fn(async () => [src('Belmira', 'Belmira is a town in Antioquia.')]),
    writeQuery: async () => ({ query: 'Belmira founded' }),
    now: () => now,
    undoLast: jest.fn(),
    ...over,
  });
  const reply = (...texts: string[]) => {
    let i = 0;
    return jest.fn(async (p: string, onText: (t: string) => void) => {
      const text = texts[Math.min(i++, texts.length - 1)];
      onText(text);
      return { text, stats: { totalMs: 1, ttftMs: 1 }, prompt: p };
    });
  };
  const build = (w: string) => `${w}Question: q`;

  test('sources are numbered to cite; the second-search choice only when allowed', () => {
    const p = webContext([src('A', 'aa'), src('B', 'bb')], now, true);
    expect(p).toContain('[1] A (Wikipedia): aa\n[2] B (Wikipedia): bb');
    expect(p).toMatch(/number of each source you use in brackets/);
    expect(p).toMatch(/disagree/);
    expect(p).toMatch(/never guess/);
    expect(p).toMatch(/SEARCH/);
    expect(webContext([src('A', 'aa')], now)).not.toMatch(/SEARCH/);
  });

  test('replies read by code: LOOKUP, SEARCH words, citations past the list', () => {
    expect(requestsLookup('LOOKUP')).toBe(true);
    expect(requestsLookup(' lookup.')).toBe(true);
    expect(requestsLookup('Lookup tables store values.')).toBe(false);
    expect(searchAgainWords("SEARCH: The Queen's College Oxford founded", [])).toBe(
      "The Queen's College Oxford founded",
    );
    expect(searchAgainWords('SEARCH Sam Smith age', ['Sam'])).toBe('Smith age');
    expect(searchAgainWords('Searching is hard [1].', [])).toBeNull();
    // A sentence first, then the word in capitals.
    expect(searchAgainWords('I do not have it. SEARCH Kanji of the Year 2021 [1]', [])).toBe(
      'Kanji of the Year 2021',
    );
    expect(searchAgainWords('The sources do not say. SEARCH', [])).toBeNull();
    expect(requestsLookup('I am not sure of that. LOOKUP')).toBe(true);
    expect(beforeWords('The sources do not say. SEARCH Belmira', ['SEARCH'])).toBe(
      'The sources do not say.',
    );
    expect(beforeWords('Seen in the U.S. SEA', ['SEARCH'])).toBe('Seen in the U.S.');
    expect(beforeWords('NASA said so.', ['SEARCH'])).toBe('NASA said so.');
    expect(cleanCitations('It was 1757 [1]. Or 1760 [3]. Both [1, 4].', 2)).toBe(
      'It was 1757 [1]. Or 1760. Both [1].',
    );
  });

  test('a LOOKUP or SEARCH reply is never shown while it is written', () => {
    const seen: string[] = [];
    const t = holdBack((x) => seen.push(x), ['LOOKUP']);
    t('LOO');
    t('LOOKUP');
    expect(seen).toEqual([]);
    const u = holdBack((x) => seen.push(x), ['LOOKUP']);
    u('Lo');
    u('London is');
    expect(seen).toEqual(['Lo', 'London is']);
    const v = holdBack((x) => seen.push(x), ['SEARCH']);
    v('Search results');
    expect(seen).toEqual(['Lo', 'London is', 'Search results']);
    const w = holdBack((x) => seen.push(x), ['SEARCH']);
    w('Not found. SEA');
    w('Not found. SEARCH Kanji');
    expect(seen.slice(3)).toEqual(['Not found.', 'Not found.']);
  });

  test('the sources fit the answer budget', () => {
    const many = [1, 2, 3, 4].map((i) => src(`P${i}`, 'word '.repeat(200)));
    const fit = fitSources(many);
    expect(fit.reduce((n, s) => n + s.text.length, 0)).toBeLessThanOrEqual(ANSWER_SOURCE_CHARS);
    expect(fit.length).toBeGreaterThan(1);
  });

  test('a plain answer: the model may ask for a lookup when not sure', async () => {
    const d = deps();
    const ask = reply('LOOKUP', 'Belmira was founded in 1757 [1].');
    const shown: string[] = [];
    const r = await askWithLookup(
      'When was Belmira founded?',
      false,
      build,
      ask,
      (t) => shown.push(t),
      d,
      undefined,
      undefined,
      { mayLookup: true },
    );
    expect(ask.mock.calls[0][0]).toContain(LOOKUP_NOW_HINT);
    expect(d.undoLast).toHaveBeenCalledTimes(1);
    expect(d.search).toHaveBeenCalledWith('Belmira founded', expect.anything());
    expect(r.text).toBe('Belmira was founded in 1757 [1].');
    expect(r.web[0].ref).toBe(1);
    expect(shown).not.toContain('LOOKUP');
  });

  test('Online off: the hint for facts that can have changed is not sent (nothing to check them in)', async () => {
    const d = deps({ enabled: () => false });
    const ask = reply('Paris.');
    await askWithLookup(
      'Capital of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      {
        mayLookup: true,
      },
    );
    expect(ask.mock.calls[0][0]).toContain(LOOKUP_HINT);
    expect(ask.mock.calls[0][0]).not.toContain(LOOKUP_NOW_HINT);
  });

  test('nothing found or no internet: no fact that can have changed is asked for from memory', () => {
    for (const note of [lookupFailedNote('cup'), LOOKUP_OFFLINE_NOTE]) {
      expect(note).toMatch(/can have changed .* give none from memory/);
      expect(note).toMatch(/else answer from what you know and say it is not checked/);
    }
  });

  test('a plain answer it is sure of: one ask, nothing searched', async () => {
    const d = deps();
    const ask = reply('Paris.');
    const r = await askWithLookup(
      'Capital of France?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      { mayLookup: true },
    );
    expect(ask).toHaveBeenCalledTimes(1);
    expect(d.search).not.toHaveBeenCalled();
    expect(r.text).toBe('Paris.');
  });

  test('Online off and not sure: says it cannot check and how to go online', async () => {
    const d = deps({ enabled: () => false });
    const ask = reply('LOOKUP');
    const r = await askWithLookup(
      'When was Belmira founded?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      { mayLookup: true },
    );
    expect(r.text).toBe(LOOKUP_OFF_REPLY);
    expect(r.offAsked).toBe(true);
    expect(d.search).not.toHaveBeenCalled();
  });

  test('a second step: the model asks for one more search, and both are cited', async () => {
    const search = jest
      .fn()
      .mockResolvedValueOnce([src('Tim Berners-Lee', "He studied at The Queen's College, Oxford.")])
      .mockResolvedValueOnce([src("The Queen's College, Oxford", 'Founded in 1341.')]);
    const d = deps({ search, writeQuery: async () => ({ query: 'Tim Berners-Lee college' }) });
    const ask = reply("SEARCH The Queen's College Oxford founded", 'It was founded in 1341 [1].');
    const r = await askWithLookup(
      'When was his college founded?',
      false,
      build,
      ask,
      () => {},
      d,
      undefined,
      undefined,
      { force: true },
    );
    expect(search).toHaveBeenCalledTimes(2);
    expect(search.mock.calls[1][0]).toBe("The Queen's College Oxford founded");
    expect(d.undoLast).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[1][0]).toMatch(/\[1\] The Queen's College, Oxford/);
    expect(ask.mock.calls[1][0]).not.toMatch(/SEARCH/);
    expect(r.web.map((s) => s.ref)).toEqual([1, 2]);
    expect(r.webQuery).toBe("Tim Berners-Lee college; The Queen's College Oxford founded");
  });

  test('SEARCH with no words after a sentence: the sentence is the answer, not asked again', async () => {
    const d = deps({ writeQuery: async () => ({ query: 'Belmira founded' }) });
    const ask = reply('The sources do not say when it was founded [1]. SEARCH');
    const seen: string[] = [];
    const r = await askWithLookup(
      'When was Belmira founded?',
      false,
      build,
      ask,
      (t) => seen.push(t),
      d,
      undefined,
      undefined,
      { force: true },
    );
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.text).toBe('The sources do not say when it was founded [1].');
    expect(seen.join(' ')).not.toMatch(/SEARCH/);
  });

  test('pages are read in full: the passages that match the question are kept', async () => {
    const article = {
      query: {
        pages: [
          {
            extract:
              'Belmira is a town and municipality in Antioquia.\n== History ==\nThe town was founded in 1757 by settlers.\n== Geography ==\nIt lies in the mountains north of Medellín.',
          },
        ],
      },
    };
    const read = jest.fn(async () => article);
    const found = [
      src('Belmira', 'Belmira is a town and municipality in Antioquia.'),
      src('Other', 'other', 'DuckDuckGo'),
    ];
    const out = await readPages(found, 'What year was Belmira founded?', 'Belmira founded', read);
    expect(read).toHaveBeenCalledTimes(1);
    expect((read.mock.calls[0] as unknown[])[0]).toMatch(/titles=Belmira/);
    expect(out[0].text).toMatch(/founded in 1757/);
    expect(out.reduce((n, s) => n + s.text.length, 0)).toBeLessThanOrEqual(ANSWER_SOURCE_CHARS);
  });

  test("a follow-up offers the last lookup's sources again", async () => {
    keepSources([src('Peru', 'Peru, capital Lima.')], now);
    expect(earlierSources(now)[0].title).toBe('Peru');
    expect(earlierSources(new Date(now.getTime() + 11 * 60_000))).toEqual([]);
    const d = deps({ search: jest.fn(async () => [src('Lima', 'Lima has 10 million people.')]) });
    const ask = reply('About 10 million [1].');
    await askWithLookup(
      'And its population?',
      false,
      build,
      ask,
      () => {},
      d,
      { q: 'Capital of Peru?', a: 'Lima.' },
      undefined,
      { force: true, follows: true },
    );
    expect(ask.mock.calls[0][0]).toMatch(/\[1\] Lima .*\n\[2\] Peru/);
  });
});

describe('finding the right page', () => {
  const hit = (title: string, text: string): WebSource => ({
    name: 'Wikipedia',
    title,
    url: `https://en.wikipedia.org/wiki/${title.replace(/ /g, '_')}`,
    text,
  });

  test("Wikipedia's hits are reranked by the passage that matched the question", () => {
    const hits = [
      hit('Antioquia Department', 'Antioquia is one of the 32 departments of Colombia.'),
      hit('Antioquia brushfinch', 'The Antioquia brushfinch is a bird.'),
      hit('Belmira', 'Belmira is a town and municipality in Antioquia, Colombia, founded in 1757.'),
    ];
    const top = rankCandidates(
      hits,
      'What year was the municipality of Belmira, Antioquia, Colombia, founded?',
      'Belmira Antioquia founded',
    );
    expect(top.map((h) => h.title)).toEqual(['Belmira', 'Antioquia Department']);
  });

  test('words standing together as in the question count (W09: the jewel in the ring)', () => {
    const hits = [
      hit('Nigeen Lake', 'Nigeen Lake is sometimes referred to as "the jewel in the ring".'),
      hit(
        'Dal Lake',
        'Dal Lake is a lake in Srinagar, known as the "Jewel in the crown of Kashmir".',
      ),
      hit('Wular Lake', 'Wular Lake is one of the largest fresh water lakes in Asia, in Kashmir.'),
    ];
    const top = rankCandidates(
      hits,
      'Which lake in Kashmir, India, is known as "the jewel in the ring"?',
      'Kashmir lake jewel in the ring',
    );
    expect(top[0].title).toBe('Nigeen Lake');
  });

  test("the search words' names don't lift a page that only mentions them", () => {
    const hits = [
      hit(
        'Acquisition of Twitter by Elon Musk',
        'Elon Musk concluded the acquisition of Twitter on October 27, 2022.',
      ),
      hit('Talulah Riley', 'Talulah Riley is an English actress. She was married to Elon Musk.'),
    ];
    const top = rankCandidates(
      hits,
      'Who was the last person to buy Twitter?',
      'Elon Musk Twitter',
    );
    expect(top[0].title).toBe('Acquisition of Twitter by Elon Musk');
  });

  test("with nothing to tell them apart, Wikipedia's order stays", () => {
    const hits = [hit('A', 'x'), hit('B', 'y'), hit('C', 'z')];
    expect(rankCandidates(hits, 'the', 'of').map((h) => h.title)).toEqual(['A', 'B']);
  });

  test('searchWeb asks full-text search with snippets and reranks against the question', async () => {
    const asked: string[] = [];
    const json = async (url: string) => {
      asked.push(url);
      if (!url.includes('wikipedia')) return null;
      return {
        query: {
          search: [
            { title: 'Emily Dickinson Museum', snippet: 'The museum in Amherst' },
            {
              title: 'Emily Dickinson',
              snippet: 'Emily Dickinson was born in Amherst, Massachusetts',
            },
          ],
        },
      };
    };
    const r = await searchWeb(
      'Emily Dickinson born',
      {
        searx: '',
        news: false,
        feeds: [],
        now: new Date(),
        question: 'Where was Emily Dickinson born?',
      },
      { json, text: async () => null },
    );
    const w = new URL(asked.find((u) => u.includes('wikipedia'))!);
    expect(w.searchParams.get('list')).toBe('search');
    expect(w.searchParams.get('srprop')).toBe('snippet');
    expect(w.searchParams.get('srsearch')).toBe('Emily Dickinson born'); // never the question
    expect(r[0].title).toBe('Emily Dickinson');
  });

  test('an answer is kept for a while: the same address again costs no request', async () => {
    clearJsonCache();
    const f = jest.fn(async () => ({
      ok: true,
      json: async () => ({ n: 1 }),
    })) as unknown as typeof fetch;
    expect(await fetchJson('https://example.org/kept', 4000, f)).toEqual({ n: 1 });
    expect(await fetchJson('https://example.org/kept', 4000, f)).toEqual({ n: 1 });
    expect(f).toHaveBeenCalledTimes(1);
    const bad = jest.fn(async () => ({
      ok: false,
      json: async () => ({}),
    })) as unknown as typeof fetch;
    await fetchJson('https://example.org/failed', 4000, bad);
    await fetchJson('https://example.org/failed', 4000, bad);
    expect(bad).toHaveBeenCalledTimes(2); // a failure is never kept
    clearJsonCache();
  });

  test('the answer prompt says to point out a false premise, and the hint skips creative asks', () => {
    const p = webContext(
      [hit('Clint Eastwood', 'Eastwood won Best Director for Unforgiven.')],
      new Date(),
    );
    expect(p).toMatch(/takes for granted something .* is not so/);
    expect(LOOKUP_HINT).toMatch(
      /Ideas, suggestions, writing, opinions and advice need no looking up/,
    );
  });
});
