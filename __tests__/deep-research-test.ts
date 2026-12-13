import {
  assemble,
  figureNumber,
  itemQueries,
  moreFacts,
  pageRelevance,
  parseShape,
  parseTally,
  rankRows,
  shapeNote,
  shapeStatus,
  tallyPrompt,
  verifyRows,
  OVERVIEW_SHAPE,
  type AnswerShape,
  type Row,
  checkClaims,
  figureNotes,
  hasFigure,
  ownQuery,
  notePassages,
  pageRelevant,
  limitsLine,
  claimsOf,
  gapPrompt,
  KNOWLEDGE_CUTOFF,
  KNOWLEDGE_LABEL,
  normDate,
  candidatesPrompt,
  noFactsText,
  parseEstimates,
  estimateRowsPrompt,
  parseCandidates,
  notePrompt,
  notesBlock,
  NOTES_CHARS,
  parseGaps,
  parseNotes,
  planPrompt,
  profileFor,
  support,
  timeline,
  WIFI_PROFILE,
  type Note,
} from '@/web/deep-research-logic';
import type { WebSource } from '@/web/lookup-logic';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/prompts', () => ({ SYSTEM_PROMPT: 'sys' }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
}));

// eslint-disable-next-line import/first
import { type DeepDeps, deepResearch } from '@/web/deep-research';

const src = (title: string, url: string, text = 'snippet'): WebSource => ({
  name: 'Web',
  title,
  url,
  text,
});

describe('dates', () => {
  test('words and digits to YYYY-MM-DD, YYYY-MM or YYYY', () => {
    expect(normDate('2025-03-14')).toBe('2025-03-14');
    expect(normDate('14 March 2025')).toBe('2025-03-14');
    expect(normDate('March 14th, 2025')).toBe('2025-03-14');
    expect(normDate('Mar 2025')).toBe('2025-03');
    expect(normDate('2024')).toBe('2024');
    expect(normDate('2025-13')).toBeNull();
    expect(normDate('soon')).toBeNull();
  });
});

describe('notes', () => {
  test('lines with a leading date; none, short, long and repeated lines out', () => {
    const n = parseNotes(
      [
        '- March 2025: The ceasefire collapsed after two days of talks in Doha.',
        '- 2025-04-02: Troops entered the northern district, officials said.',
        '- short',
        '- The ceasefire collapsed after two days of talks in Doha.',
        '* No date on this one but it has enough words in it.',
      ].join('\n'),
      3,
    );
    expect(n.map((x) => [x.src, x.date])).toEqual([
      [3, '2025-03'],
      [3, '2025-04-02'],
      [3, undefined],
    ]);
    expect(n[0].text).toBe('The ceasefire collapsed after two days of talks in Doha.');
  });
  test('NONE is no notes', () => {
    expect(parseNotes('NONE', 0)).toEqual([]);
    expect(parseNotes('None. Nothing here.', 0)).toEqual([]);
  });
});

describe('support', () => {
  test('a claim is supported by words and numbers it shares with the page', () => {
    const page = 'The plant at Sihwa Lake produces 254 MW of electricity from the tides.';
    expect(support('The Sihwa plant produces 254 MW', page)).toBeGreaterThan(0.7);
    expect(support('The Rance plant produces 240 MW in France', page)).toBeLessThan(0.5);
  });
});

