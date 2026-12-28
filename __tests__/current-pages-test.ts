/**
 * Latest results and recent events (current-logic.ts): a news question's current Wikipedia page
 * (the title made of the search words), the section the question names and the one edited most
 * lately as the page shows them (tables read as rows), the date of what was found, and the web
 * search when nothing is fresh enough. Pages here are made up for the tests.
 */

import {
  askedNames,
  ageDays,
  type CurrentHit,
  CURRENT_CHARS,
  CURRENT_MIN_CHARS,
  currentCandidates,
  currentExcerpt,
  currentRoom,
  currentSearchUrls,
  currentSource,
  editedSections,
  freshnessNote,
  historyUrl,
  htmlBlocks,
  htmlSections,
  openingExcerpt,
  lastYear,
  nameMatch,
  nameWords,
  newestDay,
  parseCurrentSearch,
  parseHistory,
  pageHtmlUrl,
  parseLead,
  parsePageHtml,
  pageMentions,
  pickSections,
  refineSearchUrl,
  sectionExcerpt,
  STALE_DAYS,
  staleNews,
  tableLines,
} from '@/web/current-logic';
import { ANSWER_SOURCE_CHARS, fitSources, type WebSource } from '@/web/lookup-logic';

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

// The words of a search are read by the model before they leave (query-check-test.ts): not here.
jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

const NOW = new Date('2026-12-21T10:00:00Z');

