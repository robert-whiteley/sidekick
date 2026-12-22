/**
 * Latest results and recent events (current-logic.ts): a news question's current Wikipedia page,
 * the part of it edited most lately (tables read as rows), the date of what was found, and the
 * web search when nothing is fresh enough. Wikitext here is made up for the tests.
 */
import {
  aboutIt,
  ageDays,
  currentCandidates,
  currentExcerpt,
  currentSearchUrl,
  currentSource,
  editedSections,
  freshnessNote,
  historyUrl,
  newestDay,
  parseHistory,
  parseWikitext,
  STALE_DAYS,
  staleNews,
  wikitextPlain,
  wikitextUrl,
} from '@/web/current-logic';
import type { WebSource } from '@/web/lookup-logic';
import { parseWikipediaSearch, termsOf, wikipediaSearchUrl } from '@/web/research-logic';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn(async () => []) }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/llm', () => ({
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
}));

// eslint-disable-next-line import/first
import { askWithLookup, type LookupDeps, searchWeb } from '@/web/lookup';

const NOW = new Date('2026-12-21T10:00:00Z');

const hit = (title: string, edited?: string, lang = 'en'): WebSource => ({
  name: 'Wikipedia',
  title,
  url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  text: '',
  ...(edited ? { edited } : {}),
});

const PAGE = [
  '{{Short description|A made-up league season}}',
  '{{Infobox season|name=Glass Cup|teams=4|champion=Kestrels|year=2026}}',
  "The '''2026 Glass Cup''' was the ninth season of the [[Glass Cup]], a made-up rowing league.<ref>{{cite web|url=https://example.org|title=x|date=1 May 2026}}</ref>",
  '== Teams ==',
  'Four crews took part, as in [[2025 Glass Cup|the year before]].',
  '== Season ==',
  '=== Early rounds ===',
  '[[File:Boat.jpg|thumb|A boat [[on a lake]].]]',
  'The [[Herons (rowing)|Herons]] won the first three rounds.',
  '=== Late rounds ===',
  'Round seven was held in fog and the Otters won it by a length.',
  'In the last round, the Kestrels beat the Herons by two seconds to take the cup.<ref name="a"/>',
  '== Results ==',
  '{| class="wikitable"',
  '! Round !! Venue !! Winner',
  '|-',
  '! 1',
  '| Lake One || style="x" | {{flagg|cxxlo|Herons}}',
  '|-',
  '| 2 || Lake Two || Herons',
  '|-',
  '| 3 || Lake Three || Herons',
  '|-',
  '| 4 || Lake Four || Otters',
  '|-',
  '| 5 || Lake Five || Kestrels',
  '|-',
  '| 6 || Lake Six || ',
  '|}',
  '== References ==',
  '{{reflist}}',
].join('\n');

const HISTORY = {
  query: {
    pages: [
      {
        title: '2026 Glass Cup',
        revisions: [
          { timestamp: '2026-12-20T18:00:00Z', comment: '/* Teams */ typo', minor: true },
          { timestamp: '2026-12-19T09:00:00Z', comment: '/* Late rounds */ last round' },
          { timestamp: '2026-12-19T08:00:00Z', comment: '/* Results */ round 5' },
          { timestamp: '2026-12-18T08:00:00Z', comment: '/* Late rounds */ round seven' },
          { timestamp: '2026-12-17T08:00:00Z', comment: 'bot: fixed links' },
          { timestamp: '2026-10-01T08:00:00Z', comment: '/* Teams */ old' },
        ],
      },
    ],
  },
};

describe('dates', () => {
  it('counts whole days, never below none', () => {
    expect(ageDays('2026-12-21', NOW)).toBe(0);
    expect(ageDays('2026-12-14T23:59:00Z', NOW)).toBe(7);
    expect(ageDays('2026-12-30', NOW)).toBe(0);
    expect(ageDays('not a day', NOW)).toBeNull();
  });
});

