/**
 * A source link must open a page a person can read, never a data service. The weather source
 * pointed at api.met.no (the service host), which answers a browser with 403 Forbidden. This
 * checks the rule itself and runs the sources every tool produces through it.
 */
import ddgAbstract from './fixtures/web/ddg-abstract.json';
import gdelt from './fixtures/web/gdelt-artlist.json';
import searx from './fixtures/web/searxng.json';
import wikiCurrent from './fixtures/web/wikipedia-current-events.json';
import wiki from './fixtures/web/wikipedia-search.json';

import { humanSourceUrl, linkableSource } from '@/web/source-link';
import {
  parseDuckDuckGo,
  parseSearx,
  parseWikipedia,
  parseWikipediaPages,
  type WebSource,
} from '@/web/lookup-logic';
import {
  feedSources,
  interleave,
  parseCurrentEvents,
  parseFeed,
  parseGdelt,
} from '@/web/news-logic';
import { parseWikipediaSearch } from '@/web/research-logic';
import { MET_SOURCE_URL } from '@/web/weather-logic';

declare const __dirname: string;
const fs = jest.requireActual<{
  readFileSync: (p: string, enc: 'utf8') => string;
  readdirSync: (
    p: string,
    o: { withFileTypes: true },
  ) => { name: string; isDirectory(): boolean }[];
}>('fs');
const fixture = (f: string) => fs.readFileSync(`${__dirname}/fixtures/web/${f}`, 'utf8');

describe('which addresses are pages a person can open', () => {
  it('accepts ordinary pages', () => {
    for (const u of [
      'https://en.wikipedia.org/wiki/Cat',
      'https://www.met.no/en',
      'https://duckduckgo.com/',
      'https://www.bbc.co.uk/news/articles/c1',
      'http://news.example.org/story?id=4',
    ])
      expect(humanSourceUrl(u)).toBe(u);
  });
  it('refuses data services and anything that is not a web page', () => {
    for (const u of [
      'https://api.met.no/',
      'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=1&lon=2',
      'https://api.duckduckgo.com/?q=x&format=json',
      'https://en.wikipedia.org/w/api.php?action=query&titles=Cat',
      'https://en.wikipedia.org/api/rest_v1/page/summary/Cat',
      'https://example.org/data.json',
      'https://example.org/feed.xml',
      'https://example.org/page?format=json',
      'https://user:pw@example.org/',
      'https://localhost/',
      'ftp://example.org/file',
      'javascript:alert(1)',
      'intent://x#Intent;end',
      '',
      'not a url',
    ])
      expect([u, humanSourceUrl(u)]).toEqual([u, null]);
    expect(humanSourceUrl(undefined)).toBeNull();
  });
  it('blanks a source address that is not a page, keeps the source', () => {
    const s = { name: 'MET Norway', title: 'Forecast', url: 'https://api.met.no/', text: 'x' };
    expect(linkableSource(s)).toEqual({ ...s, url: '' });
    const ok = { ...s, url: 'https://www.met.no/en' };
    expect(linkableSource(ok)).toBe(ok);
  });
});

describe('every source a tool produces is a human page', () => {
  const produced: [string, WebSource[]][] = [
    [
      'weather (MET Norway)',
      [{ name: 'MET Norway', title: 'Weather forecast', url: MET_SOURCE_URL, text: 'x' }],
    ],
    ['Wikipedia lookup', parseWikipediaPages(wiki as never, 10)],
    ['Wikipedia lookup (no full address given)', parseWikipediaPages(wikiNoUrl(), 10)],
    ['Wikipedia best page', [parseWikipedia(wiki as never)].filter((x): x is WebSource => !!x)],
    [
      'DuckDuckGo abstract',
      [parseDuckDuckGo(ddgAbstract as never)].filter((x): x is WebSource => !!x),
    ],
    ['DuckDuckGo instant answer', [parseDuckDuckGo({ Answer: '4', Heading: 'sum' })!]],
    ['DuckDuckGo with no address', [parseDuckDuckGo({ AbstractText: 'x', Heading: 'h' })!]],
    ['SearXNG', parseSearx(searx as never, 10)],
    ['GDELT news', parseGdelt(gdelt as never)],
    ['Wikipedia current events', parseCurrentEvents(wikiCurrent as never, [], 50)],
    [
      'news feeds',
      feedSources(
        parseFeed(fixture('feed-rss.xml'), 'https://news.example.org/feed.xml').concat(
          parseFeed(fixture('feed-atom.xml'), 'https://atom.example.org/feed'),
        ),
        [],
        50,
      ),
    ],
    [
      'research search',
      parseWikipediaSearch(
        { query: { search: [{ title: 'Cat food', snippet: 'about <b>cats</b>' }] } },
        'en',
      ),
    ],
  ];
  const all = [...produced, ['news, interleaved', [interleave(produced.map(([, l]) => l))][0]]] as [
    string,
    WebSource[],
  ][];

  it.each(all)('%s', (_name, sources) => {
    for (const s of sources)
      if (s.url) expect([s.url, humanSourceUrl(s.url)]).toEqual([s.url, s.url]);
  });
  it('the fixtures gave sources at all', () => {
    for (const [name, list] of produced.slice(1))
      expect([name, list.length > 0]).toEqual([name, true]);
  });

  it('no source is built from a service address anywhere in the app', () => {
    // Every literal web address given as a source's url (not a model download) is a page.
    const bad: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(e.name) && !/models\.ts$/.test(e.name)) {
          const text = fs.readFileSync(p, 'utf8');
          for (const m of text.matchAll(/\burl: ['"`](https?:\/\/[^'"`$]+)['"`]/g))
            if (!humanSourceUrl(m[1])) bad.push(`${p}: ${m[1]}`);
          for (const m of text.matchAll(/\b[A-Z_]*SOURCE_URL = ['"`](https?:\/\/[^'"`$]+)['"`]/g))
            if (!humanSourceUrl(m[1])) bad.push(`${p}: ${m[1]}`);
        }
      }
    };
    walk(`${__dirname}/../src`);
    expect(bad).toEqual([]);
  });
  it('the weather answer cites the page, not the service host', () => {
    expect(humanSourceUrl(MET_SOURCE_URL)).toBe(MET_SOURCE_URL);
    expect(new URL(MET_SOURCE_URL).hostname).not.toMatch(/^api\./);
    const loc = fs.readFileSync(`${__dirname}/../src/engine/location.ts`, 'utf8');
    expect(loc).toContain('url: MET_SOURCE_URL');
  });
});

function wikiNoUrl() {
  return {
    query: { pages: [{ index: 1, title: 'Cat food', extract: 'Food for cats. More text here.' }] },
  };
}
