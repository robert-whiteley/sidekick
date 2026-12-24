import {
  ddgWords,
  langOfQuery,
  searchFilters,
  gdeltSpan,
  parseWikidata,
  wikidataUrl,
} from '@/web/sources-logic';
import { researchNothing } from '@/web/research-logic';
import {
  duckDuckGoUrl,
  parseDuckDuckGo,
  parseDuckDuckGoMore,
  wikidataIdOf,
} from '@/web/lookup-logic';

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
import { searchWeb } from '@/web/lookup';
// eslint-disable-next-line import/first
import { readSource } from '@/web/research';

// The words of a search are read by the model before they leave (query-check-test.ts): not here.
jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

describe('Wikidata figures', () => {
  const json = {
    entities: {
      Q1: {
        labels: { en: { value: 'Nuremberg Christmas Market' } },
        descriptions: { en: { value: 'annual market in Germany' } },
        claims: {
          P1174: [
            {
              rank: 'normal',
              mainsnak: { datavalue: { value: { amount: '+1800000' } } },
              qualifiers: { P585: [{ datavalue: { value: { time: '+2018-00-00T00:00:00Z' } } }] },
            },
            {
              rank: 'normal',
              mainsnak: { datavalue: { value: { amount: '+2000000' } } },
              qualifiers: { P585: [{ datavalue: { value: { time: '+2019-00-00T00:00:00Z' } } }] },
            },
          ],
          P571: [
            {
              rank: 'normal',
              mainsnak: { datavalue: { value: { time: '+1545-01-01T00:00:00Z' } } },
            },
          ],
        },
      },
      Q2: { labels: { en: { value: 'No figures' } }, claims: {} },
      '-1': { missing: '' },
    },
  };
  it('the latest figure of each kind, as one line', () => {
    const r = parseWikidata(json);
    expect(r).toHaveLength(1);
    expect(r[0].name).toBe('Wikidata');
    expect(r[0].text).toBe(
      'Nuremberg Christmas Market, annual market in Germany: visitors per year 2,000,000 (2019); founded 1545.',
    );
    expect(r[0].url).toBe('https://www.wikidata.org/wiki/Q1');
  });
  it('asks by the Wikipedia titles', () => {
    expect(wikidataUrl(['Nuremberg Christmas Market', 'Cologne'], 'en')).toContain(
      'sites=enwiki&titles=Nuremberg+Christmas+Market%7CCologne',
    );
  });
});

describe('a place’s own Wikipedia, and nothing found', () => {
  it('a language code prefix picks the Wikipedia; other prefixes stay words', () => {
    expect(langOfQuery('de: Christkindlesmarkt Besucher')).toEqual({
      lang: 'de',
      words: 'Christkindlesmarkt Besucher',
    });
    expect(langOfQuery('xx: words')).toEqual({ lang: 'en', words: 'xx: words' });
    expect(langOfQuery('largest markets')).toEqual({ lang: 'en', words: 'largest markets' });
  });
  it('the fallback is a browser link and says the results cannot be read back', () => {
    const t = researchNothing('de: Christkindlesmarkt Besucher', [
      'Christkindlesmarkt Besucher',
      'x',
    ]);
    expect(t).toMatch(/I searched .* for "Christkindlesmarkt Besucher", "x"/);
    expect(t).toContain(
      '[Search Google in your browser](https://www.google.com/search?q=Christkindlesmarkt%20Besucher)',
    );
    expect(t).toMatch(/I don't read Google's results page\. In Search the web, open a result/);
  });
});

