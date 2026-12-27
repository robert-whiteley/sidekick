/**
 * Offline knowledge packs (knowledge-packs.ts does the files and the database): optional
 * downloads, each one SQLite file with a full-text index, built in CI and published as a release
 * of this repository, downloaded like the other model files (sha-256 checked):
 *   - Wikipedia, the opening of the most-read articles: English, and the app's other languages
 *     (wikipedia-pack.yml), and Wikivoyage's English travel guides (wikivoyage-pack.yml);
 *   - the dictionary, English Wiktionary (wiktionary-pack.yml);
 *   - places, the named places of one country (cafes, pharmacies, shops...) from Overture Maps
 *     (places-pack.yml), searched near the phone by places-logic.ts.
 * The lookup reads the text packs when there is no internet or as a fast first source
 * (web/lookup.ts). The text is CC BY-SA 4.0, the places CDLA-Permissive-2.0: every answer drawn
 * from a pack names its source, links the page and states the licence.
 *
 * Pure: the words, the query, the ranking and the sources; no I/O.
 */
import type { WebSource } from '@/web/lookup-logic';
import type { ModelFile } from './models';

/** What a pack holds: the openings of Wikipedia (any language), Wikivoyage guides, the dictionary, places. */
export type PackKind = 'wikipedia' | 'wikivoyage' | 'dictionary' | 'places';
/** 'wikipedia', 'dictionary', 'wikivoyage', 'wikipedia-de', 'places-gb'. */
export type PackId = string;

export type KnowledgePack = {
  id: PackId;
  kind: PackKind;
  /** The page's section the row is listed under. */
  group: 'reference' | 'languages' | 'places';
  /** The language of a Wikipedia pack ("de"), or the country code of a places pack ("GB"). */
  code: string;
  name: string;
  /** One line under the name: what it holds. */
  holds: string;
  /** The download: a .tar.bz2 holding [db] (downloads.ts unpacks it into the models folder). */
  file: ModelFile;
  /** The database file inside (the file's unpackedCheck) and what it takes once unpacked. */
  db: string;
  installedBytes: number;
  /** The name a source card shows. */
  sourceName: string;
  licence: string;
  /** Where the licence text is. */
  licenceUrl: string;
};

const RELEASES = 'https://github.com/robert-whiteley/sidekick/releases/download';

/**
 * A published file: the release tag, the archive in it, its size and sha-256 (the workflow's
 * summary prints both; a file that does not match is never opened: downloads.ts) and what it takes
 * once unpacked.
 */
type Pin = { tag: string; asset: string; sha256: string; bytes: number; installedBytes: number };

const fileOf = (pin: Pin, name: string, db: string): ModelFile => ({
  name,
  url: `${RELEASES}/${pin.tag}/${pin.asset}`,
  sha256: pin.sha256,
  bytes: pin.bytes,
  unpackedCheck: db,
});

const CC_BY_SA = 'https://creativecommons.org/licenses/by-sa/4.0/';
const CDLA = 'https://cdla.dev/permissive-2-0/';

/** Wikipedia in the app's other languages: how many of the most-read articles each pack holds. */
export const WIKIPEDIA_TOP = 50000;

const WIKIPEDIA_LANGUAGES: Record<string, string> = {
  de: 'German',
  es: 'Spanish',
  fr: 'French',
  it: 'Italian',
  ja: 'Japanese',
  nl: 'Dutch',
  pl: 'Polish',
  pt: 'Portuguese',
};

