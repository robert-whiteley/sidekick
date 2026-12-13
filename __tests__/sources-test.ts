import {
  duckDuckGoHtmlUrl,
  duckDuckGoLiteUrl,
  ddgWords,
  dfValue,
  hasOperators,
  isDuckDuckGoCheck,
  nextPageForm,
  parseDuckDuckGoLite,
  withoutOperators,
  langOfQuery,
  searchFilters,
  gdeltSpan,
  rankResults,
  parseDuckDuckGoHtml,
  parseWikidata,
  resultAddress,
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
import { duckDuckGoResults, searchWeb } from '@/web/lookup';
// eslint-disable-next-line import/first
import { readSource } from '@/web/research';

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
      'https://html.duckduckgo.com/html/?q=christmas+markets&kp=1',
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
    const t = researchNothing('de: Christkindlesmarkt Besucher', [
      'Christkindlesmarkt Besucher',
      'x',
    ]);
    expect(t).toMatch(/I searched .* for "Christkindlesmarkt Besucher", "x"/);
    expect(t).toContain(
      '[Search Google in your browser](https://www.google.com/search?q=Christkindlesmarkt%20Besucher)',
    );
    expect(t).toMatch(/can't read those results back/);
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

describe('search filters and the rest of an Instant Answer', () => {
  it('reads when: and region: and leaves operators in the words', () => {
    expect(searchFilters('top guitars site:org when:y region:uk-en')).toEqual({
      words: 'top guitars site:org',
      filters: { when: 'y', region: 'uk-en' },
    });
    expect(langOfQuery('when:m de: Weihnachtsmarkt')).toEqual({
      lang: 'de',
      words: 'Weihnachtsmarkt',
    });
    expect(duckDuckGoHtmlUrl('x', { when: 'w', region: 'de-de' })).toBe(
      'https://html.duckduckgo.com/html/?q=x&kp=1&kl=de-de&df=w',
    );
    expect(gdeltSpan('y')).toBe('12m');
    expect(gdeltSpan()).toBe('7d');
  });
  it('ranks official and reference pages first, one per site before a second', () => {
    const w = (url: string) => ({ name: 'x', title: url, url, text: 't' });
    const r = rankResults([
      w('https://a.com/1'),
      w('https://a.com/2'),
      w('https://stats.gov.uk/x'),
      w('https://b.com/1'),
    ]);
    expect(r.map((x) => x.url)).toEqual([
      'https://stats.gov.uk/x',
      'https://a.com/1',
      'https://b.com/1',
      'https://a.com/2',
    ]);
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
      html: async (u: string) => {
        urls.push(u);
        return DDG;
      },
    };
    return { urls, get };
  };

  it('DuckDuckGo HTML is asked with the region and time filters the plan wrote', async () => {
    const { urls, get } = calls();
    const r = await searchWeb('top guitars site:org when:y region:uk-en', base, get);
    const ddg = urls.find((u) => u.startsWith('https://html.duckduckgo.com/html/'))!;
    const p = new URL(ddg).searchParams;
    expect(p.get('q')).toBe('top guitars site:org');
    expect([p.get('kl'), p.get('df'), p.get('kp')]).toEqual(['uk-en', 'y', '1']);
    expect(r.some((s) => s.url === 'https://example.org/plain')).toBe(true);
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

const LITE = `
<form action="/lite/" method="post"><input class='query' name="q" value="x"></form>
<table>
<tr><td>1.&nbsp;</td><td><a rel="nofollow" href="//duckduckgo.com/l/?uddg=https%3A%2F%2Fwww.mykxlg.com%2Fnews%2Fmarket&amp;rut=1" class='result-link'>Market sees <b>record</b> attendance</a></td></tr>
<tr><td>&nbsp;</td><td class='result-snippet'>The <b>market</b> set a record &amp; more.</td></tr>
<tr><td>2.&nbsp;</td><td><a rel="nofollow" href="//duckduckgo.com/y.js?ad_domain=x" class='result-link'>An ad</a></td></tr>
</table>
<form class="next_form" action="/lite/" method="post">
<input type="submit" class='navbutton' value="Next Page &gt;">
<input type="hidden" name="q" value="x y">
<input type="hidden" name="s" value="10">
<input type="hidden" name="dc" value="11">
<input type="hidden" name="vqd" value="4-123">
<input name="kl" value="us-en" type="hidden">
</form>`;

describe('DuckDuckGo operators, filters, lite page and following pages', () => {
  it('keeps operators, drops bangs and the first-result jump', () => {
    expect(ddgWords('!a shoes \\cats "exact phrase" -dogs site:gov.uk filetype:pdf')).toBe(
      'shoes cats "exact phrase" -dogs site:gov.uk filetype:pdf',
    );
    expect(ddgWords('x filetype:exe y')).toBe('x y');
    expect(hasOperators('a site:gov')).toBe(true);
    expect(hasOperators('plain words')).toBe(false);
    expect(withoutOperators('best "strat" -fake site:gov filetype:pdf sales')).toBe(
      'best strat fake sales',
    );
  });
  it('carries region and date filters, and only valid ones', () => {
    expect(searchFilters('cats when:y region:de-de').filters).toEqual({
      when: 'y',
      region: 'de-de',
    });
    expect(searchFilters('cats region:zz-zz').filters).toEqual({});
    expect(searchFilters('cats when:2024').filters.when).toBe('2024-01-01..2024-12-31');
    expect(dfValue('2024-01-01..2024-06-30')).toBe('2024-01-01..2024-06-30');
    expect(dfValue('x')).toBeNull();
    expect(duckDuckGoHtmlUrl('a', { when: 'm', region: 'uk-en' })).toBe(
      'https://html.duckduckgo.com/html/?q=a&kp=1&kl=uk-en&df=m',
    );
    expect(duckDuckGoLiteUrl('a', { region: 'bad' })).toBe(
      'https://lite.duckduckgo.com/lite/?q=a&kp=1',
    );
    expect(gdeltSpan('2024-01-01..2024-12-31')).toBe('12m');
  });
  it('reads the lite page, leaves ads out, and finds the Next form', () => {
    const r = parseDuckDuckGoLite(LITE);
    expect(r).toHaveLength(1);
    expect(r[0].url).toBe('https://www.mykxlg.com/news/market');
    expect(r[0].title).toBe('Market sees record attendance');
    expect(r[0].text).toBe('The market set a record & more.');
    const next = nextPageForm(LITE, 'https://lite.duckduckgo.com/lite/');
    expect(next?.url).toBe('https://lite.duckduckgo.com/lite/');
    expect(next?.body).toBe('q=x+y&s=10&dc=11&vqd=4-123&kl=us-en');
    expect(nextPageForm('<html></html>', 'https://lite.duckduckgo.com/lite/')).toBeNull();
  });
  it('knows the check page', () => {
    expect(
      isDuckDuckGoCheck('<div class="anomaly-modal">Unfortunately, bots use DuckDuckGo too.'),
    ).toBe(true);
    expect(isDuckDuckGoCheck(DDG)).toBe(false);
  });
  it('searchWeb falls back to lite, then drops operators, and follows page two for research', async () => {
    const calls: string[] = [];
    const get = {
      json: async () => null,
      text: async () => null,
      html: async (u: string) => {
        calls.push(u);
        if (u.includes('html.duckduckgo.com')) return '<html>nothing</html>';
        return /site%3Agov/.test(u) ? '<html>none</html>' : LITE;
      },
      post: async (u: string, b: string) => {
        calls.push(`POST ${u} ${b}`);
        return LITE.replace('market', 'market2').replace('mykxlg', 'other');
      },
    };
    const r = await duckDuckGoResults('best market site:gov', {}, get, true);
    expect(r.map((x) => x.domain)).toEqual(['mykxlg.com', 'other.com']);
    expect(calls.some((c) => c.startsWith('POST https://lite.duckduckgo.com/lite/'))).toBe(true);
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