describe('searchWeb with the wider sources', () => {
  const wikiJson = {
    query: { search: [{ title: 'Nuremberg Christmas Market', snippet: 'A <b>market</b>' }] },
  };
  it('the quick lookup is Wikipedia; research adds Wikidata and other-language pages', async () => {
    const urls: string[] = [];
    const get = {
      json: async (u: string) => {
        urls.push(u);
        if (u.includes('wikidata.org'))
          return {
            entities: {
              Q1: {
                labels: { en: { value: 'Nuremberg Christmas Market' } },
                claims: {
                  P1174: [
                    { rank: 'normal', mainsnak: { datavalue: { value: { amount: '+2000000' } } } },
                  ],
                },
              },
            },
          };
        return u.includes('wikipedia.org') ? wikiJson : null;
      },
      text: async () => null,
    };
    const base = { searx: '', news: false, feeds: [], now: new Date(2026, 11, 10) };
    const quick = await searchWeb('christmas markets visitors', base, get);
    expect(quick.length).toBeLessThanOrEqual(3);
    expect(quick.some((s) => s.name === 'Wikipedia')).toBe(true);
    expect(urls.some((u) => u.includes('wikidata.org'))).toBe(false);

    const deep = await searchWeb('de: Christkindlesmarkt Besucher', { ...base, deep: true }, get);
    expect(urls.some((u) => u.startsWith('https://de.wikipedia.org/'))).toBe(true);
    expect(deep.some((s) => s.name === 'Wikidata' && /2,000,000/.test(s.text))).toBe(true);
  });
});

describe('search filters and the rest of an Instant Answer', () => {
  it('reads when: and leaves other words as they are', () => {
    expect(searchFilters('top guitars when:y')).toEqual({
      words: 'top guitars',
      filters: { when: 'y' },
    });
    expect(langOfQuery('when:m de: Weihnachtsmarkt')).toEqual({
      lang: 'de',
      words: 'Weihnachtsmarkt',
    });
    expect(gdeltSpan('y')).toBe('12m');
    expect(gdeltSpan()).toBe('7d');
  });
  it('turns infobox, official site and meanings into short sources', () => {
    const r = parseDuckDuckGoMore({
      Heading: 'Mercury',
      Type: 'D',
      Infobox: { content: [{ data_type: 'string', label: 'Founded', value: '1954' }] },
      Results: [{ FirstURL: 'https://mercury.example/', Text: 'Official site' }],
      RelatedTopics: [{ Text: 'Mercury (planet)' }, { Text: 'Mercury (element)' }],
    });
    expect(r.map((x) => x.name)).toEqual([
      'DuckDuckGo / facts',
      'DuckDuckGo / official site',
      'DuckDuckGo / meanings',
    ]);
    expect(r[0].text).toContain('Founded: 1954');
  });
});

describe('each source is called from searchWeb and research', () => {
  const base = { searx: '', news: false, feeds: [], now: new Date(2026, 11, 10) };
  const calls = () => {
    const urls: string[] = [];
    const get = {
      json: async (u: string) => {
        urls.push(u);
        if (u.includes('gdeltproject'))
          return {
            articles: [
              {
                title: 'Markets draw record crowds',
                url: 'https://news.example.org/a',
                domain: 'news.example.org',
                seendate: '20261209T101500Z',
              },
            ],
          };
        return null;
      },
      text: async () => null,
    };
    return { urls, get };
  };

  it('no search engine results page is requested, only the APIs', async () => {
    const { urls, get } = calls();
    await searchWeb('top guitars when:y', base, get);
    expect(
      urls.some((u) => /\/\/(html|lite)\.duckduckgo\.com|google\.[a-z.]+\/search/.test(u)),
    ).toBe(false);
    expect(urls.some((u) => u.startsWith('https://api.duckduckgo.com/'))).toBe(true);
  });

  it('GDELT is asked for a news question, over the span the filter names', async () => {
    const { urls, get } = calls();
    const r = await searchWeb('christmas markets crowds when:y', { ...base, news: true }, get);
    const g = urls.find((u) => u.includes('api.gdeltproject.org'))!;
    expect(new URL(g).searchParams.get('timespan')).toBe('12m');
    expect(r.some((s) => s.name === 'GDELT')).toBe(true);
    const none = calls();
    await searchWeb('christmas markets crowds', base, none.get);
    expect(none.urls.some((u) => u.includes('gdeltproject'))).toBe(false);
  });

  it('a result page that is not Wikipedia is fetched and read as text', async () => {
    const fetched: string[] = [];
    const text = await readSource(
      { name: 'x', title: 'Stats', url: 'https://christmaswanders.com/s/', text: '' },
      {
        json: async () => null,
        page: async (u) => {
          fetched.push(u);
          return '<html><body><h1>Visitors</h1><p>The Nuremberg Christmas market had 2 million visitors in the last season, the organisers said in their yearly report to the city council.</p></body></html>';
        },
      },
    );
    expect(fetched).toEqual(['https://christmaswanders.com/s/']);
    expect(text).toContain('2 million visitors');
  });

  it('research with nothing found ends on the Google link, and run by run, not elsewhere', () => {
    const t = researchNothing('guitar sales nobody wrote about', ['a b']);
    expect(t.match(/google\.com\/search\?q=guitar%20sales%20nobody%20wrote%20about/g)).toHaveLength(
      1,
    );
  });
});