const PINS: Record<string, Pin> = {
  wikipedia: {
    tag: 'packs-wikipedia-en-20231101-top100000-b3',
    asset: 'packs-wikipedia-en-20231101-top100000.tar.bz2',
    sha256: '86b043e18a9c62535cab4388729dbb8235b23a6799ded80bf3bd101930112778',
    bytes: 42747454,
    installedBytes: 153206784,
  },
  wikivoyage: {
    tag: 'packs-wikivoyage-en-20261201-b1',
    asset: 'packs-wikivoyage-en-20261201.tar.bz2',
    sha256: '19991ec3da38203503493ad1a8458a3959e49307a316f164dba3d51cc2dd621b',
    bytes: 43361432,
    installedBytes: 158175232,
  },
  dictionary: {
    tag: 'packs-wiktionary-en-20261201-b5',
    asset: 'packs-wiktionary-en-20261201.tar.bz2',
    sha256: 'b285448233bd12076ff859e2186dbcc895695ba3715fe7c9e2ee799852dba536',
    bytes: 79110949,
    installedBytes: 251383808,
  },
  'wikipedia-de': {
    tag: 'packs-wikipedia-de-20231101-top50000-b1',
    asset: 'packs-wikipedia-de-20231101-top50000.tar.bz2',
    sha256: '532306e9c970e8ade2544e844a4a68c5359a79998fec50fe03d112c882879d00',
    bytes: 21703456,
    installedBytes: 71987200,
  },
  'wikipedia-es': {
    tag: 'packs-wikipedia-es-20231101-top50000-b1',
    asset: 'packs-wikipedia-es-20231101-top50000.tar.bz2',
    sha256: 'b86330cfa5ae22730f00f99cce7eba1bd7d2d8cacf15741ef02d18317f0498ec',
    bytes: 20776121,
    installedBytes: 72654848,
  },
  'wikipedia-fr': {
    tag: 'packs-wikipedia-fr-20231101-top50000-b1',
    asset: 'packs-wikipedia-fr-20231101-top50000.tar.bz2',
    sha256: '86515d6e8a79cb70120c4bceca934fa89c067f9dbb9d048865488291c1df0a21',
    bytes: 18287232,
    installedBytes: 64131072,
  },
  'wikipedia-it': {
    tag: 'packs-wikipedia-it-20231101-top50000-b1',
    asset: 'packs-wikipedia-it-20231101-top50000.tar.bz2',
    sha256: '6757098884df8987662f2e6e15fe9e2711bd137084c36a913a98b4eb171f56e9',
    bytes: 20686273,
    installedBytes: 70377472,
  },
  'wikipedia-ja': {
    tag: 'packs-wikipedia-ja-20231101-top50000-b1',
    asset: 'packs-wikipedia-ja-20231101-top50000.tar.bz2',
    sha256: '3b368ff5114c2a0ffc38e0fbc70171bdc7aa7c2a968f21c02ae764cb3bbe17ba',
    bytes: 59588516,
    installedBytes: 168566784,
  },
  'wikipedia-nl': {
    tag: 'packs-wikipedia-nl-20231101-top50000-b1',
    asset: 'packs-wikipedia-nl-20231101-top50000.tar.bz2',
    sha256: 'e61f9704c7898462accdaa608c6f2edf395fde7a132d07bfc7da21d229ca6045',
    bytes: 21887185,
    installedBytes: 72560640,
  },
  'wikipedia-pl': {
    tag: 'packs-wikipedia-pl-20231101-top50000-b1',
    asset: 'packs-wikipedia-pl-20231101-top50000.tar.bz2',
    sha256: 'e99db49ac074f3250089f7f43b462f7f0396294e0b3f8a5053f307aa97c79001',
    bytes: 23759024,
    installedBytes: 75018240,
  },
  'wikipedia-pt': {
    tag: 'packs-wikipedia-pt-20231101-top50000-b1',
    asset: 'packs-wikipedia-pt-20231101-top50000.tar.bz2',
    sha256: '3c127b11af63f7424f56fb6590ee2cd7f4a3e96cbc7c2ea5731a9a578e5bd0dc',
    bytes: 21598768,
    installedBytes: 74297344,
  },
  'places-gb': {
    tag: 'packs-places-gb-2026-11-18.0-b1',
    asset: 'packs-places-gb-2026-11-18.0.tar.bz2',
    sha256: '167bb4d4a6b25e310932fb04d3b62522ed4a71522e78714a57f359f0123b0917',
    bytes: 36309379,
    installedBytes: 112193536,
  },
  'places-nl': {
    tag: 'packs-places-nl-2026-11-18.0-b1',
    asset: 'packs-places-nl-2026-11-18.0.tar.bz2',
    sha256: 'e498d8c8269639d86674c7a141c110da7468422ca11f97d8f391779b95be7f71',
    bytes: 36912466,
    installedBytes: 107806720,
  },
  'places-jp': {
    tag: 'packs-places-jp-2026-11-18.0-b1',
    asset: 'packs-places-jp-2026-11-18.0.tar.bz2',
    sha256: 'cb527f29a5176558f7873c1ac09f8cd200dc2d9606f5214a46ecb0b8931627e5',
    bytes: 37528735,
    installedBytes: 122048512,
  },
  'places-ie': {
    tag: 'packs-places-ie-2026-11-18.0-b1',
    asset: 'packs-places-ie-2026-11-18.0.tar.bz2',
    sha256: '1d495dd97cbea5b9f7916fcc7ee33cca216cdd51a28efe2c858f12cacf9655ba',
    bytes: 6948172,
    installedBytes: 20750336,
  },
  'places-de': {
    tag: 'packs-places-de-2026-11-18.0-b1',
    asset: 'packs-places-de-2026-11-18.0.tar.bz2',
    sha256: 'fc3a381071144ebacfbb642dcc845532f23b1f99e9a62c16c11a65237c10e439',
    bytes: 36726914,
    installedBytes: 113029120,
  },
  'places-fr': {
    tag: 'packs-places-fr-2026-11-18.0-b1',
    asset: 'packs-places-fr-2026-11-18.0.tar.bz2',
    sha256: 'e3e2d6444e7371b9725446027b10ac5c2479c7af6b5fff928eceb9588b3b4bfa',
    bytes: 37911290,
    installedBytes: 113618944,
  },
  'places-es': {
    tag: 'packs-places-es-2026-11-18.0-b1',
    asset: 'packs-places-es-2026-11-18.0.tar.bz2',
    sha256: '157927c35834d8091626c7e599876b668b15c6ddbf4267889345f1f53e33efff',
    bytes: 37028522,
    installedBytes: 111509504,
  },
  'places-it': {
    tag: 'packs-places-it-2026-11-18.0-b1',
    asset: 'packs-places-it-2026-11-18.0.tar.bz2',
    sha256: '03a205a7595ba74df2765564d103e822183f33f2163181adc51519e1b10b567a',
    bytes: 36399012,
    installedBytes: 108969984,
  },
  'places-pl': {
    tag: 'packs-places-pl-2026-11-18.0-b1',
    asset: 'packs-places-pl-2026-11-18.0.tar.bz2',
    sha256: '05ef6b083eb4c9851df522f59b6de955a978a89477108f2a55f30aaa2c65966d',
    bytes: 34954862,
    installedBytes: 110120960,
  },
  'places-pt': {
    tag: 'packs-places-pt-2026-11-18.0-b1',
    asset: 'packs-places-pt-2026-11-18.0.tar.bz2',
    sha256: '3d9c9d95e66162d6c4a8d7b3b9e54be264549d5f1e28d512ac6432f158388d55',
    bytes: 16180270,
    installedBytes: 49631232,
  },
  'places-us': {
    tag: 'packs-places-us-2026-11-18.0-b1',
    asset: 'packs-places-us-2026-11-18.0.tar.bz2',
    sha256: '17ee3d761d69cc5d12e3ff68f9814702b5ef3b79727f16aaca39be40d2cb37a4',
    bytes: 35673202,
    installedBytes: 115691520,
  },
  'places-ca': {
    tag: 'packs-places-ca-2026-11-18.0-b1',
    asset: 'packs-places-ca-2026-11-18.0.tar.bz2',
    sha256: 'e1c5afd323ed02a0f555941d42f4231ce9a37fc4c269d5f899c3796b9ce0a940',
    bytes: 37113971,
    installedBytes: 112009216,
  },
  'places-au': {
    tag: 'packs-places-au-2026-11-18.0-b1',
    asset: 'packs-places-au-2026-11-18.0.tar.bz2',
    sha256: 'c8f0619b1f4aea37ad4ad290a315a1e8a81ee84942a44d55f39437918b405400',
    bytes: 36580685,
    installedBytes: 112304128,
  },
};

