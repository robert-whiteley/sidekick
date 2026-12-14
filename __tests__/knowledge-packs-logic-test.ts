/** The offline knowledge packs' pure part: queries, ranking, sources and the texts shown. */
import {
  articleSource,
  attribution,
  dictionaryKey,
  entrySource,
  ftsQuery,
  KNOWLEDGE_PACKS,
  packById,
  packSize,
  rankArticles,
  sizeNote,
} from '@/engine/knowledge-packs-logic';

const wiki = packById('wikipedia')!;
const dict = packById('dictionary')!;

describe('the pack list', () => {
  it('has the text packs, each a pinned release file of this repository, CC BY-SA', () => {
    const text = KNOWLEDGE_PACKS.filter((p) => p.kind !== 'places');
    expect(text.map((p) => p.id).slice(0, 3)).toEqual(['wikipedia', 'wikivoyage', 'dictionary']);
    for (const p of text) {
      expect(p.file.url).toMatch(
        /^https:\/\/github\.com\/[\w-]+\/[\w-]+\/releases\/download\/packs-[\w.-]+\/[\w.-]+\.tar\.bz2$/,
      );
      expect(p.file.name).toMatch(/\.tar\.bz2$/);
      expect(p.file.unpackedCheck).toBe(p.db);
      expect(p.licence).toBe('CC BY-SA 4.0');
    }
  });
  it('has real sizes and hashes once published (the release is pinned, not zeros)', () => {
    for (const p of KNOWLEDGE_PACKS) {
      expect(p.file.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(p.file.sha256).not.toBe('0'.repeat(64));
      expect(p.file.bytes).toBeGreaterThan(1e6);
      expect(p.installedBytes).toBeGreaterThan(p.file.bytes);
    }
  });
});

describe('texts', () => {
  it('shows the size before the download, and that it is optional', () => {
    const note = sizeNote({
      ...wiki,
      installedBytes: 260_000_000,
      file: { ...wiki.file, bytes: 95_400_000 },
    });
    expect(note).toContain('95 MB to download, 260 MB on the phone');
    expect(note).toMatch(/Optional/);
    expect(note).toMatch(/CC BY-SA 4\.0/);
    expect(packSize(1_250_000_000)).toBe('1.3 GB');
  });
  it('credits the contributors, the licence and the change', () => {
    expect(attribution(wiki)).toMatch(/Wikipedia.*contributors.*CC BY-SA 4\.0.*opening/);
    expect(attribution(dict)).toMatch(/Wiktionary.*contributors.*CC BY-SA 4\.0.*English entries/);
  });
});

describe('the full-text query', () => {
  it('quotes every word so none is read as syntax, and joins them with OR', () => {
    expect(ftsQuery('Capital of France?')).toBe('"capital" OR "of" OR "france"');
    expect(ftsQuery('NEAR(a b) AND "x" -y*')).toBe('"near" OR "and"');
  });
  it('keeps letters of any language, drops single characters and repeats, caps the count', () => {
    expect(ftsQuery('café Zürich 東京 a a')).toBe('"café" OR "zürich" OR "東京"');
    expect(
      ftsQuery('one two three four five six seven eight nine ten eleven twelve')!.split(' OR '),
    ).toHaveLength(10);
  });
  it('is null with no words', () => {
    expect(ftsQuery('  ?! ')).toBeNull();
  });
});

describe('the dictionary key', () => {
  it('is the first word, lower case, with its apostrophe', () => {
    expect(dictionaryKey('Serendipity')).toBe('serendipity');
    expect(dictionaryKey('  Can’t  stop')).toBe("can't");
    expect(dictionaryKey('???')).toBeNull();
  });
});

describe('ranking and sources', () => {
  const rows = [
    { title: 'Mercury (band)', text: 'A band.', views: 40, rank: -9 },
    { title: 'Mercury (planet)', text: 'The planet.', views: 900_000, rank: -8 },
    { title: 'Mercury (element)', text: 'The element.', views: 300_000, rank: -7.8 },
    { title: 'Obscure', text: 'Mercury Mercury.', views: 1, rank: -9.5 },
  ];
  it('lets a much-read page beat a slightly better text match', () => {
    expect(rankArticles(rows, 3).map((r) => r.title)).toEqual([
      'Mercury (planet)',
      'Mercury (element)',
      'Mercury (band)',
    ]);
  });
  it('makes a citable source: name, link with underscores, licence', () => {
    const s = articleSource(wiki, 'https://en.wikipedia.org/wiki/', rows[1]);
    expect(s).toEqual({
      name: 'Wikipedia (offline pack)',
      title: 'Mercury (planet)',
      url: 'https://en.wikipedia.org/wiki/Mercury_(planet)',
      text: 'The planet.',
      licence: 'CC BY-SA 4.0',
    });
    expect(
      entrySource(dict, 'https://en.wiktionary.org/wiki/', 'fox', 'noun: (1) an animal'),
    ).toMatchObject({
      name: 'Wiktionary (offline pack)',
      url: 'https://en.wiktionary.org/wiki/fox',
    });
  });
});