describe('claims and citations', () => {
  const evidence = [
    'The Sihwa plant in South Korea produces 254 MW and opened in 2011.',
    'Wind turbines at sea are connected by cables to the grid; capacity factors reach 45 percent.',
  ];
  test('bullets and sentences with their citations', () => {
    const c = claimsOf(
      'Tidal power is steady [1]. Offshore wind is bigger [2][1].\n- The Sihwa plant opened in 2011 [1]',
    );
    expect(c.map((x) => x.cites)).toEqual([[1], [2, 1], [1]]);
    expect(c[2].bullet).toBe(true);
  });
  test('an unsupported citation is moved to the page that says it, or the claim is dropped', () => {
    const { kept, dropped } = checkClaims(
      [
        { text: 'The Sihwa plant opened in 2011 [2]', cites: [2], bullet: true },
        { text: 'The Sihwa plant produces 254 MW [1]', cites: [1], bullet: true },
        {
          text: 'The moon is made of rock salt and it was found by Dave [9]',
          cites: [9],
          bullet: true,
        },
        { text: 'Offshore wind capacity factors reach 45 percent', cites: [], bullet: false },
      ],
      evidence,
    );
    expect(kept.map((k) => k.cites)).toEqual([[1], [1], [2]]);
    expect(dropped).toBe(1);
    expect(kept[0].text).not.toMatch(/\[/);
  });
});

describe('timeline', () => {
  const note = (src: number, date: string | undefined, text: string): Note => ({ src, date, text });
  test('oldest first, the same fact from two pages once, the newest kept when over the cap', () => {
    const t = timeline(
      [
        note(1, '2025-04', 'Troops entered the northern district of the capital'),
        note(0, '2024', 'The conflict began after the border incident'),
        note(2, '2025-04', 'Troops entered the northern district of the capital city'),
        note(2, undefined, 'No date here'),
        note(0, '2025-01-10', 'Talks opened in Doha with mediators present'),
      ],
      3,
    );
    expect(t.map((n) => n.date)).toEqual(['2024', '2025-01-10', '2025-04']);
    expect(
      timeline(
        [
          note(0, '2020', 'Rainfall totals broke records across northern valleys'),
          note(0, '2021', 'Parliament passed the harbour funding legislation'),
          note(0, '2022', 'Engineers finished the bridge over the estuary'),
        ],
        2,
      ).map((n) => n.date),
    ).toEqual(['2021', '2022']);
  });
});

describe('more facts', () => {
  test('notes the sections did not say, at most two a page, none twice', () => {
    const notes: Note[] = [
      { src: 0, date: '2025-03', text: 'The ceasefire collapsed after two days of talks in Doha.' },
      { src: 0, text: 'Talks in Doha ended after two days when the ceasefire collapsed.' },
      { src: 0, text: 'Mediators from Qatar and Egypt were present at the ceasefire talks.' },
      { src: 0, text: 'The ceasefire talks resumed in Cairo in the following month.' },
      { src: 1, text: 'Aid convoys reached the northern district for the first time in April.' },
    ];
    const m = moreFacts(
      notes,
      ['Aid convoys reached the northern district for the first time in April'],
      'ceasefire talks',
      6,
    );
    expect(m.filter((n) => n.src === 0).length).toBeLessThanOrEqual(2);
    expect(m.some((n) => n.src === 1)).toBe(false);
    expect(m.length).toBe(2);
  });
});

describe('notes block and report', () => {
  const sources = [
    src('Ceasefire talks', 'https://news.example/a'),
    src('Country profile', 'https://ref.example/b'),
    src('Unused', 'https://x.example/c'),
  ];
  const notes: Note[] = [
    { src: 0, date: '2025-03', text: 'The ceasefire collapsed after two days of talks in Doha.' },
    { src: 1, text: 'The country has 9 million people and a long border to the north.' },
  ];
  test('the block numbers notes by source and stays in its budget', () => {
    const { text, order } = notesBlock(notes, sources, 'conflict ceasefire');
    expect(order).toEqual([0, 1]);
    expect(text).toMatch(/^\[1\] Ceasefire talks/);
    expect(text).toContain('- 2025-03: The ceasefire collapsed');
    const many = Array.from({ length: 60 }, (_, i) => ({
      src: i % 3,
      text: `Fact number ${i} about the conflict ceasefire and talks that went on ${'x'.repeat(100)}`,
    }));
    expect(notesBlock(many, sources, 'conflict').text.length).toBeLessThan(NOTES_CHARS + 600);
  });
  test('assemble numbers sources by first use and lists only those cited', () => {
    const { text, web } = assemble(
      {
        topic: 't',
        overview: [{ text: 'It collapsed.', cites: [2], bullet: false }],
        details: [{ text: 'Doha talks failed', cites: [1, 2], bullet: true }],
        timeline: [],
        more: [],
        sources,
        limits: 'Read 2 pages.',
        now: new Date('2026-12-08T00:00:00Z'),
      },
      true,
    );
    expect(web.map((w) => w.url)).toEqual(['https://ref.example/b', 'https://news.example/a']);
    expect(text).toMatch(/^It collapsed \[1\]\./);
    expect(text).toContain('- Doha talks failed [2][1]');
    expect(text).toContain('[1] Country profile');
    expect(text).toContain('https://news.example/a');
    expect(text).not.toContain('Unused');
  });
});

describe('prompts stay inside the window', () => {
  test('each deep prompt is far under 4,096 tokens', () => {
    const now = new Date('2026-12-08T00:00:00Z');
    const long = 'x'.repeat(NOTES_CHARS);
    // Raised from 900 on 10 Dec 2026: varied queries (metric synonyms, per candidate), when: and site: hints.
    expect(planPrompt('a request', now).length).toBeLessThan(1250);
    expect(
      notePrompt('a request', src('t', 'https://a.example/'), ['p'.repeat(1300)], now).length,
    ).toBeLessThan(2400);
    expect(gapPrompt('a request', [], [], now).length).toBeLessThan(900);
    expect(long.length / 4).toBeLessThan(1300);
  });
  test('gaps: new queries only', () => {
    expect(
      parseGaps(
        '{"queries":["ceasefire talks doha","casualty figures 2026"]}',
        [],
        ['Ceasefire talks Doha'],
      ),
    ).toEqual(['casualty figures 2026']);
    expect(parseGaps('{"queries":[]}', [], [])).toEqual([]);
  });
  test('the profiles', () => {
    // The same on Wi-Fi and mobile data: one profile.
    expect(profileFor()).toBe(WIFI_PROFILE);
    expect(WIFI_PROFILE.ms).toBeLessThanOrEqual(300_000);
  });
  test('the knowledge label names its cutoff', () => {
    expect(KNOWLEDGE_LABEL).toContain(KNOWLEDGE_CUTOFF);
  });
});

describe('deepResearch', () => {
  let t = 0;
  const deps = (over: Partial<DeepDeps> = {}): DeepDeps => ({
    enabled: () => true,
    online: async () => true,
    knownNames: async () => ['Sam'],
    wifi: async () => true,
    bytes: () => 0,
    clock: () => t,
    ask: jest.fn(async (prompt: string) => {
      t += 8_000;
      if (prompt.includes('Plan deep web research'))
        return '{"queries":["tidal power how it works","tidal power UK sites"]}';
      if (prompt.includes('still missing'))
        return t < 60_000 ? '{"queries":["tidal power costs 2026"]}' : '{"queries":[]}';
      if (prompt.startsWith('Today is') && prompt.includes('List up to'))
        return prompt.includes('Sihwa')
          ? '- 2011: The Sihwa plant in South Korea opened and produces 254 MW of electricity.'
          : '- 2024-05: The Severn estuary scheme was proposed again with a cost of 20 billion pounds.';
      if (prompt.includes('3 or 4 sentences'))
        return 'The Sihwa plant in South Korea produces 254 MW of electricity [1]. The UK has a proposed scheme [2]. Invented claim about Mars rovers [7].';
      return '- The Sihwa plant opened in 2011 and produces 254 MW [1]\n- A Severn scheme was proposed at 20 billion pounds [2]\n- Tidal plants were first built in the moon [3]';
    }),
    search: jest.fn(async (q: string) => {
      if (q.includes('costs'))
        return [
          src('Costs of tidal power', 'https://news.example/costs', 'costs of 20 billion pounds'),
        ];
      return q.includes('UK')
        ? [src('Severn', 'https://news.example/uk', 'UK sites')]
        : [src('Sihwa', 'https://en.wikipedia.org/wiki/Tidal_power', 'Tidal power intro')];
    }),
    read: jest.fn(async (s: WebSource) =>
      s.url.includes('wikipedia')
        ? 'The Sihwa plant in South Korea opened in 2011 and produces 254 MW of electricity from tides in the lake.\nTidal power converts the energy of tides into electricity and the plant is the largest.'
        : 'The Severn estuary scheme was proposed again in May 2024 with a cost of 20 billion pounds for tidal power in the UK.',
    ),
    searxUrl: () => '',
    feeds: () => [],
    now: () => new Date('2026-12-08T10:00:00Z'),
    wikiLeft: () => 9,
    wikiWaitMs: () => 0,
    ...over,
  });
  beforeEach(() => {
    t = 0;
  });

  test('plans, searches in rounds, notes each page, writes a report whose citations hold', async () => {
    const d = deps();
    const steps: string[] = [];
    const r = await deepResearch(
      'a detailed look at tidal power',
      { onStep: (l) => steps.push(l) },
      d,
    );
    expect(r.web.map((w) => w.url)).toEqual(
      expect.arrayContaining([
        'https://en.wikipedia.org/wiki/Tidal_power',
        'https://news.example/uk',
      ]),
    );
    expect(r.rounds).toBeGreaterThanOrEqual(2);
    expect(r.queries).toContain('tidal power costs 2026');
    expect(r.text).toMatch(
      /The Sihwa plant in South Korea produces 254 MW of electricity \[\d\]\./,
    );
    // [7] points past the sources and the moon claim no page says: neither is shown.
    expect(r.text).not.toMatch(/Mars|moon|\[7\]/);
    expect(r.dropped).toBeGreaterThanOrEqual(1);
    expect(r.text).toContain('**Key findings**');
    expect(r.text).toContain('**Sources**');
    expect(r.text).not.toContain('https://');
    expect(r.noteText).toContain('https://news.example/uk');
    expect(steps).toEqual(
      expect.arrayContaining([
        'Planning',
        'Search round',
        'Read pages',
        'Taking notes',
        'Writing the report',
      ]),
    );
    // Every [n] in the text is a listed source.
    const nums = [...r.text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]));
    expect(Math.max(...nums)).toBeLessThanOrEqual(r.web.length);
  });

  test("searches and reads go through the deps only, in at most the profile's rounds and pages", async () => {
    const d = deps({
      search: jest.fn(async (q: string) =>
        Array.from({ length: 6 }, (_, i) =>
          src(`${q} ${i}`, `https://s${i}.example/${encodeURIComponent(q)}`, 'tidal power'),
        ),
      ),
      ask: jest.fn(async (prompt: string) => {
        t += 3_000;
        if (prompt.includes('Plan deep'))
          return '{"queries":["tidal one","tidal two","tidal three"]}';
        if (prompt.includes('still missing')) return `{"queries":["tidal more ${t}"]}`;
        if (prompt.includes('List up to'))
          return '- A fact about tidal power that is on the page text.';
        return '';
      }),
      read: jest.fn(
        async () =>
          'A fact about tidal power that is on the page text. More tidal power words go here.',
      ),
    });
    const r = await deepResearch(
      'tidal power',
      { profile: { ...WIFI_PROFILE, rounds: 2, pages: 5, perRound: 3 } },
      d,
    );
    expect(r.rounds).toBeLessThanOrEqual(2);
    expect((d.read as jest.Mock).mock.calls.length).toBeLessThanOrEqual(5);
  });

  test('stops at the time limit and says so, with notes written out as findings', async () => {
    const d = deps({
      ask: jest.fn(async (prompt: string) => {
        t += 40_000;
        if (prompt.includes('Plan deep')) return '{"queries":["tidal power how it works"]}';
        if (prompt.includes('List up to'))
          return '- 2011: The Sihwa plant in South Korea opened and produces 254 MW of electricity.';
        return '';
      }),
    });
    const r = await deepResearch('tidal power', { profile: { ...WIFI_PROFILE, ms: 150_000 } }, d);
    expect(r.stopped).toBe('time');
    expect(r.text).toContain('Stopped at the time limit');
    expect(r.text).toMatch(/Sihwa plant/);
    expect(r.ms).toBeLessThan(250_000);
  });

  test('the data limit stops the reads, the same on any connection', async () => {
    let bytes = 0;
    const d = deps({
      wifi: async () => false,
      bytes: () => bytes,
      read: jest.fn(async (s: WebSource) => {
        bytes += 2_500_000;
        return `The Sihwa plant in South Korea opened in 2011 and produces 254 MW of electricity. ${s.url}`;
      }),
    });
    const r = await deepResearch('tidal power', {}, d);
    expect(r.mobile).toBe(false);
    expect(r.stopped).toBe('data');
    expect(r.text).toContain('data limit');
    expect(r.text).not.toMatch(/mobile data|Wi-Fi/);
    expect(r.text).not.toMatch(/may be wrong or out of date/);
    expect(r.rounds).toBeLessThanOrEqual(WIFI_PROFILE.rounds);
  });

  test('Online off or no internet: nothing is fetched', async () => {
    const off = deps({ enabled: () => false });
    expect((await deepResearch('x', {}, off)).off).toBe(true);
    expect(off.search).not.toHaveBeenCalled();
    const net = deps({ online: async () => false });
    expect((await deepResearch('x', {}, net)).offline).toBe(true);
  });

  test('Stop ends it with no words', async () => {
    let stops = 0;
    const d = deps({
      stops: () => stops,
      ask: jest.fn(async () => {
        stops++;
        return '';
      }),
    });
    const r = await deepResearch('tidal power', {}, d);
    expect(r.stopped).toBe('stopped');
    expect(r.text).toBe('');
  });

  test('nothing found: says so', async () => {
    const d = deps({ search: jest.fn(async () => []) });
    const r = await deepResearch('tidal power', {}, d);
    expect(r.text).toMatch(/I searched Wikipedia, DuckDuckGo and news pages/);
    expect(r.text).toMatch(/Search Google in your browser/);
    expect(r.nothing).toBe(true);
  });
});