const hit = (title: string, edited?: string, alias?: string, lang = 'en'): CurrentHit => ({
  title,
  lang,
  url: `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
  ...(alias ? { alias } : {}),
  ...(edited ? { edited } : {}),
});

const LEAD =
  'The 2026 Glass Cup was the ninth season of the Glass Cup, a made-up rowing league. ' +
  'Four crews took part.';

/** The table section as the parse API gives it: a template's rows filled in, footnotes and all. */
const TABLE_HTML = [
  '<style data-mw-deduplicate="x">.mw-parser-output .t{color:red}</style>',
  '<table class="wikitable"><tbody>',
  '<tr><th>Pos</th><th>Crew</th><th><abbr title="Points">Pts</abbr></th></tr>',
  '<tr><td>1</td><th scope="row"><span class="flagicon"><img src="x.png"/></span> <a href="/wiki/K">Kestrels</a><sup class="reference"><a href="#n">[1]</a></sup></th><td>31</td></tr>',
  '<tr><td>2</td><th scope="row">Herons</th><td>27&#8205;</td></tr>',
  '<tr><td>3</td><th scope="row">Otters</th><td>20</td></tr>',
  '<tr><td>4</td><th scope="row">Grebes &amp; Co</th><td>9</td></tr>',
  '</tbody></table>',
].join('\n');

const ROUNDS_HTML = [
  '<figure><img src="boat.jpg"/><figcaption>A boat on a lake.</figcaption></figure>',
  '<p>Round seven was held in fog and the Otters won it by a length.</p>',
  '<ul><li>In the last round, the Kestrels beat the Herons by two seconds<br />to take the cup.</li></ul>',
].join('\n');

const h = (level: number, text: string) =>
  `<div class="mw-heading mw-heading${level}"><h${level} id="${text.replace(/<[^>]*>/g, '')}">${text}</h${level}></div>`;

/** The whole page as the parse API gives it. */
const PAGE_HTML = [
  '<div class="mw-content-ltr mw-parser-output" lang="en" dir="ltr">',
  '<p>The <b>2026 Glass Cup</b> was the ninth season of the Glass Cup.</p>',
  h(2, 'Teams'),
  '<p>Four crews took part.</p>',
  h(2, 'Season'),
  h(3, 'Early rounds'),
  '<p>The Herons won the first three rounds.</p>',
  h(3, '<i>Late</i> rounds'),
  ROUNDS_HTML,
  h(2, 'Table'),
  TABLE_HTML,
  h(2, 'References'),
  '<div class="reflist"><ol class="references"><li>A footnote about the Kestrels.</li></ol></div>',
  '</div>',
].join('\n');

const HISTORY = {
  query: {
    pages: [
      {
        title: '2026 Glass Cup',
        extract: LEAD,
        revisions: [
          { timestamp: '2026-12-20T18:00:00Z', comment: '/* Teams */ typo', minor: true },
          { timestamp: '2026-12-19T09:00:00Z', comment: '/* Late rounds */ last round' },
          { timestamp: '2026-12-19T08:00:00Z', comment: '/* References */ a link' },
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

  it('reads the last year a title names, a span by its end', () => {
    expect(lastYear('2026 Glass Cup')).toBe(2026);
    expect(lastYear('2026–27 Glass League')).toBe(2027);
    expect(lastYear('Coupe de verre 2025-2026')).toBe(2026);
    expect(lastYear('Glaspokal 2026/27')).toBe(2027);
    expect(lastYear('Glass Cup')).toBeNull();
    // A month after a year is no span.
    expect(lastYear('2026-12 storm')).toBe(2026);
  });
});

describe('the current page', () => {
  it('compares names by their words: no years, no particles, numbers and accents kept apart', () => {
    expect(nameWords('2026–27 Coupe de Verre 1')).toEqual(['coupe', 'verre', '1']);
    expect(nameWords('Élections de 2026')).toEqual(['elections']);
    expect(nameMatch('2026 Glass Cup', nameWords('who took the glass cup'), ['cup'])).toEqual({
      share: 1,
      found: 2,
      topic: true,
      matched: ['glass', 'cup'],
    });
    // A form of the same word counts ("Japan", "Japanese").
    expect(nameMatch('2026 Glassian election', nameWords('glassia elections')).share).toBe(1);
    expect(nameMatch('2026', ['glass'])).toMatchObject({ share: 0, found: 0, topic: false });
  });

  it('searches the titles of this year and the last, ranked by any of the words', () => {
    const urls = currentSearchUrls('Who took the Glass Cup', 'fr', NOW).map((u) => new URL(u));
    expect(urls.map((u) => u.hostname)).toEqual(['fr.wikipedia.org', 'fr.wikipedia.org']);
    expect(urls.map((u) => u.searchParams.get('srsearch'))).toEqual([
      'intitle:2026 who OR took OR the OR glass OR cup',
      'intitle:2025 who OR took OR the OR glass OR cup',
    ]);
    expect(urls[0].searchParams.get('srprop')).toBe('timestamp|redirecttitle|size');
    // A year the words name is the only one searched.
    expect(
      currentSearchUrls('glass cup 2024 winner', 'en', NOW).map((u) =>
        new URL(u).searchParams.get('srsearch'),
      ),
    ).toEqual(['intitle:2024 glass OR cup OR winner']);
    expect(currentSearchUrls('2026', 'en', NOW)).toEqual([]);
  });

  it('reads the hits: the redirect that matched and the last change', () => {
    expect(
      parseCurrentSearch(
        {
          query: {
            search: [
              { title: 'Glass Cup', redirecttitle: '2026 Glass Cup', timestamp: 't' },
              { title: 'B' },
              {},
            ],
          },
        },
        'de',
      ),
    ).toEqual([
      {
        title: 'Glass Cup',
        lang: 'de',
        url: 'https://de.wikipedia.org/wiki/Glass_Cup',
        alias: '2026 Glass Cup',
        edited: 't',
      },
      { title: 'B', lang: 'de', url: 'https://de.wikipedia.org/wiki/B' },
    ]);
    expect(parseCurrentSearch(null, 'en')).toEqual([]);
  });

  it('takes the title made of the search words, not one that shares a word', () => {
    const hits = [
      hit('2026–27 Kestrels Rowing Club season'),
      hit('2026 Glass Cup qualifying rounds'),
      hit('2026 Women’s Glass Cup'),
      hit('2026 Glass Cup'),
      hit('2026 Paper Cup'),
      hit('Glass Cup'),
    ];
    const got = currentCandidates(hits, 'who leads the glass cup at the moment', NOW);
    // The cup itself. Its qualifying and the women's cup hold a word that few of the titles
    // have and the question does not: another thing. A club's season, a page with no year in
    // its title and one that only shares "cup" with a paper one: never.
    expect(got.map((h) => h.title)).toEqual(['2026 Glass Cup']);
    expect(currentCandidates([hit('2026 Paper Mill fire')], 'glass cup paper', NOW)).toEqual([]);
    // With no least share: all that share a word the question is about, nearest first.
    expect(
      currentCandidates(hits, 'who leads the glass cup at the moment', NOW, [], 0).map(
        (h) => h.title,
      ),
    ).toEqual(['2026 Glass Cup', '2026 Glass Cup qualifying rounds', '2026 Women’s Glass Cup']);
  });

  it('a word most of the titles hold says little, one that few hold says much', () => {
    const seasons = ['Kestrels', 'Herons', 'Otters', 'Grebes', 'Terns'].map((c) =>
      hit(`2026–27 ${c} season`),
    );
    const about = ['Glass League'];
    // "season" is not in the question, but every such page has it: the league's season passes.
    expect(
      currentCandidates(
        [...seasons, hit('2026–27 Glass League season'), hit('2026 Paper League draft')],
        'who is top of the glass league',
        NOW,
        about,
      ).map((h) => h.title),
    ).toEqual(['2026–27 Glass League season']);
    // The same words around another name, as near: the search's own order decides.
    expect(
      currentCandidates(
        [...seasons, hit('2026–27 Glass One League season'), hit('2026 Glass E League season')],
        'who won the glass 1 league',
        NOW,
        about,
      ).map((h) => h.title),
    ).toEqual(['2026–27 Glass One League season', '2026 Glass E League season']);
    expect(
      currentCandidates(
        [...seasons, hit('2026 Glass E League season'), hit('2026–27 Glass One League season')],
        'who won the glass 1 league',
        NOW,
        about,
      )[0].title,
    ).toBe('2026 Glass E League season');
  });

  it('short words count as they are, and a short word may be a name’s initials', () => {
    const w = (q: string) => q.normalize('NFKD').replace(/\p{M}/gu, '').split(' ');
    expect(nameMatch('2026 La Glass', w('la glass table')).share).toBe(1);
    expect(nameMatch('Glass U 2026', w('la glass table')).share).toBe(0.5);
    // Initials are read where the question writes capitals, never from a word like "in".
    const senate = [hit('2026 United Glass Senate elections'), hit('2026 Paper Senate election')];
    const got = currentCandidates(senate, 'how did the UG Senate elections go', NOW);
    expect(got[0]).toMatchObject({ title: '2026 United Glass Senate elections', share: 1 });
    expect(currentCandidates([hit('2026 Indy Nine cup')], 'who is in the cup', NOW)).toEqual([]);
    expect(nameMatch('2026 Glass Finalissima', w('glass final')).share).toBe(0.5);
    expect(nameMatch('Eleição glassiana de 2026', w('eleições glassianas')).share).toBeCloseTo(
      2 / 3,
    );
  });

  it('a title that shares one word must share one the question is about', () => {
    const hits = [hit('2026–27 Kestrels season'), hit('2026–27 Glass season')];
    const q = 'who finished first in the glass 1 season';
    // "season" is in every club's season page; the encyclopedia's own hits are about "glass".
    expect(currentCandidates(hits, q, NOW, ['Glass 2 Cup', 'Glass rowing'])).toMatchObject([
      hits[1],
    ]);
    // With no such hits, only a title that shares two words.
    expect(currentCandidates(hits, q, NOW)).toMatchObject([hits[1]]);
  });

  it('prefers the newer year, and a redirect’s title counts', () => {
    const hits = [
      hit('2025–26 Glass League'),
      hit('2026 Glass League draft'),
      hit('2026–27 Glass League'),
      hit('Glass League One', undefined, '2026 Glass League'),
    ];
    expect(
      currentCandidates(hits, 'glass league table', NOW, ['Glass League']).map((h) => h.title),
    ).toEqual([
      '2026–27 Glass League',
      '2025–26 Glass League',
      'Glass League One',
      '2026 Glass League draft',
    ]);
  });

  it('a page of a few lines (a list of pages of one name) is no candidate', () => {
    const list = { ...hit('2026 Glass Cup'), size: 400 };
    const series = { ...hit('2026 Glass Cup series'), size: 90_000 };
    expect(currentCandidates([list, series], 'latest glass cup result', NOW)).toMatchObject([
      series,
    ]);
  });

  it('a title that ends before last year is not current, unless that year was asked', () => {
    const old = hit('2024 Glass Cup', '2026-12-15T00:00:00Z');
    const last = hit('2025 Glass Cup');
    expect(currentCandidates([old, last], 'glass cup', NOW)).toMatchObject([last]);
    expect(currentCandidates([old], 'glass cup 2024', NOW)).toMatchObject([old]);
  });

  it('asks the page’s own Wikipedia for its edits with its opening, and for the page as shown', () => {
    expect(historyUrl('fr', 'Coupe 2026')).toMatch(/^https:\/\/fr\.wikipedia\.org\/w\/api\.php\?/);
    const hist = new URL(historyUrl('en', 'X')).searchParams;
    expect(hist.get('prop')).toBe('revisions|extracts');
    expect(hist.get('rvprop')).toBe('timestamp|comment|flags');
    expect(hist.get('exintro')).toBe('1');
    const page = new URL(pageHtmlUrl('en', 'X')).searchParams;
    expect([page.get('action'), page.get('prop'), page.get('page')]).toEqual([
      'parse',
      'text',
      'X',
    ]);
    expect(parsePageHtml({ parse: { text: '<p>x</p>' } })).toBe('<p>x</p>');
    expect(parsePageHtml(null)).toBe('');
  });

  it('asks once more for the titles with just the shared words, unless the title is those', () => {
    const [qualifying] = currentCandidates(
      [hit('2026–27 Glass Cup qualifying')],
      'who leads the glass cup',
      NOW,
    );
    const u = new URL(refineSearchUrl(qualifying, 'who leads the glass cup', NOW)!);
    expect(u.searchParams.get('srsearch')).toBe('intitle:2026 intitle:glass intitle:cup');
    const [cup] = currentCandidates([hit('2026 Glass Cup')], 'who leads the glass cup', NOW);
    expect(refineSearchUrl(cup, 'who leads the glass cup', NOW)).toBeNull();
    // A page that ends in last year: this year's page of that name is asked for.
    const next = new Date('2027-03-01T00:00:00Z');
    const [last] = currentCandidates([hit('2026 Glass Cup')], 'who leads the glass cup', next);
    expect(
      new URL(refineSearchUrl(last, 'who leads the glass cup', next)!).searchParams.get('srsearch'),
    ).toBe('intitle:2027 intitle:glass intitle:cup');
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
    expect(parseLead(HISTORY)).toBe(LEAD);
    expect(parseLead(null)).toBe('');
  });

  it('ranks the sections edited lately: most edits first; minor and old edits left out', () => {
    expect(editedSections(parseHistory(HISTORY), NOW)).toEqual([
      { heading: 'Late rounds', at: '2026-12-19T09:00:00Z' },
      { heading: 'References', at: '2026-12-19T08:00:00Z' },
    ]);
  });

  it('cuts the page at its headings: each section with those under it', () => {
    const sections = htmlSections(PAGE_HTML);
    expect(sections.map((x) => `${x.level} ${x.heading}`)).toEqual([
      '2 Teams',
      '2 Season',
      '3 Early rounds',
      '3 Late rounds',
      '2 Table',
      '2 References',
    ]);
    expect(sections[1].html).toContain('The Herons won the first three rounds');
    expect(sections[1].html).toContain('Round seven');
    expect(sections[1].html).not.toContain('Pts');
    expect(sections[3].html).not.toContain('The Herons won the first');
    expect(htmlSections('')).toEqual([]);
  });

  it('picks the section the question names, then those edited lately', () => {
    const sections = htmlSections(PAGE_HTML);
    const edits = parseHistory(HISTORY);
    expect(
      pickSections(sections, edits, 'who leads the table', NOW).map((x) => [x.heading, x.at]),
    ).toEqual([
      ['Table', undefined],
      ['Late rounds', '2026-12-19T09:00:00Z'],
    ]);
    // Nothing named: the two edited most lately.
    expect(pickSections(sections, edits, 'who took it', NOW).map((x) => x.heading)).toEqual([
      'Late rounds',
      'References',
    ]);
    // A section inside one already taken is read with it.
    expect(pickSections(sections, edits, 'the season', NOW).map((x) => x.heading)).toEqual([
      'Season',
      'References',
    ]);
    expect(pickSections(sections, [], 'who took it', NOW)).toEqual([]);
  });

  it('names a section by its whole heading, not by one shared word', () => {
    const sections = htmlSections(
      '<h2>Road to the regatta</h2><p>How they got there.</p>' +
        '<h2>Glass standings</h2><p>Who is where.</p><h2>Regatta</h2><p>The day.</p>',
    );
    const picked = (q: string, title = '') =>
      pickSections(sections, [], q, NOW, title).map((x) => x.heading);
    expect(picked('who won the regatta')).toEqual(['Regatta']);
    // The page's own words name none of its sections, and are no part of a heading's name.
    expect(picked('who won the regatta', '2026 Glass Regatta')).toEqual([]);
    expect(picked('the standings', '2026 Glass Regatta')).toEqual(['Glass standings']);
  });

  it('a page has to mention the names the question writes', () => {
    expect(askedNames('Has the Marrow Quartet played in Lisbon? Yes or no')).toEqual([
      'marrow',
      'quartet',
      'lisbon',
    ]);
    // Nothing capitalised (or a script without capitals): nothing to ask of the page.
    expect(askedNames('who leads the table')).toEqual([]);
    expect(askedNames('誰が首位ですか')).toEqual([]);
    const q = 'Is the Marrow Quartet on the bill in Lisbon?';
    expect(
      pageMentions(q, '2026 in music', '<p>Bands of the year: the <b>Heron Trio</b>.</p>'),
    ).toBe(false);
    expect(
      pageMentions(q, '2026 in music', '<p>The Marrow Quartet toured; Lisbon was first.</p>'),
    ).toBe(true);
    // The title's own names are not asked of the text again.
    expect(pageMentions(q, '2026 Marrow Quartet tour of Lisbon', '<p>Dates.</p>')).toBe(true);
    expect(pageMentions('who leads the table', '2026 Glass Cup', '')).toBe(true);
  });
});

describe('a section as the page shows it', () => {
  it('reads paragraphs, list items and headings; pictures, styles and footnotes left out', () => {
    expect(htmlBlocks(`${h(3, 'By day')}${ROUNDS_HTML}`)).toEqual([
      { kind: 'head', text: 'By day' },
      { kind: 'text', text: 'Round seven was held in fog and the Otters won it by a length.' },
      {
        kind: 'text',
        text: 'In the last round, the Kestrels beat the Herons by two seconds to take the cup.',
      },
    ]);
  });

  it('reads a table as rows of cells, entities and joiners resolved', () => {
    const blocks = htmlBlocks(TABLE_HTML);
    expect(blocks.map((b) => b.kind)).toEqual(['table']);
    const table = blocks[0] as Extract<(typeof blocks)[number], { kind: 'table' }>;
    expect(table.rows[0]).toEqual({ cells: ['Pos', 'Crew', 'Pts'], head: true });
    expect(table.rows[1]).toEqual({ cells: ['1', 'Kestrels', '31'], head: false });
    expect(table.rows[2].cells).toEqual(['2', 'Herons', '27']);
    expect(table.rows[4].cells).toEqual(['4', 'Grebes & Co', '9']);
  });

  it('a table inside a table is read on its own', () => {
    const blocks = htmlBlocks(
      '<table><tr><td><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table></td></tr></table>',
    );
    expect(blocks).toEqual([
      {
        kind: 'table',
        rows: [
          { cells: ['A', 'B'], head: true },
          { cells: ['1', '2'], head: false },
        ],
      },
    ]);
  });

  it('quotes a long table by its first and last full rows', () => {
    const rows = [
      { cells: ['Round', 'Venue', 'Winner'], head: true },
      ...[1, 2, 3, 4, 5, 6, 7].map((n) => ({
        cells: [String(n), `Lake ${n}`, n < 6 ? `Crew ${n}` : ''],
        head: false,
      })),
    ];
    const t = tableLines(rows, 2, 1);
    expect(t.header?.cells).toEqual(['Round', 'Venue', 'Winner']);
    // Rounds 6 and 7 are yet to be rowed: the last full row is round 5.
    expect(t.lines).toEqual([
      '1 · Lake 1 · Crew 1',
      '2 · Lake 2 · Crew 2',
      '…',
      '5 · Lake 5 · Crew 5',
    ]);
    // A short table is kept whole, its short rows too (a match's result under its scores).
    expect(
      tableLines(
        [
          { cells: ['Herons 4:10', 'v', 'Kestrels 4:08'], head: false },
          { cells: ['Kestrels won by two seconds'], head: false },
        ],
        3,
        2,
      ).lines,
    ).toEqual(['Herons 4:10 · v · Kestrels 4:08', 'Kestrels won by two seconds']);
  });

  it('fits a section into its room: fewer rows a table first, then each table’s leader', () => {
    const table = (name: string, crews: string[]): ReturnType<typeof htmlBlocks>[number] => ({
      kind: 'table',
      rows: [
        { cells: [name, 'Won', 'Lost'], head: true },
        ...crews.map((c, i) => ({ cells: [c, String(9 - i), String(i)], head: false })),
      ],
    });
    const blocks = [
      table('North', ['Kestrels', 'Herons', 'Otters', 'Grebes', 'Swans', 'Coots']),
      table('South', ['Terns', 'Gulls', 'Skuas', 'Auks', 'Rails', 'Loons']),
    ];
    expect(sectionExcerpt(blocks, [], 1000).split('\n')).toEqual([
      'North · Won · Lost',
      'Kestrels · 9 · 0',
      'Herons · 8 · 1',
      'Otters · 7 · 2',
      '…',
      'Swans · 5 · 4',
      'Coots · 4 · 5',
      // The same columns under another name: the name alone.
      'South:',
      'Terns · 9 · 0',
      'Gulls · 8 · 1',
      'Skuas · 7 · 2',
      '…',
      'Rails · 5 · 4',
      'Loons · 4 · 5',
    ]);
    // Each table's leader first; with room left, more rows of the first table.
    expect(sectionExcerpt(blocks, [], 90).split('\n')).toEqual([
      'North · Won · Lost',
      'Kestrels · 9 · 0',
      'Herons · 8 · 1',
      '…',
      'Coots · 4 · 5',
      'South:',
      'Terns · 9 · 0',
    ]);
    expect(sectionExcerpt(blocks, [], 80).split('\n')).toEqual([
      'North · Won · Lost',
      'Kestrels · 9 · 0',
      'South:',
      'Terns · 9 · 0',
    ]);
    expect(sectionExcerpt(blocks, [], 60)).toBe('');
  });

  it('of a long account keeps the newest lines and the one the question names', () => {
    const blocks = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
      kind: 'text' as const,
      text:
        n === 2
          ? 'Round 2: the Grebes capsized at the start and the race was rowed again later.'
          : `Round ${n}: a made-up report of the day’s rowing on lake number ${n}, in sun.`,
    }));
    const got = sectionExcerpt(blocks, ['grebes', 'capsized'], 260).split('\n');
    expect(got[0]).toMatch(/^Round 2: the Grebes capsized/);
    expect(got[got.length - 1]).toMatch(/^Round 8/);
    expect(got).toHaveLength(3);
  });
});

describe('what the current page says now', () => {
  const parts = [
    { heading: 'Table', html: TABLE_HTML, level: 2 },
    { heading: 'Late rounds', html: ROUNDS_HTML, at: '2026-12-19T09:00:00Z', level: 3 },
  ];

  it('the opening, then the sections under their headings, dated by the newest edit quoted', () => {
    const ex = currentExcerpt(LEAD, parts, parseHistory(HISTORY), 'who leads the table')!;
    expect(ex.at).toBe('2026-12-19T09:00:00Z');
    expect(ex.text.split('\n')).toEqual([
      'The 2026 Glass Cup was the ninth season of the Glass Cup, a made-up rowing league. Four crews took part.',
      '## Table',
      'Pos · Crew · Pts',
      '1 · Kestrels · 31',
      '2 · Herons · 27',
      '3 · Otters · 20',
      '4 · Grebes & Co · 9',
      '## Late rounds',
      'Round seven was held in fog and the Otters won it by a length.',
      'In the last round, the Kestrels beat the Herons by two seconds to take the cup.',
    ]);
    const src = currentSource(hit('2026 Glass Cup', '2026-12-20T09:00:00Z'), ex);
    expect(src).toMatchObject({
      name: 'Wikipedia',
      title: '2026 Glass Cup',
      date: '2026-12-19',
      licence: 'CC BY-SA 4.0',
      record: true,
      current: true,
    });
  });

  it('keeps within its room: the first section before the second', () => {
    const ex = currentExcerpt(LEAD, parts, [], 'who leads the table', 240)!;
    expect(ex.text.length).toBeLessThanOrEqual(240);
    expect(ex.text).toContain('1 · Kestrels · 31');
    expect(ex.text).not.toContain('## Late rounds');
  });

  it('with no section to quote: the opening, dated by the page’s last edit', () => {
    const ex = currentExcerpt(LEAD, [], [{ at: '2026-12-17T08:00:00Z', minor: false }], 'cup')!;
    expect(ex.text).toBe(LEAD);
    expect(ex.at).toBe('2026-12-17T08:00:00Z');
    expect(currentExcerpt('', [], [], 'cup')).toBeNull();
    // A section that could not be read says nothing.
    expect(currentExcerpt(LEAD, [{ heading: 'Table', html: '' }], [], 'cup')!.text).toBe(LEAD);
  });

  it('leaves the headlines their room', () => {
    expect(currentRoom(0)).toBe(CURRENT_CHARS);
    expect(currentRoom(900)).toBe(700);
    expect(currentRoom(1500)).toBe(CURRENT_MIN_CHARS);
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
  it('tells the answer to give the date beside a current page, and that old news may be out of date', () => {
    expect(freshnessNote([dated()], NOW)).toBe('');
    // Fresh headlines alone: the prompt is as it was.
    expect(freshnessNote([dated('2026-12-20')], NOW)).toBe('');
    const fresh = freshnessNote([{ ...dated('2026-12-20'), current: true }, dated()], NOW);
    expect(fresh).toContain('that is not a no');
    expect(freshnessNote([dated('2026-12-01')], NOW)).not.toContain('that is not a no');
    expect(fresh).toContain('give the date of the source');
    expect(fresh).not.toContain('out of date');
    expect(freshnessNote([dated('2026-12-01')], NOW)).toContain(`2026-12-01, ${20} days ago`);
    expect(20).toBeGreaterThan(STALE_DAYS);
  });
});

describe('the opening’s share of the excerpt', () => {
  const lead = [
    'The 2026 Glass Cup final was the last race of the 2026 Glass Cup.',
    'It was rowed on the long lake in front of four thousand people.',
    'The Kestrels won it by a length, their third cup in a row.',
  ].join('\n');
  const prize = { heading: 'Prize money', html: '<p>The purse was raised to nine thousand.</p>' };

  it('with a section that was only edited lately: how the opening ends is quoted too', () => {
    const got = currentExcerpt(lead, [prize], [], 'who won the glass cup final', 400)!.text;
    expect(got).toContain('The Kestrels won it by a length');
    expect(got).toContain('## Prize money');
  });

  it('quotes whole sentences: the first, the best match, then the others from the start', () => {
    const text =
      'The 2026 Glass Cup final was the last race. It was rowed on the long lake in front of four ' +
      'thousand people who had come from far. The candidate of the Lake Party, José Antonio ' +
      'Kestrel, won it by a length.\nA storm delayed the start.';
    const got = openingExcerpt(text, ['won', 'length'], 180);
    // The long middle sentence does not fit; no name is cut in two.
    expect(got).toBe(
      'The 2026 Glass Cup final was the last race. The candidate of the Lake Party, José Antonio ' +
        'Kestrel, won it by a length. A storm delayed the start.',
    );
    expect(openingExcerpt('今年の決勝。カワセミが勝った。', [], 200)).toBe(
      '今年の決勝。 カワセミが勝った。',
    );
    expect(openingExcerpt('', ['won'], 200)).toBe('');
  });

  it('with a section the question names: the opening’s first lines only', () => {
    const got = currentExcerpt(lead, [{ ...prize, named: true }], [], 'the prize money', 400)!.text;
    expect(got).not.toContain('The Kestrels won');
    expect(got).toContain('nine thousand');
  });
});

describe('the current page’s room is its own', () => {
  it('takes none of the other sources’ room', () => {
    const src = (text: string, current?: boolean): WebSource => ({
      name: 'Wikipedia',
      title: 't',
      url: `https://en.wikipedia.org/wiki/${text.length}${current ? 'c' : ''}`,
      text,
      ...(current ? { current: true, record: true } : {}),
    });
    const got = fitSources([
      src('p'.repeat(900), true),
      src('a'.repeat(1000)),
      src('b'.repeat(1000)),
    ]);
    // The ellipsis of a clipped text counts one more.
    expect(got.map((s) => s.text.length)).toEqual([900, 1000, ANSWER_SOURCE_CHARS - 1000 + 1]);
  });
});

