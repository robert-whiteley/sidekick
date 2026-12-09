import {
  assemble,
  moreFacts,
  checkClaims,
  claimsOf,
  gapPrompt,
  KNOWLEDGE_CUTOFF,
  KNOWLEDGE_LABEL,
  MOBILE_PROFILE,
  normDate,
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
    expect(planPrompt('a request', now).length).toBeLessThan(900);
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
    expect(profileFor(true)).toBe(WIFI_PROFILE);
    expect(profileFor(false)).toBe(MOBILE_PROFILE);
    expect(WIFI_PROFILE.ms).toBeLessThanOrEqual(300_000);
    expect(MOBILE_PROFILE.bytes).toBeLessThan(WIFI_PROFILE.bytes);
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

  test('mobile data: smaller bounds and a data stop', async () => {
    let bytes = 0;
    const d = deps({
      wifi: async () => false,
      bytes: () => bytes,
      read: jest.fn(async (s: WebSource) => {
        bytes += 1_200_000;
        return `The Sihwa plant in South Korea opened in 2011 and produces 254 MW of electricity. ${s.url}`;
      }),
    });
    const r = await deepResearch('tidal power', {}, d);
    expect(r.mobile).toBe(true);
    expect(r.stopped).toBe('data');
    expect(r.text).toContain('data limit');
    expect(r.rounds).toBeLessThanOrEqual(MOBILE_PROFILE.rounds);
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
    expect(r.text).toMatch(/couldn't find anything/);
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