/** Countries that have a places pack, with the name shown. */
const PLACES_COUNTRIES: Record<string, string> = {
  GB: 'United Kingdom',
  IE: 'Ireland',
  DE: 'Germany',
  FR: 'France',
  ES: 'Spain',
  IT: 'Italy',
  NL: 'Netherlands',
  PL: 'Poland',
  PT: 'Portugal',
  JP: 'Japan',
  US: 'United States',
  CA: 'Canada',
  AU: 'Australia',
};

function wikipediaPack(lang: string, pin: Pin): KnowledgePack {
  const en = lang === 'en';
  const language = WIKIPEDIA_LANGUAGES[lang];
  const db = en
    ? 'wikipedia-en-top100k.sqlite'
    : `wikipedia-${lang}-top${WIKIPEDIA_TOP / 1000}k.sqlite`;
  return {
    id: en ? 'wikipedia' : `wikipedia-${lang}`,
    kind: 'wikipedia',
    group: en ? 'reference' : 'languages',
    code: lang,
    name: en ? 'Wikipedia' : `Wikipedia in ${language}`,
    holds: en
      ? 'The opening of the 100,000 most-read English articles.'
      : `The opening of the ${WIKIPEDIA_TOP.toLocaleString('en-US')} most-read ${language} articles, for questions asked in ${language}.`,
    file: fileOf(pin, en ? 'wikipedia-en-top100k.tar.bz2' : `wikipedia-${lang}.tar.bz2`, db),
    db,
    installedBytes: pin.installedBytes,
    sourceName: en ? 'Wikipedia (offline pack)' : `Wikipedia in ${language} (offline pack)`,
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA,
  };
}