describe('the current page', () => {
  it('candidates: changed lately and about the search words, the question’s own language first', () => {
    const glass = (title: string, edited?: string, lang = 'en') => ({
      ...hit(title, edited, lang),
      text: 'the glass cup rowing season',
    });
    const en = [
      glass('2026 Glass Cup', '2025-01-01T00:00:00Z'),
      hit('2026 Paper Cup', '2026-12-20T09:00:00Z'),
      glass('2026 Glass Cup', '2026-12-19T09:00:00Z'),
    ];
    const de = [glass('Glaspokal 2026', '2026-12-20T09:00:00Z', 'de')];
    // The old page and the page about something else are passed over.
    expect(currentCandidates([en], 'glass cup rowing', NOW).map((h) => h.title)).toEqual([
      '2026 Glass Cup',
    ]);
    expect(currentCandidates([de, en], 'glass cup rowing', NOW).map((h) => h.url)).toEqual([
      de[0].url,
      en[2].url,
    ]);
    expect(currentCandidates([[hit('2026 Glass Cup')]], 'glass cup', NOW)).toEqual([]);
    expect(aboutIt('2026 Glass Cup rowing', termsOf('glass cup rowing results'))).toBe(true);
    expect(aboutIt('2026 Paper Cup', termsOf('glass cup rowing results'))).toBe(false);
  });

  it('searches for a page whose title holds the year', () => {
    const u = new URL(currentSearchUrl('glass cup winner 2025', 'fr', NOW)!);
    expect(u.hostname).toBe('fr.wikipedia.org');
    expect(u.searchParams.get('srsearch')).toBe('glass cup winner intitle:2025');
    expect(u.searchParams.get('srprop')).toBe('snippet|timestamp');
    expect(new URL(currentSearchUrl('glass cup', 'en', NOW)!).searchParams.get('srsearch')).toBe(
      'glass cup intitle:2026',
    );
    expect(currentSearchUrl('2026', 'en', NOW)).toBeNull();
  });

  it('search hits carry their last change only for a news search', () => {
    expect(wikipediaSearchUrl('glass cup', 8, 'en', true)).toContain('srprop=snippet%7Ctimestamp');
    expect(wikipediaSearchUrl('glass cup', 8)).toMatch(/srprop=snippet$/);
    const parsed = parseWikipediaSearch({
      query: {
        search: [{ title: 'A', snippet: 's', timestamp: '2026-12-01T00:00:00Z' }, { title: 'B' }],
      },
    });
    expect(parsed[0].edited).toBe('2026-12-01T00:00:00Z');
    expect(parsed[1].edited).toBeUndefined();
  });

  it('asks the page’s own Wikipedia for its edits and its wikitext', () => {
    expect(historyUrl('fr', 'Coupe 2026')).toMatch(/^https:\/\/fr\.wikipedia\.org\/w\/api\.php\?/);
    expect(historyUrl('en', 'X')).toContain('rvprop=timestamp%7Ccomment%7Cflags');
    expect(wikitextUrl('en', 'X')).toContain('rvprop=content%7Ctimestamp');
  });

  it('reads the section of each edit from MediaWiki’s own mark, in any language', () => {
    const edits = parseHistory({
      query: {
        pages: [
          {
            revisions: [
              { timestamp: '2026-12-20T00:00:00Z', comment: '/* Ergebnisse */ Runde 5' },
              { timestamp: '2026-12-19T00:00:00Z', comment: 'kein Abschnitt' },
              { timestamp: '2026-12-18T00:00:00Z', comment: '/* 結果 */', minor: true },
            ],
          },
        ],
      },
    });
    expect(edits).toEqual([
      { at: '2026-12-20T00:00:00Z', section: 'Ergebnisse', minor: false },
      { at: '2026-12-19T00:00:00Z', section: undefined, minor: false },
      { at: '2026-12-18T00:00:00Z', section: '結果', minor: true },
    ]);
    expect(parseHistory(null)).toEqual([]);
  });

  it('ranks the sections edited lately: most edits first; minor and old edits left out', () => {
    expect(editedSections(parseHistory(HISTORY), NOW)).toEqual([
      { heading: 'Late rounds', at: '2026-12-19T09:00:00Z' },
      { heading: 'Results', at: '2026-12-19T08:00:00Z' },
    ]);
  });
});