describe('deepResearch without a plan', () => {
  test('a plan the model could not write: the early search of the request is read and noted', async () => {
    let t = 0;
    const base: DeepDeps = {
      enabled: () => true,
      online: async () => true,
      knownNames: async () => [],
      wifi: async () => true,
      bytes: () => 0,
      clock: () => t,
      ask: jest.fn(async (prompt: string) => {
        t += 5000;
        if (prompt.includes('List up to'))
          return '- 2011: The Sihwa plant in South Korea opened and produces 254 MW of electricity.';
        return '';
      }),
      search: jest.fn(async () => [src('Sihwa', 'https://news.example/sihwa', 'tidal power')]),
      read: jest.fn(
        async () =>
          'The Sihwa plant in South Korea opened in 2011 and produces 254 MW of electricity from tides.',
      ),
      searxUrl: () => '',
      feeds: () => [],
      now: () => new Date('2026-12-08T10:00:00Z'),
      wikiLeft: () => 9,
      wikiWaitMs: () => 0,
    };
    const r = await deepResearch('tidal power plants', {}, base);
    expect(r.web.length).toBe(1);
    expect(r.text).toMatch(/Sihwa plant/);
  });
});

describe('deepResearch keeps off-topic pages out', () => {
  test('a page that is not about the request gets no note pass and no citation', async () => {
    let t = 0;
    const notePrompts: string[] = [];
    const d: DeepDeps = {
      enabled: () => true,
      online: async () => true,
      knownNames: async () => [],
      wifi: async () => true,
      bytes: () => 0,
      clock: () => t,
      ask: jest.fn(async (prompt: string) => {
        t += 5000;
        if (prompt.includes('Plan deep')) return '{"queries":["sourdough starter feeding"]}';
        if (prompt.includes('List up to')) {
          notePrompts.push(prompt);
          return '- A sourdough starter is fed flour and water every day for a week.';
        }
        return '';
      }),
      search: jest.fn(async () => [
        src('Sourdough starter', 'https://bread.example/starter', 'sourdough starter'),
        src('Christmas carols', 'https://carols.example/list', 'carols'),
      ]),
      read: jest.fn(async (s: WebSource) =>
        s.url.includes('carols')
          ? 'Traditional English Christmas carols include We Wish You a Merry Christmas and The First Noel.'
          : 'A sourdough starter is fed flour and water every day for a week until it doubles after feeding.',
      ),
      searxUrl: () => '',
      feeds: () => [],
      now: () => new Date('2026-12-08T10:00:00Z'),
      wikiLeft: () => 9,
      wikiWaitMs: () => 0,
    };
    const r = await deepResearch('how to start a sourdough starter', {}, d);
    expect(notePrompts.some((p) => p.includes('Christmas carols'))).toBe(false);
    expect(r.web.map((w) => w.title)).toEqual(['Sourdough starter']);
  });
});