describe('a news search reads the current page', () => {
  const getters = (title = '2026 Glass Cup') => {
    const asked: string[] = [];
    return {
      asked,
      text: async () => null,
      json: async (url: string) => {
        asked.push(url);
        if (url.includes('intitle%3A2026+glass'))
          return {
            query: {
              search: [
                { title: '2026–27 Kestrels Rowing Club season', timestamp: '2026-12-20T00:00:00Z' },
                { title, timestamp: '2026-12-19T09:00:00Z' },
              ],
            },
          };
        if (url.includes('list=search'))
          return { query: { search: [{ title: 'Rowing', snippet: 'rowing glass cup boats' }] } };
        if (url.includes('prop=revisions%7Cextracts')) return HISTORY;
        if (url.includes('action=parse')) return { parse: { text: PAGE_HTML } };
        return {};
      },
    };
  };
  const opts = {
    searx: '',
    news: true,
    feeds: [],
    now: NOW,
    question: 'Who leads the Glass Cup table?',
  };

  it('first among the sources, dated and credited, the table read as the page shows it', async () => {
    const g = getters();
    const r = await searchWeb('Glass Cup table leader', opts, g);
    expect(r[0]).toMatchObject({
      name: 'Wikipedia',
      title: '2026 Glass Cup',
      date: '2026-12-19',
      current: true,
    });
    expect(r[0].text).toContain('1 · Kestrels · 31');
    expect(r[0].text).toContain('the Kestrels beat the Herons');
    // Two searches (this year, the last), the edits with the opening, the page as shown.
    const mine = g.asked.filter((u) => /intitle|revisions%7Cextracts|action=parse/.test(u));
    expect(mine).toHaveLength(4);
    // Only the search words and the page's title are sent, never the question.
    expect(mine.join(' ')).not.toContain('leads');
    // With no news found, the encyclopedia's hits still follow it.
    expect(r.map((s) => s.title)).toContain('Rowing');
  });

  it('a page named after a year gone by is no current page, however the question was read', async () => {
    const g = getters();
    g.json = async (url: string) =>
      url.includes('list=search')
        ? { query: { search: [{ title: '2012 Glass Cup', snippet: 'the glass cup of 2012' }] } }
        : url.includes('prop=revisions%7Cextracts')
          ? HISTORY
          : url.includes('action=parse')
            ? { parse: { text: PAGE_HTML } }
            : {};
    const asked = { ...opts, question: 'Who won the 2012 Glass Cup?' };
    const r = await searchWeb('2012 Glass Cup winner', asked, g);
    expect(r.map((s) => s.title)).toEqual(['2012 Glass Cup']);
    expect(r[0].current).toBeUndefined();
  });

  it('a longer title first: asks for the titles with just its shared words and takes that page', async () => {
    const g = getters('2026 Glass Cup qualifying');
    const json = g.json;
    g.json = async (url: string) =>
      url.includes('intitle%3A2026+intitle%3Aglass+intitle%3Acup')
        ? (g.asked.push(url),
          { query: { search: [{ title: '2026 Glass Cup', timestamp: '2026-12-19T09:00:00Z' }] } })
        : json(url);
    const r = await searchWeb('Glass Cup table leader', opts, g);
    expect(r[0]).toMatchObject({ title: '2026 Glass Cup', current: true });
    expect(g.asked.filter((u) => /intitle|revisions%7Cextracts|action=parse/.test(u))).toHaveLength(
      5,
    );
  });

  it('not when no title is made of the search words, nor for a question that is not news', async () => {
    const other = getters('2026 Paper Mill fire');
    const r = await searchWeb('Glass Cup table leader', opts, other);
    expect(other.asked.some((u) => /revisions%7Cextracts|action=parse/.test(u))).toBe(false);
    expect(r.every((s) => !s.current)).toBe(true);
    const facts = getters();
    await searchWeb('Glass Cup table leader', { ...opts, news: false }, facts);
    expect(facts.asked.some((u) => /intitle|revisions%7Cextracts|action=parse/.test(u))).toBe(
      false,
    );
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
    const r = await run([{ ...src('2026-12-19'), record: true, current: true }], prompts);
    expect(r.stale).toBeUndefined();
    expect(prompts[0]).toContain('(2026-12-19)');
    expect(prompts[0]).toContain('give the date of the source');
    // Fresh news with no current page: no line on dates.
    await run([src('2026-12-19')], prompts);
    expect(prompts[1]).not.toContain('give the date of the source');
  });

  it('old: says it may be out of date, and the web search follows', async () => {
    const prompts: string[] = [];
    const r = await run([src('2026-11-02')], prompts);
    expect(r.stale).toBe(true);
    expect(prompts[0]).toContain('may be out of date');
  });

  it('the current page is shown beside three other sources, not in the place of one', async () => {
    const news = [1, 2, 3].map((n): WebSource => ({
      name: 'feed',
      title: `Headline ${n}`,
      url: `https://example.org/${n}`,
      text: `Headline ${n}`,
      date: '2026-12-20',
    }));
    const prompts: string[] = [];
    const r = await run([{ ...src('2026-12-19'), record: true, current: true }, ...news], prompts);
    expect(r.web.map((s) => s.title)).toEqual([
      '2026 Glass Cup',
      'Headline 1',
      'Headline 2',
      'Headline 3',
    ]);
    expect((await run(news, prompts)).web).toHaveLength(3);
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
