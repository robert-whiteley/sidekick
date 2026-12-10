import {
  browserSearchLink,
  duckDuckGoHtmlUrl,
  langOfQuery,
  parseDuckDuckGoHtml,
  parseWikidata,
  resultAddress,
  wikidataUrl,
} from '@/web/sources-logic';
import { researchNothing } from '@/web/research-logic';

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

const DDG = `
<div class="result results_links web-result ">
  <h2 class="result__title"><a rel="nofollow" class="result__a" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fchristmaswanders.com%2Fchristmas%2Dmarket%2Dstatistics%2F&amp;rut=abc">Christmas Market Statistics 2026: 568 Facts &amp; Figures</a></h2>
  <a class="result__snippet" href="//duckduckgo.com/l/?uddg=x">Nuremberg draws <b>2 million</b> visitors a year &amp; Cologne about 4 million.</a>
</div>
<div class="result result--ad"><h2><a class="result__a" href="//duckduckgo.com/y.js?ad_domain=shop.example&amp;u=1">An ad</a></h2></div>
<div class="result"><h2><a class="result__a" href="https://example.org/plain">Plain link</a></h2>
<a class="result__snippet" href="x">A page.</a></div>
<div class="result"><h2><a class="result__a" href="http://insecure.example/">Insecure</a></h2></div>
`;

describe('DuckDuckGo results page', () => {
  it('reads the site, title and snippet; leaves out ads and non-https', () => {
    expect(duckDuckGoHtmlUrl('christmas markets')).toBe(
      'https://html.duckduckgo.com/html/?q=christmas+markets',
    );
    const r = parseDuckDuckGoHtml(DDG);
    expect(r.map((x) => x.url)).toEqual([
      'https://christmaswanders.com/christmas-market-statistics/',
      'https://example.org/plain',
    ]);
    expect(r[0].title).toBe('Christmas Market Statistics 2026: 568 Facts & Figures');
    expect(r[0].text).toBe('Nuremberg draws 2 million visitors a year & Cologne about 4 million.');
    expect(r[0].domain).toBe('christmaswanders.com');
    expect(parseDuckDuckGoHtml('<html>a challenge page</html>')).toEqual([]);
    expect(resultAddress('//duckduckgo.com/y.js?ad=1')).toBeNull();
  });
});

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
    const t = researchNothing('de: Christkindlesmarkt Besucher');
    expect(t).toMatch(/couldn't find anything online/);
    expect(t).toContain(
      '[Search Google in your browser](https://www.google.com/search?q=Christkindlesmarkt%20Besucher)',
    );
    expect(t).toMatch(/can't read those results back/);
    expect(browserSearchLink('x', 'duckduckgo')).toContain('Search DuckDuckGo in your browser');
  });
});

describe('searchWeb with the wider sources', () => {
  const wikiJson = {
    query: { search: [{ title: 'Nuremberg Christmas Market', snippet: 'A <b>market</b>' }] },
  };
  it('DuckDuckGo results join the Wikipedia page; research adds Wikidata and other-language pages', async () => {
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
      html: async () => DDG,
    };
    const base = { searx: '', news: false, feeds: [], now: new Date(2026, 11, 10) };
    const quick = await searchWeb('christmas markets visitors', base, get);
    expect(quick.length).toBeLessThanOrEqual(3);
    expect(
      quick.some((s) => s.url === 'https://christmaswanders.com/christmas-market-statistics/'),
    ).toBe(true);
    expect(urls.some((u) => u.includes('wikidata.org'))).toBe(false);

    const deep = await searchWeb('de: Christkindlesmarkt Besucher', { ...base, deep: true }, get);
    expect(urls.some((u) => u.startsWith('https://de.wikipedia.org/'))).toBe(true);
    expect(deep.some((s) => s.name === 'Wikidata' && /2,000,000/.test(s.text))).toBe(true);
  });
});