describe('the answer shape', () => {
  const xmas: AnswerShape = {
    kind: 'list',
    n: 5,
    subject: 'Christmas markets',
    measure: 'visitors a year',
  };

  test('the plan states it: a ranked list, a comparison, a timeline, a fact', () => {
    expect(planPrompt('x', new Date('2026-12-10T00:00:00Z'))).toMatch(
      /"list".*"compare".*"timeline"/s,
    );
    expect(
      parseShape(
        '{"shape":"list","n":5,"subject":"Christmas markets","measure":"visitors a year","queries":["a","b"]}',
      ),
    ).toEqual(xmas);
    expect(
      parseShape('```json\n{"shape":"compare","n":3,"subject":"cities","measure":"cost"}\n```'),
    ).toEqual({
      kind: 'compare',
      n: 3,
      subject: 'cities',
      measure: 'cost',
    });
    expect(parseShape('{"shape":"timeline","subject":"the Apollo missions"}').kind).toBe(
      'timeline',
    );
    expect(parseShape('{"shape":"fact"}').kind).toBe('fact');
  });

  test('anything unusable is an overview, as before', () => {
    expect(parseShape('{"queries":["a","b"]}')).toEqual(OVERVIEW_SHAPE);
    expect(parseShape('not json')).toEqual(OVERVIEW_SHAPE);
    // An example's subject copied into another request is no shape.
    expect(
      parseShape(
        '{"shape":"list","n":3,"subject":"Christmas markets","measure":"visitors a year"}',
        'Name the three most visited museums in the world',
      ),
    ).toEqual(OVERVIEW_SHAPE);
    expect(
      parseShape(
        '{"shape":"list","n":3,"subject":"museums","measure":"visitors a year"}',
        'Name the three most visited museums in the world',
      ).subject,
    ).toBe('museums');
    expect(parseShape('{"shape":"list","n":1,"subject":"x"}')).toEqual(OVERVIEW_SHAPE);
    expect(parseShape('{"shape":"list","n":5}')).toEqual(OVERVIEW_SHAPE);
    expect(parseShape('{"shape":"poem","n":5,"subject":"x"}')).toEqual(OVERVIEW_SHAPE);
  });

  test('the writer is told what the report must hold', () => {
    expect(shapeNote(xmas)).toMatch(/5 Christmas markets with their visitors a year/);
    expect(shapeNote(OVERVIEW_SHAPE)).toBe('');
    expect(detailsPromptHas(xmas)).toBe(true);
  });

  test('figures are read as numbers', () => {
    expect(figureNumber('2.5 million visitors')).toBe(2_500_000);
    expect(figureNumber('about 3,000,000')).toBe(3_000_000);
    expect(figureNumber('1 500 000 a year')).toBe(1_500_000);
    expect(figureNumber('250k')).toBe(250_000);
    expect(figureNumber('many')).toBeNull();
  });

  const notes: Note[] = [
    { src: 0, text: 'Nuremberg Christmas market draws about 2 million visitors every year.' },
    {
      src: 1,
      text: 'The Strasbourg market receives 2 million visitors a year, in a city of 280,000.',
    },
    { src: 2, text: 'Vienna has many markets; the Rathausplatz one is the most popular.' },
  ];

  test('an item counts only when a note names it and says its figure', () => {
    const tally = parseTally(
      'Nuremberg: 2 million\n- **Strasbourg**: 4 million\nVienna: ?\nBerlin: 1 million\nMORE: Vienna visitors a year | Strasbourg visitors',
      [],
    );
    expect(tally.items.map((i) => i.name)).toEqual(['Nuremberg', 'Strasbourg', 'Vienna', 'Berlin']);
    expect(tally.items[2].value).toBeNull();
    expect(tally.more).toEqual(['Vienna visitors a year', 'Strasbourg visitors']);
    const v = verifyRows(tally.items, notes, true);
    // Strasbourg's 4 million is in no note; Berlin is named in none; Vienna has no figure.
    expect(v.rows.map((r) => [r.name, r.src])).toEqual([['Nuremberg', 0]]);
    expect(v.unfigured).toEqual(['Strasbourg', 'Vienna']);
  });

  test('without a measure a note that names the item is enough', () => {
    const v = verifyRows([{ name: 'Vienna', value: null }], notes, false);
    expect(v.rows).toHaveLength(1);
  });

  test('rows are ranked by figure, at most n', () => {
    const rows: Row[] = [
      { name: 'A', value: '1 million', src: 0, num: 1e6 },
      { name: 'B', value: '3 million', src: 1, num: 3e6 },
      { name: 'C', value: '2 million', src: 2, num: 2e6 },
    ];
    expect(rankRows(rows, 2).map((r) => r.name)).toEqual(['B', 'C']);
    expect(
      rankRows([...rows, { name: 'D', value: 'big', src: 0, num: null }], 0).map((r) => r.name),
    ).toEqual(['A', 'B', 'C', 'D']);
  });

  test('says exactly what is missing: found a figure for 4 of 5', () => {
    const four: Row[] = ['A', 'B', 'C', 'D'].map((name, i) => ({
      name,
      value: `${i + 1} million`,
      src: 0,
      num: (i + 1) * 1e6,
    }));
    const st = shapeStatus(xmas, four, ['E'], notes);
    expect(st.ok).toBe(false);
    expect(st.line).toBe(
      'Asked for 5 Christmas markets with the visitors a year: found 4 of 5. No figure found for E.',
    );
    expect(shapeStatus(xmas, [...four, four[0]], [], notes)).toMatchObject({ ok: true, line: '' });
    expect(shapeStatus(OVERVIEW_SHAPE, [], [], notes).ok).toBe(true);
  });

  test('a timeline wants four dated events', () => {
    const tl: AnswerShape = { kind: 'timeline', n: 0, subject: 'Apollo', measure: '' };
    expect(shapeStatus(tl, [], [], notes).line).toBe(
      'Asked for a timeline: found only 0 dated events.',
    );
    const dated: Note[] = [
      {
        src: 0,
        date: '1968',
        text: 'Apollo 8 carried astronauts around the Moon for the first time.',
      },
      {
        src: 0,
        date: '1969',
        text: 'Armstrong and Aldrin walked on the lunar surface at Tranquility Base.',
      },
      {
        src: 0,
        date: '1970',
        text: 'An oxygen tank exploded on Apollo 13 and the crew came home safely.',
      },
      {
        src: 0,
        date: '1972',
        text: 'Cernan left the last footprints during the final landing mission.',
      },
    ];
    expect(shapeStatus(tl, [], [], dated).ok).toBe(true);
  });

  test('each item without a figure gets a search of its own', () => {
    expect(
      itemQueries(xmas, ['Strasbourg', 'Vienna', 'Berlin'], ['Strasbourg visitors a year']),
    ).toEqual(['Vienna visitors a year', 'Berlin visitors a year']);
  });

  test('the tally prompt names what is asked for and stays small', () => {
    const p = tallyPrompt(
      'the five largest Christmas markets',
      xmas,
      notes,
      new Date('2026-12-10T00:00:00Z'),
    );
    expect(p).toMatch(/It needs 5 Christmas markets, each with its visitors a year/);
    expect(p).toContain('MORE:');
    expect(p.length).toBeLessThan(1800);
  });

  test('a page about one of the things asked for is on topic, whatever else the request says', () => {
    const page = {
      text: 'The Strasbourg Christmas market is held every year and draws visitors.',
      query: 'Strasbourg visitors',
      source: src('Strasbourg Christmas market', 'https://a.example/s'),
    };
    const ask = 'Research the five largest Christmas markets in the world by attendance';
    expect(pageRelevance(page, ask, 'Christmas markets')).toBeGreaterThanOrEqual(0.4);
  });

  test('the report lists the items with a page for each, then says what is missing', () => {
    const base = {
      topic: 'x',
      overview: [],
      details: [],
      timeline: [],
      more: [],
      sources: [src('Nuremberg', 'https://a.example/n'), src('Strasbourg', 'https://b.example/s')],
      limits: 'Limits here.',
      now: new Date('2026-12-10T00:00:00Z'),
    };
    const r = assemble(
      {
        ...base,
        ranked: {
          heading: 'Christmas markets found, with visitors a year (2 of 5)',
          rows: [
            { name: 'Nuremberg', value: '2 million', src: 0, num: 2e6 },
            { name: 'Strasbourg', value: '2 million', src: 1, num: 2e6 },
          ],
        },
      },
      false,
    );
    expect(r.text).toMatch(
      /\*\*Christmas markets found, with visitors a year \(2 of 5\)\*\*\n1\. Nuremberg: 2 million \[1\]\n2\. Strasbourg: 2 million \[2\]/,
    );
    expect(r.web.map((w) => w.url)).toEqual(['https://a.example/n', 'https://b.example/s']);
  });
});