function placesPack(cc: string, pin: Pin): KnowledgePack {
  const db = `places-${cc.toLowerCase()}.sqlite`;
  const country = PLACES_COUNTRIES[cc];
  return {
    id: `places-${cc.toLowerCase()}`,
    kind: 'places',
    group: 'places',
    code: cc,
    name: country,
    holds: `Named places in ${country}: cafes, pharmacies, shops, hotels, museums and more, to find the nearest with no signal.`,
    file: fileOf(pin, `${db.replace('.sqlite', '')}.tar.bz2`, db),
    db,
    installedBytes: pin.installedBytes,
    sourceName: 'Overture Maps places (offline pack)',
    licence: 'CDLA-Permissive-2.0',
    licenceUrl: CDLA,
  };
}

/** The pack of a pinned release, or none yet (a pack appears on the page once it is published). */
const maybe = <T>(pin: Pin | undefined, make: (p: Pin) => T): T[] => (pin ? [make(pin)] : []);

/**
 * The published files. The size and the hash are those of the release asset: a file that does not
 * match is never opened (downloads.ts).
 */
export const KNOWLEDGE_PACKS: KnowledgePack[] = [
  ...maybe(PINS.wikipedia, (pin) => wikipediaPack('en', pin)),
  ...maybe(PINS.wikivoyage, (pin) => ({
    id: 'wikivoyage',
    kind: 'wikivoyage' as const,
    group: 'reference' as const,
    code: 'en',
    name: 'Travel guides',
    holds:
      'Wikivoyage: what to see, do, eat and know about places around the world, and phrasebooks.',
    file: fileOf(pin, 'wikivoyage-en.tar.bz2', 'wikivoyage-en.sqlite'),
    db: 'wikivoyage-en.sqlite',
    installedBytes: pin.installedBytes,
    sourceName: 'Wikivoyage (offline pack)',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA,
  })),
  ...maybe(PINS.dictionary, (pin) => ({
    id: 'dictionary',
    kind: 'dictionary' as const,
    group: 'reference' as const,
    code: 'en',
    name: 'Dictionary',
    holds: 'Meanings, pronunciation, synonyms and origins of English words, from Wiktionary.',
    file: fileOf(pin, 'dictionary-en.tar.bz2', 'dictionary-en.sqlite'),
    db: 'dictionary-en.sqlite',
    installedBytes: pin.installedBytes,
    sourceName: 'Wiktionary (offline pack)',
    licence: 'CC BY-SA 4.0',
    licenceUrl: CC_BY_SA,
  })),
  ...Object.keys(WIKIPEDIA_LANGUAGES).flatMap((l) =>
    maybe(PINS[`wikipedia-${l}`], (pin) => wikipediaPack(l, pin)),
  ),
  ...Object.keys(PLACES_COUNTRIES).flatMap((cc) =>
    maybe(PINS[`places-${cc.toLowerCase()}`], (pin) => placesPack(cc, pin)),
  ),
];

export const packById = (id: string) => KNOWLEDGE_PACKS.find((p) => p.id === id);

/** The packs the web lookup reads: Wikipedia, Wikivoyage and the dictionary (not places). */
export const isLookupPack = (p: KnowledgePack) => p.kind !== 'places';

/** Is [s] an entry of the dictionary pack (the lookup then needs no web search)? */
export const isDictionarySource = (s: WebSource) => s.name === packById('dictionary')?.sourceName;

/** "190 MB" (decimal megabytes, as the download is). */
export function packSize(bytes: number): string {
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;
}

/** Where the text of a pack is from, as a name ("Wikipedia", "Wiktionary", "Overture Maps"). */
export const packOrigin = (p: KnowledgePack) =>
  ({
    wikipedia: 'Wikipedia',
    wikivoyage: 'Wikivoyage',
    dictionary: 'Wiktionary',
    places: 'Overture Maps',
  })[p.kind];