describe('wikitext as plain lines', () => {
  it('keeps link labels and names in templates; drops citations, pictures and option codes', () => {
    const lines = wikitextPlain(PAGE.split('== Teams ==')[0]);
    expect(lines).toEqual([
      'The 2026 Glass Cup was the ninth season of the Glass Cup, a made-up rowing league.',
    ]);
    expect(
      wikitextPlain(
        '[[File:Boat.jpg|thumb|A boat [[on a lake]].]] Rowed by {{sortname|Ada|Lind}}.',
      ),
    ).toEqual(['Rowed by Ada Lind.']);
  });

  it('reads a table as rows: the header, the first and last full rows', () => {
    const table = PAGE.slice(PAGE.indexOf('{|'), PAGE.indexOf('|}') + 2);
    expect(wikitextPlain(table)).toEqual([
      'Round · Venue · Winner',
      '1 · Lake One · Herons',
      '2 · Lake Two · Herons',
      '…',
      '4 · Lake Four · Otters',
      '5 · Lake Five · Kestrels',
    ]);
  });
});

describe('what the current page says now', () => {
  it('the opening, then the sections edited most lately, dated by the most edited one', () => {
    const ex = currentExcerpt(PAGE, parseHistory(HISTORY), 'who took the cup', NOW)!;
    expect(ex.at).toBe('2026-12-19T09:00:00Z');
    expect(ex.text.split('\n')[0]).toMatch(/^The 2026 Glass Cup was the ninth season/);
    expect(ex.text).toContain('## Late rounds');
    expect(ex.text).toContain('the Kestrels beat the Herons by two seconds');
    expect(ex.text).toContain('## Results');
    expect(ex.text).toContain('5 · Lake Five · Kestrels');
    // Sections nobody edited lately are not quoted.
    expect(ex.text).not.toContain('Four crews');
    const src = currentSource(hit('2026 Glass Cup', '2026-12-19T09:00:00Z'), ex);
    expect(src).toMatchObject({
      name: 'Wikipedia',
      date: '2026-12-19',
      licence: 'CC BY-SA 4.0',
      record: true,
    });
  });

  it('with no section named in the edits: the opening, dated by the last edit', () => {
    const ex = currentExcerpt(PAGE, [{ at: '2026-12-17T08:00:00Z', minor: false }], 'cup', NOW)!;
    expect(ex.text).toMatch(/^The 2026 Glass Cup/);
    expect(ex.at).toBe('2026-12-17T08:00:00Z');
    expect(currentExcerpt('', [], 'cup', NOW)).toBeNull();
  });

  it('reads a content reply', () => {
    const json = {
      query: {
        pages: [{ revisions: [{ timestamp: 't', slots: { main: { content: 'abc' } } }] }],
      },
    };
    expect(parseWikitext(json)).toEqual({ text: 'abc', at: 't' });
    expect(parseWikitext({})).toEqual({ text: '', at: undefined });
  });
});

describe('freshness', () => {
  const dated = (date?: string): WebSource => ({
    name: 'n',
    title: 't',
    url: 'https://x',
    text: 't',
    date,
  });
  it('finds the newest dated source', () => {
    expect(newestDay([dated('2026-12-01'), dated('2026-12-18'), dated()], NOW)).toEqual({
      day: '2026-12-18',
      age: 3,
    });
    expect(newestDay([dated()], NOW)).toBeNull();
  });
  it('is stale with no dated source or only old ones', () => {
    expect(staleNews([dated('2026-12-18')], NOW)).toBe(false);
    expect(staleNews([dated('2026-12-01')], NOW)).toBe(true);
    expect(staleNews([dated()], NOW)).toBe(true);
  });
  it('tells the answer to give the date, and that old news may be out of date', () => {
    expect(freshnessNote([dated()], NOW)).toBe('');
    const fresh = freshnessNote([dated('2026-12-20')], NOW);
    expect(fresh).toContain('give the date of the source');
    expect(fresh).not.toContain('out of date');
    expect(freshnessNote([dated('2026-12-01')], NOW)).toContain(`2026-12-01, ${20} days ago`);
    expect(20).toBeGreaterThan(STALE_DAYS);
  });
});

