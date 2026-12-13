/**
 * The offline Wikipedia and dictionary files as scripts/build-wikipedia-pack.py,
 * scripts/wiki-top-views.py and scripts/build-wiktionary-pack.py write them: the ranking by page
 * views, what is kept, the licence inside the file, and Wiktionary's wikitext read to plain text.
 */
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
const py = (args: string[], input?: string, env?: Record<string, string>) =>
  execFileSync('python3', args, {
    encoding: 'utf8',
    input,
    env: env ? { ...process.env, ...env } : process.env,
  }) as string;
const script = (n: string) => `${__dirname}/../scripts/${n}`;
const open = (p: string): Db => {
  const { DatabaseSync } = jest.requireActual<{ DatabaseSync: new (p: string) => Db }>(
    'node:sqlite',
  );
  return new DatabaseSync(p);
};

const para = (name: string, extra = '') =>
  `${name} is a thing that people talk about a lot, and this opening sentence is long enough to keep. ${extra}`;

describe('page views', () => {
  const lines = [
    'en.wikipedia Main_Page 1 desktop 9000 x',
    'en.wikipedia Paris 2 desktop 300 x',
    'en.wikipedia Paris 2 mobile-web 500 x',
    'en.wikipedia Mercury_(planet) 3 desktop 100 x',
    'en.wikipedia Talk:Paris 4 desktop 700 x',
    'fr.wikipedia Paris 5 desktop 5000 x',
    'en.wikipedia Rare 6 desktop 2 x',
  ].join('\n');

  it('adds up the access methods, one project, articles only, most read first', () => {
    const out = py([script('wiki-top-views.py'), 'en.wikipedia', '10'], lines);
    expect(out.trim().split('\n')).toEqual(['Paris\t800', 'Mercury (planet)\t100']);
  });
});

describe('the Wikipedia pack', () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/pack-`);
  const rows = [
    { title: 'Paris', text: para('Paris', 'It is the capital of France.') },
    { title: 'Mercury (planet)', text: para('Mercury', 'It is the smallest planet.') },
    { title: 'Obscure', text: para('Obscure') },
    { title: 'Mercury', text: 'Mercury may refer to:\n\nMercury (planet)\nMercury (element)' },
    { title: 'Stub', text: 'Short.' },
  ];
  fs.writeFileSync(`${dir}/a.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n'));
  fs.writeFileSync(
    `${dir}/top.tsv`,
    'Paris\t800\nMercury (planet)\t100\nMercury\t90\nGone\t80\nStub\t70\n',
  );
  const out = `${dir}/pack.sqlite`;
  py([
    script('build-wikipedia-pack.py'),
    `${dir}/a.jsonl`,
    out,
    '--views',
    `${dir}/top.tsv`,
    '--top',
    '2',
    '--snapshot',
    '20231101',
    '--views-month',
    '2026-11',
  ]);
  const db = open(out);

  it('keeps the most read articles that exist, ordered by views', () => {
    expect(db.prepare('SELECT id, title, views FROM article ORDER BY id').all()).toEqual([
      { id: 1, title: 'Paris', views: 800 },
      { id: 2, title: 'Mercury (planet)', views: 100 },
    ]);
  });

  it('finds an article by its words', () => {
    const hit = db
      .prepare(
        "SELECT a.title FROM find JOIN article a ON a.id = find.rowid WHERE find MATCH 'capital OR france' ORDER BY bm25(find, 10, 1)",
      )
      .all();
    expect(hit.map((r) => r.title)).toEqual(['Paris']);
  });

  it('carries its licence, source and ranking', () => {
    const about = Object.fromEntries(
      db
        .prepare('SELECT key, value FROM about')
        .all()
        .map((r) => [r.key, r.value]),
    );
    expect(about.licence).toMatch(/CC BY-SA 4\.0/);
    expect(about.source).toMatch(/en\.wikipedia\.org/);
    expect(about.ranking).toBe('page views 2026-11');
    expect(about.articles).toBe('2');
    expect(about.base_url).toBe('https://en.wikipedia.org/wiki/');
  });

  it('fills a much-read page the dataset lacks from the live openings (a stand-in file here)', () => {
    fs.writeFileSync(
      `${dir}/live.json`,
      JSON.stringify({ Gone: para('Gone', 'It was added from the live page.') }),
    );
    const filled = `${dir}/filled.sqlite`;
    py(
      [
        script('build-wikipedia-pack.py'),
        `${dir}/a.jsonl`,
        filled,
        '--views',
        `${dir}/top.tsv`,
        '--top',
        '10',
        '--gap-fill',
        '5',
      ],
      undefined,
      { WIKI_EXTRACTS_FILE: `${dir}/live.json` },
    );
    const titles = open(filled).prepare('SELECT title FROM article ORDER BY views DESC').all();
    expect(titles.map((r) => r.title)).toEqual(['Paris', 'Mercury (planet)', 'Gone']);
    const note = open(filled).prepare("SELECT value FROM about WHERE key = 'changes'").all();
    expect(String(note[0].value)).toMatch(/1 openings .* current text/);
  });

  it('without a views file every article is kept (the size measurement)', () => {
    const all = `${dir}/all.sqlite`;
    py([script('build-wikipedia-pack.py'), `${dir}/a.jsonl`, all, '--legacy-index']);
    expect(open(all).prepare('SELECT title FROM article ORDER BY title').all()).toEqual([
      { title: 'Mercury (planet)' },
      { title: 'Obscure' },
      { title: 'Paris' },
    ]);
  });
});