describe('DuckDuckGo Instant Answer words', () => {
  it('keeps operators, drops bangs and the first-result jump', () => {
    expect(ddgWords('!a shoes \\cats "exact phrase" -dogs site:gov.uk filetype:pdf')).toBe(
      'shoes cats "exact phrase" -dogs site:gov.uk filetype:pdf',
    );
    expect(ddgWords('x filetype:exe y')).toBe('x y');
  });
  it('carries the date filter', () => {
    expect(searchFilters('cats when:y').filters).toEqual({ when: 'y' });
    expect(searchFilters('cats region:zz-zz').filters).toEqual({});
    expect(searchFilters('cats when:2024').filters.when).toBe('2024-01-01..2024-12-31');
    expect(gdeltSpan('2024-01-01..2024-12-31')).toBe('12m');
  });
});

describe('every useful Instant Answer field', () => {
  const article = {
    Type: 'A',
    Heading: 'Christkindlesmarkt, Nuremberg',
    Entity: 'recurring event',
    AbstractURL: 'https://en.wikipedia.org/wiki/X',
    OfficialWebsite: 'https://www.christkindlesmarkt.de/en/',
    Infobox: {
      content: [
        { data_type: 'string', label: 'Attendance', value: 'ca. 2 million' },
        { data_type: 'wikidata_id', label: 'Wikidata id', value: 'Q832700' },
      ],
    },
    RelatedTopics: [{ Text: 'Christianity in Bavaria' }],
  };
  it('reads facts with the entity, the official site, related topics, and the Wikidata id', () => {
    const more = parseDuckDuckGoMore(article);
    expect(more.map((m) => m.name)).toEqual([
      'DuckDuckGo / facts',
      'DuckDuckGo / official site',
      'DuckDuckGo / related',
    ]);
    expect(more[0].text).toContain('(recurring event)');
    expect(more[0].text).toContain('Attendance: ca. 2 million');
    expect(more[1].url).toBe('https://www.christkindlesmarkt.de/en/');
    expect(wikidataIdOf(article)).toBe('Q832700');
    expect(wikidataIdOf({})).toBeNull();
  });
  it('lists a disambiguation page’s meanings and named groups', () => {
    const m = parseDuckDuckGoMore({
      Type: 'D',
      Heading: 'Mercury',
      RelatedTopics: [
        { Text: 'Mercury (planet) The first planet' },
        { Name: 'Companies', Topics: [{ Text: 'a' }, { Text: 'b' }] },
      ],
    });
    expect(m[0].text).toBe('Mercury (planet) The first planet | Also: Companies (2)');
  });
  it('names a typed answer, and asks without redirects', () => {
    expect(parseDuckDuckGo({ Answer: '4', AnswerType: 'calc', Heading: '' })?.name).toBe(
      'DuckDuckGo / calc',
    );
    const u = duckDuckGoUrl('!a shoes');
    expect(u).toContain('no_redirect=1');
    expect(u).toContain('skip_disambig=0');
    expect(u).toContain('q=shoes');
  });
});