describe('a news search reads the current page', () => {
  const getters = (searchTime = '2026-12-19T09:00:00Z') => {
    const asked: string[] = [];
    return {
      asked,
      text: async () => null,
      json: async (url: string) => {
        asked.push(url);
        if (url.includes('intitle'))
          return {
            query: {
              search: [
                { title: '2026 Glass Cup', snippet: 'rowing season cup', timestamp: searchTime },
              ],
            },
          };
        if (url.includes('list=search'))
          return { query: { search: [{ title: 'Rowing', snippet: 'rowing glass cup boats' }] } };
        if (url.includes('rvprop=timestamp%7Ccomment')) return HISTORY;
        if (url.includes('rvprop=content%7Ctimestamp'))
          return {
            query: {
              pages: [
                {
                  title: '2026 Glass Cup',
                  revisions: [{ timestamp: searchTime, slots: { main: { content: PAGE } } }],
                },
              ],
            },
          };
        return {};
      },
    };
  };
  const opts = { searx: '', news: true, feeds: [], now: NOW, question: 'Who took the Glass Cup?' };

  it('first among the news, dated and credited', async () => {
    const g = getters();
    const r = await searchWeb('2026 Glass Cup rowing', opts, g);
    expect(r[0]).toMatchObject({ name: 'Wikipedia', title: '2026 Glass Cup', date: '2026-12-19' });
    expect(r[0].text).toContain('Kestrels');
    expect(g.asked.some((u) => u.includes('intitle%3A2026'))).toBe(true);
    // With no news found, the encyclopedia's hits still follow it.
    expect(r.map((s) => s.title)).toContain('Rowing');
  });

  it('not for a page unchanged lately, nor for a question that is not news', async () => {
    const old = getters('2026-10-01T00:00:00Z');
    const r = await searchWeb('2026 Glass Cup rowing', opts, old);
    expect(old.asked.some((u) => u.includes('rvprop=content%7Ctimestamp'))).toBe(false);
    expect(r.every((s) => !s.record)).toBe(true);
    const facts = getters();
    await searchWeb('2026 Glass Cup rowing', { ...opts, news: false }, facts);
    expect(facts.asked.some((u) => u.includes('rvprop'))).toBe(false);
    expect(facts.asked.some((u) => u.includes('timestamp'))).toBe(false);
  });
});

describe('a news answer with nothing fresh', () => {
  const deps = (found: WebSource[]): LookupDeps => ({
    enabled: () => true,
    searxUrl: () => '',
    feeds: () => [],
    knownNames: async () => [],
    online: async () => true,
    search: async () => found,
    writeQuery: async () => ({ query: 'glass cup winner', news: true }),
    now: () => NOW,
  });
  const run = (found: WebSource[], prompts: string[]) =>
    askWithLookup(
      'Who took the Glass Cup?',
      false,
      (w) => w,
      async (p) => {
        prompts.push(p);
        return { text: 'The Kestrels [1].', stats: { totalMs: 1, ttftMs: 1 } };
      },
      () => {},
      deps(found),
      undefined,
      undefined,
      { force: true, news: true },
    );
  const src = (date?: string): WebSource => ({
    name: 'Wikipedia',
    title: '2026 Glass Cup',
    url: 'https://en.wikipedia.org/wiki/2026_Glass_Cup',
    text: 'The Kestrels took the cup.',
    date,
  });

  it('fresh: answered with its date, no web search after', async () => {
    const prompts: string[] = [];
    const r = await run([src('2026-12-19')], prompts);
    expect(r.stale).toBeUndefined();
    expect(prompts[0]).toContain('(2026-12-19)');
    expect(prompts[0]).toContain('give the date of the source');
  });

  it('old: says it may be out of date, and the web search follows', async () => {
    const prompts: string[] = [];
    const r = await run([src('2026-11-02')], prompts);
    expect(r.stale).toBe(true);
    expect(prompts[0]).toContain('may be out of date');
  });

  it('a question that is not news is never stale', async () => {
    const prompts: string[] = [];
    const d = { ...deps([src()]), writeQuery: async () => ({ query: 'glass cup', news: false }) };
    const r = await askWithLookup(
      'Glass Cup?',
      false,
      (w) => w,
      async () => ({ text: 'x [1]', stats: { totalMs: 1, ttftMs: 1 } }),
      () => {},
      d,
      undefined,
      undefined,
      { force: true },
    );
    expect(r.stale).toBeUndefined();
    expect(prompts).toEqual([]);
  });
});