/**
 * The note shown under a pack before it is downloaded: its size, that it is optional and where
 * the text is from.
 */
export function sizeNote(p: KnowledgePack): string {
  const what = p.kind === 'places' ? 'Places from' : 'Text from';
  return `${packSize(p.file.bytes)} to download, ${packSize(p.installedBytes)} on the phone. Wi-Fi unless you allow mobile data. Optional: Sidekick works without it. ${what} ${packOrigin(p)}, ${p.licence}.`;
}

/** How many search words go into a pack's query. */
const MAX_TERMS = 10;

/**
 * The words of a search as one full-text query: each word on its own, quoted (so no word can be
 * read as search syntax), joined with OR; the ranking (bm25) puts the pages that hold most of
 * the rarer words first. The words are the model's search words, so no list of filler words is
 * needed: a word found in most pages counts for little. Null when there is no word.
 */
export function ftsQuery(words: string, cjk = false): string | null {
  const terms = ftsTerms(words, cjk);
  return terms.length ? terms.join(' OR ') : null;
}

/**
 * The quoted terms of a search (see [ftsQuery]), at most [MAX_TERMS], each a full-text term to
 * join with OR.
 */
export function ftsTerms(words: string, cjk = false): string[] {
  const terms: string[] = [];
  for (const w of words.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) {
    if (!cjk) {
      if (w.length > 1) terms.push(`"${w}"`);
      continue;
    }
    // A pack that indexes Japanese or Chinese by character (scripts/build-wikipedia-pack.py
    // --cjk): a run of those characters is a phrase of its characters; a long run (there are no
    // spaces in the text) is searched by pairs of characters.
    for (const part of w.match(CJK_RUN) ?? []) {
      const chars = [...part];
      if (!CJK_CHAR.test(chars[0])) {
        if (chars.length > 1) terms.push(`"${part}"`);
      } else if (chars.length <= 4) terms.push(`"${chars.join(' ')}"`);
      else for (let i = 0; i + 1 < chars.length; i++) terms.push(`"${chars[i]} ${chars[i + 1]}"`);
    }
  }
  return [...new Set(terms)].slice(0, MAX_TERMS);
}

/**
 * Leaves out the terms found in more than [share] of a pack's pages ("in", "to", "the" in any
 * language): they rank nothing and make a search over a big pack slow. Found by counting in the
 * pack itself, so no list of words is needed. With only such terms, all are kept.
 */
export function rareTerms(terms: string[], counts: number[], total: number, share = 0.2): string[] {
  if (terms.length < 2 || total <= 0) return terms;
  const kept = terms.filter((_, i) => (counts[i] ?? 0) <= share * total);
  return kept.length ? kept : terms;
}

// The characters the Japanese pack indexes one by one: the build script's own ranges.
const CJK = '\\u3040-\\u30ff\\u3400-\\u4dbf\\u4e00-\\u9fff\\uf900-\\ufaff';
const CJK_CHAR = new RegExp(`[${CJK}]`);
const CJK_RUN = new RegExp(`[${CJK}]+|[^${CJK}]+`, 'g');

/** A word to look up in the dictionary: the first word of the model's word, lower case. */
export function dictionaryKey(word: string): string | null {
  const w = (word.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/u) ?? [])[0];
  return w && w.length > 0 ? w.replace(/’/g, "'") : null;
}

/** The words of a name or a title as the packs index them: lower case, no accents, no "(…)". */
export const nameParts = (s: string): string[] =>
  s
    .replace(/\(.*$/, '')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Whether [titles] (articles with every part of a name in them) hold a person of that name: the
 * first and last names both as they stand in the title ("Frida Kahlo", "Ludwig Beethoven"). A
 * surname alone fits many people: only one article that nearly everyone means by it, among the
 * most read ([wellRead]), and no first name ("Chopin", not "Martin").
 */
export function inTitles(
  parts: string[],
  titles: { title: string; views: number }[],
  wellRead: () => number,
): boolean {
  const all = titles.map((t) => ({ words: nameParts(t.title), views: t.views }));
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length > 1)
    return all.some((t) => t.words[0] === first && t.words[t.words.length - 1] === last);
  if (all.some((t) => t.words.length === 1)) return true;
  const surname = all.filter((t) => t.words[t.words.length - 1] === last);
  if (!surname.length || all.filter((t) => t.words[0] === last).length > surname.length)
    return false;
  const views = surname.map((t) => t.views);
  const top = Math.max(...views);
  return top >= 0.8 * views.reduce((n, v) => n + v, 0) && top >= wellRead();
}

