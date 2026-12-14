/**
 * The packs added after Wikipedia and the dictionary: Wikivoyage, Wikipedia in the app's other
 * languages (Japanese is indexed by character) and the per-country places packs. The build
 * scripts run for real on small made-up inputs; the app side (query, ranking, reply, the list of
 * packs and what each shows) is the pure code the phone runs.
 */
import { THIRD_PARTY_NOTICES_MD } from '@/content/legal';
import {
  articleSource,
  attribution,
  DEFAULT_VOYAGE_BASE,
  ftsQuery,
  isLookupPack,
  KNOWLEDGE_PACKS,
  packById,
  rankAcross,
  rareTerms,
  sizeNote,
} from '@/engine/knowledge-packs-logic';
import {
  placeLine,
  placesReply,
  RADII_M,
  rankPlaces,
  searchBox,
  type PlaceRow,
} from '@/engine/places-logic';

declare const __dirname: string;
const { execFileSync } = jest.requireActual<{
  execFileSync: (cmd: string, args: string[], o?: object) => string;
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

type Db = {
  prepare: (sql: string) => { all: (...a: unknown[]) => Record<string, string | number>[] };
};
const py = (args: string[]) =>
  execFileSync('python3', args, { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }) as string;
const script = (n: string) => `${__dirname}/../scripts/${n}`;
const open = (p: string): Db => {
  const { DatabaseSync } = jest.requireActual<{ DatabaseSync: new (p: string) => Db }>(
    'node:sqlite',
  );
  return new DatabaseSync(p);
};
const dir = fs.mkdtempSync(`${os.tmpdir()}/more-packs-`);

describe('the list of packs', () => {
  it('has unique ids, and every pack is a pinned release file of this repository', () => {
    const ids = KNOWLEDGE_PACKS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of KNOWLEDGE_PACKS) {
      expect(p.file.url).toMatch(
        /^https:\/\/github\.com\/robert-whiteley\/sidekick\/releases\/download\/packs-[\w.-]+\/[\w.-]+\.tar\.bz2$/,
      );
      expect(p.file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(p.file.bytes).toBeGreaterThan(1e6);
      expect(p.installedBytes).toBeGreaterThan(p.file.bytes);
      expect(p.file.unpackedCheck).toBe(p.db);
      expect(p.licenceUrl).toMatch(/^https:\/\//);
      expect(sizeNote(p)).toMatch(/to download.*on the phone.*Optional/);
      expect(attribution(p)).toContain(p.licence);
    }
  });
  it('has the English Wikipedia, the travel guides and the dictionary', () => {
    for (const id of ['wikipedia', 'wikivoyage', 'dictionary']) expect(packById(id)).toBeDefined();
  });
  it('shows places under their own heading and keeps them out of the web lookup', () => {
    for (const p of KNOWLEDGE_PACKS) {
      expect(p.group).toBe(
        p.kind === 'places' ? 'places' : p.id.startsWith('wikipedia-') ? 'languages' : 'reference',
      );
      expect(isLookupPack(p)).toBe(p.kind !== 'places');
    }
  });
  it('names Overture and the licence for places, and Wikivoyage for the guides', () => {
    const places = KNOWLEDGE_PACKS.find((p) => p.kind === 'places');
    if (places) {
      expect(attribution(places)).toMatch(/Overture Maps Foundation.*CDLA-Permissive-2\.0/);
      expect(attribution(places)).toMatch(/no opening hours/);
    }
    const voyage = packById('wikivoyage')!;
    expect(attribution(voyage)).toMatch(/Wikivoyage.*contributors.*CC BY-SA 4\.0/);
    expect(
      articleSource(voyage, DEFAULT_VOYAGE_BASE, {
        title: 'Paris/Le Marais',
        text: 'A district.',
        views: 1,
        rank: -1,
      }).url,
    ).toBe('https://en.wikivoyage.org/wiki/Paris/Le_Marais');
  });
});

describe('terms found in most pages', () => {
  it('are left out by counting in the pack, never by a list of words', () => {
    const terms = ['"things"', '"to"', '"see"', '"in"', '"lisbon"'];
    expect(rareTerms(terms, [900, 29000, 6000, 31000, 40], 32000)).toEqual([
      '"things"',
      '"see"',
      '"lisbon"',
    ]);
  });
  it('keeps everything when every term is common, or there is one term', () => {
    expect(rareTerms(['"in"', '"to"'], [31000, 30000], 32000)).toEqual(['"in"', '"to"']);
    expect(rareTerms(['"in"'], [31000], 32000)).toEqual(['"in"']);
    expect(rareTerms(['"a"', '"b"'], [1, 2], 0)).toEqual(['"a"', '"b"']);
  });
});

describe('the legal screen', () => {
  it('names every source of the packs with its licence', () => {
    const t = THIRD_PARTY_NOTICES_MD;
    expect(t).toMatch(/Wikivoyage[^|]*\|[^|]*CC BY-SA 4\.0/);
    expect(t).toMatch(/other languages[^|]*\|[^|]*CC BY-SA 4\.0/);
    expect(t).toMatch(/Overture Maps[^|]*\|[^|]*CDLA-Permissive-2\.0/);
    for (const name of ['Meta', 'Microsoft', 'Foursquare']) expect(t).toContain(name);
  });
});

describe('searching a Japanese pack', () => {
  it('searches a run of characters as a phrase, a long run by pairs, other words as they are', () => {
    expect(ftsQuery('東京', true)).toBe('"東 京"');
    expect(ftsQuery('東京 人口', true)).toBe('"東 京" OR "人 口"');
    expect(ftsQuery('日本語の勉強', true)).toBe(
      '"日 本" OR "本 語" OR "語 の" OR "の 勉" OR "勉 強"',
    );
    expect(ftsQuery('Tokyo 東京', true)).toBe('"tokyo" OR "東 京"');
    expect(ftsQuery('東京')).toBe('"東京"');
  });
  it('is built by the script with every character as a word, and found by that query', () => {
    fs.writeFileSync(
      `${dir}/ja.jsonl`,
      [
        {
          title: '東京都',
          text: '東京都は、日本の首都であり、関東地方に位置する都道府県である。人口は約1400万人で、日本で最も多い。多くの企業や大学があり、政治と経済と文化の中心として知られている。',
        },
        {
          title: '京都市',
          text: '京都市は、日本の京都府の府庁所在地で、古い寺や神社が多い都市である。観光客が世界中から訪れる。町には古い建物が多く残り、春と秋には特に多くの人でにぎわうことで有名である。',
        },
      ]
        .map((r) => JSON.stringify(r))
        .join('\n'),
    );
    fs.writeFileSync(`${dir}/ja.tsv`, '東京都\t900\n京都市\t800\n');
    const out = `${dir}/ja.sqlite`;
    py([
      script('build-wikipedia-pack.py'),
      `${dir}/ja.jsonl`,
      out,
      '--views',
      `${dir}/ja.tsv`,
      '--lang',
      'ja',
      '--cjk',
    ]);
    const db = open(out);
    const find = (q: string) =>
      db
        .prepare(
          'SELECT a.title FROM find JOIN article a ON a.id = find.rowid WHERE find MATCH ? ORDER BY bm25(find, 10, 1)',
        )
        .all(q)
        .map((r) => r.title);
    // Characters in order: 東京 is not in 京都市; 京都 is inside 東京都 too, but the title wins.
    expect(find(ftsQuery('東京', true)!)).toEqual(['東京都']);
    expect(find(ftsQuery('京都', true)![0] ? ftsQuery('京都', true)! : '')[0]).toBe('京都市');
    expect(find(ftsQuery('首都 人口', true)!)).toEqual(['東京都']);
    // The stored text is as written, not spaced.
    expect(db.prepare("SELECT text FROM article WHERE title = '東京都'").all()[0].text).toMatch(
      /^東京都は、日本の首都/,
    );
    const about = Object.fromEntries(
      db
        .prepare('SELECT key, value FROM about')
        .all()
        .map((r) => [r.key, r.value]),
    );
    expect(about.cjk).toBe('1');
    expect(about.base_url).toBe('https://ja.wikipedia.org/wiki/');
  });
  it('leaves an English or German pack as it was: stemmed English, plain other languages', () => {
    fs.writeFileSync(
      `${dir}/de.jsonl`,
      JSON.stringify({
        title: 'Berlin',
        text: 'Berlin ist die Hauptstadt und ein Land der Bundesrepublik Deutschland, mit mehr als drei Millionen Einwohnern.',
      }),
    );
    fs.writeFileSync(`${dir}/de.tsv`, 'Berlin\t500\n');
    const out = `${dir}/de.sqlite`;
    py([
      script('build-wikipedia-pack.py'),
      `${dir}/de.jsonl`,
      out,
      '--views',
      `${dir}/de.tsv`,
      '--lang',
      'de',
    ]);
    const db = open(out);
    expect(
      db.prepare("SELECT sql FROM sqlite_master WHERE name = 'find'").all()[0].sql,
    ).not.toMatch(/porter/);
    expect(db.prepare("SELECT rowid FROM find WHERE find MATCH 'hauptstadt'").all()).toHaveLength(
      1,
    );
    expect(db.prepare("SELECT value FROM about WHERE key = 'cjk'").all()[0].value).toBe('0');
  });
});

describe('the Wikivoyage pack', () => {
  const page = (title: string, text: string, ns = 0) =>
    `<page><title>${title}</title><ns>${ns}</ns><revision><text>${text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')}</text></revision></page>`;
  const paris =
    "{{pagebanner|Paris Banner.jpg}}\n'''Paris''' is the [[France|capital]] of [[France]], on the Seine, a city of art and food.<ref>x</ref>\n" +
    '[[File:Eiffel.jpg|thumb|The [[Eiffel Tower]]]]\n== Understand ==\nParis is old and large and famous for many things in the world of travel.\n' +
    '=== History ===\nFounded long ago by a tribe.\n== See ==\n' +
    "* {{see | name=Louvre | url=http://louvre.example | address=Rue de Rivoli | lat=48.86 | long=2.33 | phone=+33 1 40 20 50 50 | hours=Wed-Mon 9:00-18:00 | price=€17\n| content=The [[museum]] with the ''Mona Lisa''. }}\n" +
    '== Eat ==\n* {{eat | name=Chez Paul | address=1 Rue Y | content=Classic bistro.}}\n== Sleep ==\n* {{sleep | name=Hotel Z | price=€90 | content=Clean and central.}}\n' +
    '[[Category:Paris]]\n[[de:Paris]]\n' +
    'x'.repeat(0);
  const xml = `<mediawiki>${[
    page('Paris', paris),
    page('Main Page', paris),
    page('Tiny', 'Just a few words.'),
    page('Old name', '#REDIRECT [[Paris]]'),
    page('Talk:Paris', paris, 1),
    page('Paris (disambiguation)', `{{disambig}}\n${paris}`),
  ].join('')}</mediawiki>`;
  fs.writeFileSync(`${dir}/voyage.xml`, xml);
  const out = `${dir}/voyage.sqlite`;
  py([script('build-wikivoyage-pack.py'), `${dir}/voyage.xml`, out, '20261201']);
  const db = open(out);

  it('keeps guides of the main namespace that say something, not redirects or stubs', () => {
    expect(
      db
        .prepare('SELECT title FROM article')
        .all()
        .map((r) => r.title),
    ).toEqual(['Paris']);
  });
  it('turns listings into one line each, in a traveller’s order, without markup', () => {
    const text = String(db.prepare('SELECT text FROM article').all()[0].text);
    expect(text).toMatch(/^Paris is the capital of France, on the Seine/);
    expect(text.indexOf('Understand')).toBeLessThan(text.indexOf('\nSee'));
    expect(text.indexOf('\nSee')).toBeLessThan(text.indexOf('\nEat'));
    expect(text.indexOf('\nEat')).toBeLessThan(text.indexOf('\nSleep'));
    expect(text).toContain(
      '- Louvre (Rue de Rivoli; +33 1 40 20 50 50; open Wed-Mon 9:00-18:00; €17): The museum with the Mona Lisa.',
    );
    expect(text).toContain('- Chez Paul (1 Rue Y): Classic bistro.');
    expect(text).not.toMatch(/\[\[|\]\]|\{\{|\}\}|<ref|Category|File:|thumb/);
  });
  it('finds a guide by its words and carries source, licence and base address', () => {
    expect(
      db
        .prepare(
          "SELECT a.title FROM find JOIN article a ON a.id = find.rowid WHERE find MATCH 'bistro OR louvre'",
        )
        .all()
        .map((r) => r.title),
    ).toEqual(['Paris']);
    const about = Object.fromEntries(
      db
        .prepare('SELECT key, value FROM about')
        .all()
        .map((r) => [r.key, r.value]),
    );
    expect(about.licence).toMatch(/CC BY-SA 4\.0/);
    expect(about.source).toMatch(/en\.wikivoyage\.org/);
    expect(about.base_url).toBe('https://en.wikivoyage.org/wiki/');
    expect(about.snapshot).toBe('20261201');
  });
  it('cuts a guide at the size limit of the edition', () => {
    const big = `${paris}\n== Do ==\n${Array.from({ length: 80 }, (_, i) => `* {{do | name=Thing ${i} | content=Something to do number ${i} here.}}`).join('\n')}`;
    fs.writeFileSync(`${dir}/big.xml`, `<mediawiki>${page('Big', big)}</mediawiki>`);
    py([
      script('build-wikivoyage-pack.py'),
      `${dir}/big.xml`,
      `${dir}/big.sqlite`,
      '1',
      '--max-chars',
      '1200',
    ]);
    const len = String(
      open(`${dir}/big.sqlite`).prepare('SELECT text FROM article').all()[0].text,
    ).length;
    expect(len).toBeLessThanOrEqual(1210);
    expect(len).toBeGreaterThan(600);
  });
});

describe('the places pack', () => {
  const rec = (name: string, over: Record<string, unknown> = {}) => ({
    names: { primary: name },
    taxonomy: {
      primary: 'coffee_shop',
      hierarchy: ['food_and_drink', 'casual_eatery', 'coffee_shop'],
      alternates: ['cafe'],
    },
    confidence: 0.9,
    addresses: [{ freeform: '1 High St', locality: 'Oxford', country: 'GB' }],
    phones: ['+44 1865 000000'],
    websites: ['https://www.bluebean.example/'],
    bbox: { xmin: -1.2577, ymin: 51.752 },
    sources: [{ license: 'CDLA-Permissive-2.0' }, { license: 'CC0-1.0' }],
    ...over,
  });
  const rows = [
    rec('Blue Bean Cafe'),
    rec('Closed Cafe', { operating_status: 'closed' }),
    rec('Paris Cafe', { addresses: [{ country: 'FR' }], bbox: { xmin: 2.35, ymin: 48.85 } }),
    rec('Low Confidence Cafe', { confidence: 0.2 }),
    rec('Share Alike Cafe', { sources: [{ license: 'ODbL-1.0' }] }),
    rec('Corner Pharmacy', {
      taxonomy: { primary: 'pharmacy', hierarchy: ['health_care', 'pharmacy'] },
      phones: [],
      websites: [],
      bbox: { xmin: -1.26, ymin: 51.753 },
    }),
    rec('Unnamed', { names: { primary: '' } }),
    rec('No Address', { addresses: null, bbox: { xmin: -1.3, ymin: 51.7 } }),
  ];
  fs.writeFileSync(`${dir}/places.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n'));
  const out = `${dir}/places.sqlite`;
  py([
    script('build-places-pack.py'),
    `${dir}/places.jsonl`,
    out,
    '--country',
    'GB',
    '--bbox=-8,49,2,61',
    '--release',
    '2026-11-18.0',
    '--max-other-licence',
    '0.5',
  ]);
  const db = open(out);

  it('keeps open, named, confident places of the country, with a permissive source licence', () => {
    expect(
      db
        .prepare('SELECT name FROM place ORDER BY name')
        .all()
        .map((r) => r.name),
    ).toEqual(['Blue Bean Cafe', 'Corner Pharmacy', 'No Address']);
  });
  it('stores the kind as words, a short address, phone and site, and the position', () => {
    expect(db.prepare("SELECT * FROM place WHERE name = 'Blue Bean Cafe'").all()[0]).toMatchObject({
      kind: 'coffee shop',
      lat: 51.752,
      lon: -1.2577,
      addr: '1 High St, Oxford',
      phone: '+44 1865 000000',
      web: 'bluebean.example',
    });
  });
  it('finds a place by its kind or a parent kind, not only its name', () => {
    const find = (q: string) =>
      db
        .prepare('SELECT p.name FROM find JOIN place p ON p.id = find.rowid WHERE find MATCH ?')
        .all(q)
        .map((r) => r.name);
    expect(find('"cafe"')).toContain('Blue Bean Cafe');
    expect(find('"coffee"')).toEqual(['Blue Bean Cafe', 'No Address']);
    expect(find('"casual"')).toEqual(['Blue Bean Cafe', 'No Address']);
    expect(find('"pharmacy"')).toEqual(['Corner Pharmacy']);
  });
  it('cuts to the size limit keeping everyday categories first, then the most confident', () => {
    fs.writeFileSync(
      `${dir}/cut.jsonl`,
      [
        rec('Law Office', {
          taxonomy: { primary: 'lawyer', hierarchy: ['services_and_business', 'lawyer'] },
          confidence: 0.99,
        }),
        rec('Pharmacy Low', {
          taxonomy: { primary: 'pharmacy', hierarchy: ['health_care', 'pharmacy'] },
          confidence: 0.7,
        }),
        rec('Pharmacy High', {
          taxonomy: { primary: 'pharmacy', hierarchy: ['health_care', 'pharmacy'] },
          confidence: 0.8,
        }),
      ]
        .map((r) => JSON.stringify(r))
        .join('\n'),
    );
    py([
      script('build-places-pack.py'),
      `${dir}/cut.jsonl`,
      `${dir}/cut.sqlite`,
      '--country',
      'GB',
      '--bbox=-8,49,2,61',
      '--max-rows',
      '2',
    ]);
    expect(
      open(`${dir}/cut.sqlite`)
        .prepare('SELECT name FROM place ORDER BY id')
        .all()
        .map((r) => r.name),
    ).toEqual(['Pharmacy High', 'Pharmacy Low']);
  });
  it('says where the data is from, its licence and that it has no hours', () => {
    const about = Object.fromEntries(
      db
        .prepare('SELECT key, value FROM about')
        .all()
        .map((r) => [r.key, r.value]),
    );
    expect(about.licence).toMatch(/CDLA-Permissive-2\.0/);
    expect(about.source).toMatch(/Overture/);
    expect(about.country).toBe('GB');
    expect(about.changes).toMatch(/no hours/);
  });
});

describe('places near the phone', () => {
  const at = { lat: 51.752, lon: -1.2577 };
  const row = (
    name: string,
    dLat: number,
    rank: number,
    over: Partial<PlaceRow> = {},
  ): PlaceRow => ({
    name,
    kind: 'coffee shop',
    lat: at.lat + dLat,
    lon: at.lon,
    addr: '',
    phone: '',
    web: '',
    rank,
    ...over,
  });
  it('searches a box that holds the radius, wider towards the poles', () => {
    const b = searchBox(at, 2000);
    expect(b.maxLat - b.minLat).toBeCloseTo(0.0359, 3);
    expect(b.maxLon - b.minLon).toBeGreaterThan(b.maxLat - b.minLat);
    expect(RADII_M).toEqual([2000, 8000, 30000]);
  });
  it('puts a near place before a far one with the same match, but a much better match wins', () => {
    const ranked = rankPlaces(
      [row('Far', 0.05, -6), row('Near', 0.002, -6), row('Far but exact', 0.05, -14)],
      at,
    );
    expect(ranked.map((p) => p.name)).toEqual(['Far but exact', 'Near', 'Far']);
  });
  it('ranks by the match alone when the position is unknown', () => {
    const ranked = rankPlaces([row('B', 0.1, -5), row('A', 0.2, -7)], null);
    expect(ranked.map((p) => p.name)).toEqual(['A', 'B']);
    expect(ranked[0].meters).toBeNull();
  });
  it('answers with distance and direction, the address and the licence of the data', () => {
    const found = rankPlaces(
      [row('Blue Bean Cafe', 0.003, -7, { addr: '1 High St, Oxford', phone: '+44 1865 000000' })],
      at,
    );
    expect(placeLine(found[0], at)).toBe(
      'Blue Bean Cafe, coffee shop, 330 m north: 1 High St, Oxford; +44 1865 000000',
    );
    const reply = placesReply(found, at)!;
    expect(reply).toMatch(
      /^Closest on this phone \(offline places data, Overture Maps\):\n1\. Blue Bean/,
    );
    expect(reply).toMatch(/Opening hours are not in this data\.$/);
    expect(placesReply([], at)).toBeNull();
    expect(placesReply(rankPlaces([row('X', 0, -1)], null), null)).toMatch(
      /not sorted by distance/,
    );
  });
  it('ranks matches from several packs together', () => {
    const items = [
      { row: { title: 'a', text: '', views: 0, rank: -3 } },
      { row: { title: 'b', text: '', views: 0, rank: -9 } },
      { row: { title: 'c', text: '', views: 0, rank: -5 } },
    ];
    expect(rankAcross(items, 2).map((i) => i.row.title)).toEqual(['b', 'c']);
  });
});