function detailsPromptHas(shape: AnswerShape) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { detailsPrompt, overviewPrompt } = require('@/web/deep-research-logic');
  const d = new Date('2026-12-10T00:00:00Z');
  return (
    detailsPrompt('t', 'b', [], d, shape).includes('asks for 5 Christmas markets') &&
    overviewPrompt('t', 'b', d, shape).includes('asks for 5 Christmas markets')
  );
}

describe('deepResearch for a list: finds every item, from several sites, and says what is missing', () => {
  let t = 0;
  const NOW = new Date('2026-12-10T10:00:00Z');
  const pages: Record<string, { title: string; text: string; note: string }> = {
    'https://en.wikipedia.org/wiki/Nuremberg': {
      title: 'Nuremberg Christmas market',
      text: 'The Nuremberg Christmas market (Christkindlesmarkt) is one of the largest Christmas markets in the world and draws about 2 million visitors every year.',
      note: '- The Nuremberg Christmas market draws about 2 million visitors every year.',
    },
    'https://travel.example/ranking': {
      title: 'Largest Christmas markets by visitors',
      text: 'Christmas markets ranking by visitors a year: the Strasbourg Christmas market receives 2 million visitors a year, while the Cologne Christmas markets receive 4 million visitors a year across the city.',
      note: '- The Strasbourg Christmas market receives 2 million visitors a year.\n- The Cologne Christmas markets receive 4 million visitors a year.',
    },
    'https://news.example/vienna': {
      title: 'Vienna Christmas market visitors',
      text: 'The Vienna Christmas market at the Rathausplatz attracts about 3 million visitors a year, making it among the largest Christmas markets.',
      note: '- The Vienna Christmas market attracts about 3 million visitors a year.',
    },
  };
  const source = (url: string): WebSource => ({
    name: 'Web',
    title: pages[url].title,
    url,
    text: pages[url].text.slice(0, 60),
  });
  const run = async (n: number, extra: Partial<DeepDeps> = {}) => {
    const tallies = [
      'Nuremberg: 2 million\nStrasbourg: 2 million\nCologne: 4 million\nMORE: Vienna Christmas market visitors | Prague visitors a year',
      'Nuremberg: 2 million\nStrasbourg: 2 million\nCologne: 4 million\nVienna: 3 million\nMORE: none',
    ];
    let tallyCall = 0;
    const searches: string[] = [];
    const d: DeepDeps = {
      enabled: () => true,
      online: async () => true,
      knownNames: async () => [],
      wifi: async () => true,
      bytes: () => 0,
      clock: () => t,
      ask: jest.fn(async (prompt: string) => {
        t += 6_000;
        if (prompt.includes('Plan deep web research'))
          return `{"shape":"list","n":${n},"subject":"Christmas markets","measure":"visitors a year","queries":["largest Christmas markets visitors","Christmas market attendance ranking"]}`;
        if (prompt.includes('Name each of the'))
          return tallies[Math.min(tallyCall++, tallies.length - 1)];
        if (prompt.includes('List up to'))
          return Object.values(pages).find((p) => prompt.includes(p.title))?.note ?? 'NONE';
        if (prompt.includes('still missing')) return '{"queries":[]}';
        return '';
      }),
      search: jest.fn(async (q: string) => {
        searches.push(q);
        if (/vienna/i.test(q)) return [source('https://news.example/vienna')];
        return [
          source('https://en.wikipedia.org/wiki/Nuremberg'),
          source('https://travel.example/ranking'),
        ];
      }),
      read: jest.fn(async (s: WebSource) => pages[s.url]?.text ?? ''),
      searxUrl: () => '',
      feeds: () => [],
      now: () => NOW,
      wikiLeft: () => 9,
      wikiWaitMs: () => 0,
      ...extra,
    };
    return {
      r: await deepResearch(
        'Research the five largest Christmas markets in the world by attendance',
        {},
        d,
      ),
      searches,
      d,
    };
  };
  beforeEach(() => {
    t = 0;
  });

  test('a missing item gets another round, and the list has each item with its page', async () => {
    const { r, searches } = await run(4);
    expect(r.rounds).toBeGreaterThanOrEqual(2);
    expect(searches.some((q) => /vienna/i.test(q))).toBe(true);
    expect(r.text).toMatch(/\*\*Top 4 Christmas markets by visitors a year\*\*/);
    // By figure: Cologne 4, Vienna 3, then the two with 2.
    const list = /\*\*Top 4[^\n]*\n((?:\d\. [^\n]+\n?)+)/.exec(r.text)![1].trim().split('\n');
    expect(list[0]).toMatch(/^1\. Cologne: 4 million \[\d\]/);
    expect(list[1]).toMatch(/^2\. Vienna: 3 million/);
    expect(list).toHaveLength(4);
    // More than one site.
    expect(new Set(r.web.map((w) => new URL(w.url).hostname)).size).toBeGreaterThanOrEqual(2);
    expect(r.text).not.toMatch(/Asked for/);
  });

  test('when five are asked for and four are found it says so exactly', async () => {
    const { r } = await run(5);
    expect(r.text).toMatch(
      /Asked for 5 Christmas markets with the visitors a year: found 4 of 5\./,
    );
    expect(r.text).toMatch(/Christmas markets found, with visitors a year \(4 of 5\)/);
  });

  test('a list already complete after one round is not searched again', async () => {
    const { r } = await run(2);
    expect(r.rounds).toBe(1);
    expect(r.text).toMatch(/\*\*Top 2 Christmas markets by visitors a year\*\*/);
  });
});