/** [inTitles] over one Wikipedia pack, asked by [rows]. [cjk]: indexed by character (Japanese). */
export function inPack(
  rows: (sql: string, args: (string | number)[]) => Record<string, unknown>[],
  name: string,
  cjk: boolean,
): boolean {
  if (rows('SELECT 1 FROM article WHERE title = ? LIMIT 1', [name.trim()]).length) return true;
  // Indexed by character, only a whole title counts.
  const parts = cjk ? [] : nameParts(name);
  if (!parts.length) return false;
  const titles = rows(
    'SELECT a.title AS title, a.views AS views FROM find JOIN article a ON a.id = find.rowid ' +
      'WHERE find MATCH ? ORDER BY a.views DESC LIMIT 200',
    [`title : (${parts.map((p) => `"${p}"`).join(' AND ')})`],
  ).map((r) => ({ title: String(r.title), views: Number(r.views) }));
  // The readers of the most-read tenth of the pack.
  const wellRead = () =>
    Number(
      rows(
        'SELECT views FROM article ORDER BY views DESC LIMIT 1 OFFSET (SELECT count(*) / 10 FROM article)',
        [],
      )[0]?.views ?? Infinity,
    );
  return titles.length > 0 && inTitles(parts, titles, wellRead);
}

export type ArticleRow = { title: string; text: string; views: number; rank: number };

/**
 * The best rows: the full-text score (bm25, lower is better) with a small push for pages many
 * people read, since a short name ("Mercury") should come back as the planet or the element
 * people usually mean, not an obscure page that happens to repeat it.
 */
export function rankArticles(rows: ArticleRow[], max = 3): ArticleRow[] {
  return [...rows].sort((a, b) => score(a) - score(b)).slice(0, max);
}

/** The page's address: spaces to underscores, every character escaped but "/" (Wikivoyage's sub-pages). */
const wikiUrl = (base: string, title: string) =>
  `${base}${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/')}`;

const score = (r: ArticleRow) => r.rank - 0.4 * Math.log(1 + Math.max(0, r.views));

/** The rows of several packs, best first (the same score as [rankArticles]), at most [max]. */
export function rankAcross<T extends { row: ArticleRow }>(items: T[], max = 4): T[] {
  return [...items].sort((a, b) => score(a.row) - score(b.row)).slice(0, max);
}

/** An article of a pack (Wikipedia or Wikivoyage) as a source the answer can cite. */
export function articleSource(p: KnowledgePack, base: string, r: ArticleRow): WebSource {
  return {
    name: p.sourceName,
    title: r.title,
    url: wikiUrl(base, r.title),
    text: r.text.replace(/\s+/g, ' ').trim(),
    licence: p.licence,
  };
}

/** A dictionary entry as a source. */
export function entrySource(p: KnowledgePack, base: string, word: string, text: string): WebSource {
  return {
    name: p.sourceName,
    title: word,
    url: wikiUrl(base, word),
    text: text.trim(),
    licence: p.licence,
  };
}

/** Wikipedia's own base address ("https://en.wikipedia.org/wiki/") when the pack names none. */
export const DEFAULT_WIKI_BASE = 'https://en.wikipedia.org/wiki/';
export const DEFAULT_WIKT_BASE = 'https://en.wiktionary.org/wiki/';
export const DEFAULT_VOYAGE_BASE = 'https://en.wikivoyage.org/wiki/';

/**
 * The attribution shown on the packs page and with each answer's source: who wrote the text,
 * the licence, that changes were made (CC BY-SA asks for all three).
 */
export function attribution(p: KnowledgePack): string {
  switch (p.kind) {
    case 'wikipedia':
      return `Text from Wikipedia, written by its contributors, under ${p.licence}. Changed: only the opening of each article is kept.`;
    case 'wikivoyage':
      return `Text from Wikivoyage, written by its contributors, under ${p.licence}. Changed: plain text, the useful sections of each guide, cut to a length.`;
    case 'dictionary':
      return `Text from Wiktionary, written by its contributors, under ${p.licence}. Changed: English entries only, as short plain text.`;
    case 'places':
      return `Places from Overture Maps Foundation and its sources (Meta, Microsoft, Foursquare and others), under ${p.licence}. Changed: named, open places only; no opening hours.`;
  }
}