describe('the dictionary pack', () => {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/dict-`);
  const page = (title: string, text: string, ns = 0) =>
    `<page><title>${title}</title><ns>${ns}</ns><revision><text>${text}</text></revision></page>`;
  const fox = [
    'Intro',
    '==English==',
    '===Etymology===',
    'From {{inh|en|enm|foxe}}, {{m|en|fox}}.',
    '===Pronunciation===',
    '* {{IPA|en|/ˈfɒks/|[fɑks]}}',
    '===Noun===',
    '{{en-noun}}',
    "# A [[small]] [[omnivore|omnivorous]] [[mammal]] of the family ''Canidae''. {{lb|en|informal}}",
    '#: {{ux|en|a fox}}',
    '# {{lb|en|figuratively}} A [[cunning]] person.',
    '====Synonyms====',
    '* {{l|en|reynard}}',
    '===Verb===',
    '# To [[trick]].',
    '==French==',
    '===Noun===',
    '# renard',
  ].join('\n');
  const went = '==English==\n===Verb===\n# {{past tense of|en|go}}';
  const xml = `<mediawiki xmlns="http://www.mediawiki.org/xml/export-0.11/">${[
    page('fox', fox),
    page('went', went),
    page('renard', '==French==\n===Noun===\n# fox'),
    page('Talk:fox', fox, 1),
    page('vulpes', '#REDIRECT [[fox]]'),
  ].join('')}</mediawiki>`;
  fs.writeFileSync(`${dir}/dump.xml`, xml);
  const out = `${dir}/dict.sqlite`;
  py([script('build-wiktionary-pack.py'), `${dir}/dump.xml`, out, '20261201']);
  const db = open(out);
  const text = (w: string) =>
    db.prepare('SELECT text FROM entry WHERE lower = ?').all(w)[0]?.text as string | undefined;

  it('keeps English entries of the main namespace, not other languages or redirects', () => {
    expect(db.prepare('SELECT word FROM entry ORDER BY word').all()).toEqual([
      { word: 'fox' },
      { word: 'went' },
    ]);
  });

  it('reads definitions, pronunciation, synonyms and origin as plain text', () => {
    expect(text('fox')).toBe(
      [
        'Pronunciation: /ˈfɒks/',
        'noun: (1) A small omnivorous mammal of the family Canidae. (informal) (2) (figuratively) A cunning person.',
        'verb: (1) To trick.',
        'Synonyms: reynard',
        'Origin: From foxe, fox.',
      ].join('\n'),
    );
    expect(text('fox')).not.toMatch(/[{}[\]|]|a fox/);
  });

  it('turns a form-of template into words', () => {
    expect(text('went')).toBe('verb: (1) past tense of go');
  });

  it('carries its licence', () => {
    const about = db.prepare("SELECT value FROM about WHERE key = 'licence'").all();
    expect(about[0].value).toMatch(/CC BY-SA 4\.0/);
  });

  it('finds an entry by a word in its definition', () => {
    const hit = db.prepare("SELECT word FROM find WHERE find MATCH 'omnivorous'").all();
    expect(hit).toEqual([{ word: 'fox' }]);
  });
});

describe('the dictionary text is never a broken fragment', () => {
  // A sample of the template shapes the dump uses, as definition lines: every one must read as
  // plain words (no abbreviation of a template name, no doubled or dangling punctuation).
  const lines = [
    '# {{spast of|en|go}}',
    '# {{en-simple past of|go}}',
    '# {{pastpart of|en|eat}}',
    '# {{zzq of|en|run}}',
    '# {{infl of|en|go||spast}}',
    '# {{infl of|en|wend||ed-form}}',
    '# {{inflection of|en|x||zork}}',
    '# {{comparative of|en|good,well}}',
    '# {{lb|en|nonstandard|,|dialectal}} A thing.',
    '# {{lb|en|_|archaic|,|,|rare}} A thing.',
    '# {{lb|en|UK|_|slang}}, {{q|}} A thing.',
    '# {{lb|en}} {{gloss|}} A thing.',
    '# {{senseid|en|x}} {{lb|en|informal|and|dated}} A thing,, with {{unknown template|x}} gaps.',
    '# {{ng|en|x}}.',
    '# {{lb|en|rare}} .',
    '# The River Went{{,}}. It is long.',
    '# {{plural of|en|fox}}',
    '# {{inflection of|en|run||3|s|pres|ind}}',
  ];
  // (a part of speech keeps at most six senses: the sample goes in as one entry of its own each)
  const wt = lines.map((l) => `==English==\n===Verb===\n${l}`).join('\n@@\n');
  const code = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location("w", sys.argv[1])
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
out = []
for part in sys.argv[2].split("\\n@@\\n"):
    e = w.parse(part)
    out += e["senses"][0][1] if e else []
print(json.dumps(out))
`;
  const defs = JSON.parse(
    py(['-c', code, script('build-wiktionary-pack.py'), wt]).trim(),
  ) as string[];

  it('spells abbreviated form-of templates out', () => {
    expect(defs).toContain('simple past tense of go');
    expect(defs).toContain('third-person singular present indicative of run');
    expect(defs).toContain('past participle of eat');
    expect(defs).toContain('form of run');
    expect(defs).toContain('simple past of go');
    expect(defs).toContain('simple past and past participle of wend');
    expect(defs).toContain('inflected form of x');
    expect(defs).toContain('comparative of good, well');
    expect(defs.join('|')).not.toMatch(/spast|pastpart|zzq|ed-form|zork/);
  });
  it('has no doubled commas, empty brackets or stray punctuation, and drops empty senses', () => {
    for (const d of defs) {
      expect(d).not.toMatch(/[,;]\s*[,;]/);
      expect(d).not.toMatch(/\(\s*\)|\(\s*[,;]|[,;]\s*\)/);
      expect(d).not.toMatch(/^[\s,;:.]/);
      expect(d).toMatch(/[A-Za-z]{2}/);
      expect(d).not.toMatch(/\{|\}|\|/);
    }
    expect(defs).toContain('(nonstandard, dialectal) A thing.');
  });
});