describe('pages read, no usable fact', () => {
  it('says what was read and what is missing, not that nothing was found', () => {
    const t = noFactsText(
      [
        { title: 'Christmas market', site: 'en.wikipedia.org' },
        { title: 'Christmas', site: 'en.wikipedia.org' },
      ],
      { kind: 'list', n: 5, subject: 'Christmas markets', measure: 'visitors a year' },
      'the five largest Christmas markets',
    );
    expect(t).toMatch(/I read 2 pages from 1 site \(Christmas market; Christmas\)/);
    expect(t).toMatch(/can’t give you the 5 Christmas markets by visitors a year/);
    expect(t).not.toMatch(/couldn't find anything/);
  });
});

describe('candidates when the first pages gave no fact', () => {
  it('asks for names from what the model knows, and reads a plain list of them', () => {
    const shape = {
      kind: 'list',
      n: 5,
      subject: 'Christmas markets',
      measure: 'visitors a year',
    } as const;
    expect(candidatesPrompt('five largest Christmas markets', shape)).toMatch(
      /name 7 well-known Christmas markets/,
    );
    expect(
      parseCandidates(
        '1. Nuremberg Christkindlesmarkt, Strasbourg, Vienna Christkindlmarkt.\nCologne',
      ),
    ).toEqual(['Nuremberg Christkindlesmarkt', 'Strasbourg', 'Vienna Christkindlmarkt', 'Cologne']);
    // A sentence is not a name.
    expect(parseCandidates('I am not sure which of the many markets are the biggest ones')).toEqual(
      [],
    );
  });
});

describe('estimates when the request says to estimate', () => {
  const shape = { kind: 'list', n: 5, subject: 'guitars', measure: 'units sold' } as const;
  it('the plan marks an estimate request; the prompt asks for rounded, labelled figures', () => {
    const planned = parseShape(
      '{"shape":"list","n":5,"subject":"guitars","measure":"units sold","estimate":true,"queries":["a"]}',
      'five best-selling guitars with sales, estimate if not found',
    );
    expect(planned.estimate).toBe(true);
    const plain = parseShape(
      '{"shape":"list","n":5,"subject":"guitars","measure":"units sold","queries":["a"]}',
      'five best-selling guitars',
    );
    expect(plain.estimate).toBeUndefined();
    const prompt = estimateRowsPrompt('five guitars', shape, [
      { name: 'Fender Stratocaster', value: '1 million', src: 0, num: 1e6 },
    ]);
    expect(prompt).toContain('Name 4 more guitars');
    expect(prompt).toContain('Already found: Fender Stratocaster');
  });
  it('reads the estimate lines, drops names already held and lines with no figure', () => {
    const got = parseEstimates(
      '1. Fender Stratocaster: about 1 million - the best-known model\n2. Squier Affinity: about 500,000 - entry level\n3. Gibson: no idea\n4. Yamaha F310: about 300,000',
      ['Fender Stratocaster'],
      3,
    );
    expect(got.map((g) => g.name)).toEqual(['Squier Affinity', 'Yamaha F310']);
  });
  it('the report shows them apart and says so; the failure line says what was tried with a Google link', () => {
    const text = assemble(
      {
        topic: 't',
        overview: [],
        details: [],
        timeline: [],
        more: [],
        sources: [],
        limits: limitsLine({
          pagesRead: 3,
          sites: 2,
          rounds: 2,
          secs: 90,
          dropped: 0,
          stopped: 'done',
          now: new Date('2026-12-13T10:00:00Z'),
          mobile: false,
          shape: 'Asked for 5 guitars with units sold: found 1 of 5.',
          topic: 'best-selling guitars of the last decade',
          queries: ['best selling guitars units sold', 'Stratocaster sales'],
          estimated: 2,
        }),
        estimates: [
          { name: 'Squier Affinity', value: 'about 500,000 - entry level' },
          { name: 'Yamaha F310', value: 'about 300,000' },
        ],
        now: new Date('2026-12-13T10:00:00Z'),
      },
      false,
    ).text;
    expect(text).toContain('**Estimated, not found in any source I read**');
    expect(text).toContain('- Squier Affinity: about 500,000 - entry level');
    expect(text).toContain('2 figures are my own estimates, listed apart.');
    expect(text).toContain(
      'I searched for "best selling guitars units sold", "Stratocaster sales".',
    );
    expect(text).toContain('[Search Google in your browser](https://www.google.com/search?');
    const none = noFactsText([{ title: 'A', site: 'a.org' }], shape, 'guitars', ['q1']);
    expect(none).toContain('I searched for "q1".');
    expect(none).toContain('Search Google in your browser');
  });
});

describe('figures from the page itself', () => {
  const page = [
    'Christmas markets are held in Advent in many towns across Europe and beyond, with stalls, mulled wine and music for visitors of all ages.',
    'The Strasbourg Christkindelsmärik draws about 2 million visitors a year, and Cologne about 4 million.',
    'The weather in December is cold.',
  ].join('\n\n');
  it('finds sentences with a figure beside the measure, as the page wrote them', () => {
    expect(hasFigure('about 2 million visitors a year', 'visitors a year')).toBe(true);
    expect(hasFigure('about 2 million tonnes of trees', 'visitors a year')).toBe(false);
    const n = figureNotes(page, 'visitors a year', 3);
    expect(n).toHaveLength(1);
    expect(n[0]).toEqual({
      src: 3,
      text: 'The Strasbourg Christkindelsmärik draws about 2 million visitors a year, and Cologne about 4 million.',
    });
    expect(figureNotes(page, '', 3)).toEqual([]);
  });
  it('reads the figure passages first for a list', () => {
    const src = { name: 'w', title: 'Markets', url: 'https://a.org/', text: '' };
    const got = notePassages(
      { text: page, query: 'christmas markets', source: src },
      'christmas markets',
      150,
      'visitors a year',
    );
    expect(got[0]).toMatch(/2 million visitors/);
  });
  it('the request’s own words as a search keep its content words, not a cut sentence', () => {
    expect(
      ownQuery('Research the five largest Christmas markets in the world by attendance', []),
    ).toBe('five largest christmas markets world attendance');
  });
  it('a result that lacks the subject’s words is not read', () => {
    const off = {
      name: 'w',
      title: 'Education at a Glance: attendance in the world',
      url: 'https://oecd.org/',
      text: 'school attendance',
    };
    expect(
      pageRelevant(
        off,
        'five largest Christmas markets in the world by attendance',
        'Christmas markets',
      ),
    ).toBe(false);
  });
});
