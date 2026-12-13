/**
 * Offline knowledge packs (knowledge-packs.ts does the files and the database): an optional
 * Wikipedia pack (the opening of the most-read English articles) and an optional dictionary
 * (English Wiktionary), each one SQLite file with a full-text index, built in CI
 * (.github/workflows/wikipedia-pack.yml, wiktionary-pack.yml) and published as a release of this
 * repository, downloaded like the other model files (sha-256 checked). The lookup reads them
 * when there is no internet or as a fast first source (web/lookup.ts). Both are CC BY-SA 4.0:
 * every answer drawn from a pack names its source, links the page and states the licence.
 *
 * Pure: the words, the query, the ranking and the sources; no I/O.
 */
import type { WebSource } from '@/web/lookup-logic';
import type { ModelFile } from './models';

export type PackId = 'wikipedia' | 'dictionary';

export type KnowledgePack = {
  id: PackId;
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
 * The published files. The size and the hash are those of the release asset (the workflow's
 * summary prints both): a file that does not match is never opened (downloads.ts).
 */
export const KNOWLEDGE_PACKS: KnowledgePack[] = [
  {
    id: 'wikipedia',
    name: 'Wikipedia',
    holds: 'The opening of the 100,000 most-read English articles.',
    file: {
      name: 'wikipedia-en-top100k.tar.bz2',
      url: `${RELEASES}/packs-wikipedia-en-20231101-top100000-b3/packs-wikipedia-en-20231101-top100000.tar.bz2`,
      sha256: '86b043e18a9c62535cab4388729dbb8235b23a6799ded80bf3bd101930112778',
      bytes: 42747454,
      unpackedCheck: 'wikipedia-en-top100k.sqlite',
    },
    db: 'wikipedia-en-top100k.sqlite',
    installedBytes: 153206784,
    sourceName: 'Wikipedia (offline pack)',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
  {
    id: 'dictionary',
    name: 'Dictionary',
    holds: 'Meanings, pronunciation, synonyms and origins of English words, from Wiktionary.',
    file: {
      name: 'dictionary-en.tar.bz2',
      url: `${RELEASES}/packs-wiktionary-en-20261201-b5/packs-wiktionary-en-20261201.tar.bz2`,
      sha256: 'b285448233bd12076ff859e2186dbcc895695ba3715fe7c9e2ee799852dba536',
      bytes: 79110949,
      unpackedCheck: 'dictionary-en.sqlite',
    },
    db: 'dictionary-en.sqlite',
    installedBytes: 251383808,
    sourceName: 'Wiktionary (offline pack)',
    licence: 'CC BY-SA 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
];

export const packById = (id: string) => KNOWLEDGE_PACKS.find((p) => p.id === id);

/** Is [s] an entry of the dictionary pack (the lookup then needs no web search)? */
export const isDictionarySource = (s: WebSource) => s.name === packById('dictionary')?.sourceName;

/** "190 MB" (decimal megabytes, as the download is). */
export function packSize(bytes: number): string {
  return bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.round(bytes / 1e6)} MB`;
}

/**
 * The note shown under a pack before it is downloaded: its size, that it is optional and where
 * the text is from.
 */
export function sizeNote(p: KnowledgePack): string {
  const from = p.id === 'wikipedia' ? 'Wikipedia' : 'Wiktionary';
  return `${packSize(p.file.bytes)} to download, ${packSize(p.installedBytes)} on the phone. Wi-Fi unless you allow mobile data. Optional: Sidekick works without it. Text from ${from}, ${p.licence}.`;
}

/** How many search words go into a pack's query. */
const MAX_TERMS = 10;

/**
 * The words of a search as one full-text query: each word on its own, quoted (so no word can be
 * read as search syntax), joined with OR; the ranking (bm25) puts the pages that hold most of
 * the rarer words first. The words are the model's search words, so no list of filler words is
 * needed: a word found in most pages counts for little. Null when there is no word.
 */
export function ftsQuery(words: string): string | null {
  const terms = [
    ...new Set((words.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => w.length > 1)),
  ].slice(0, MAX_TERMS);
  return terms.length ? terms.map((t) => `"${t}"`).join(' OR ') : null;
}

/** A word to look up in the dictionary: the first word of the model's word, lower case. */
export function dictionaryKey(word: string): string | null {
  const w = (word.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/u) ?? [])[0];
  return w && w.length > 0 ? w.replace(/’/g, "'") : null;
}

export type ArticleRow = { title: string; text: string; views: number; rank: number };

/**
 * The best rows: the full-text score (bm25, lower is better) with a small push for pages many
 * people read, since a short name ("Mercury") should come back as the planet or the element
 * people usually mean, not an obscure page that happens to repeat it.
 */
export function rankArticles(rows: ArticleRow[], max = 3): ArticleRow[] {
  return [...rows]
    .map((r) => ({ r, score: r.rank - 0.4 * Math.log(1 + Math.max(0, r.views)) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, max)
    .map((x) => x.r);
}

const wikiUrl = (base: string, title: string) =>
  `${base}${encodeURIComponent(title.replace(/ /g, '_'))}`;

/** A Wikipedia page of the pack as a source the answer can cite. */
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

/**
 * The attribution shown on the packs page and with each answer's source: who wrote the text,
 * the licence, that changes were made (CC BY-SA asks for all three).
 */
export function attribution(p: KnowledgePack): string {
  const wiki = p.id === 'wikipedia';
  return (
    `Text from ${wiki ? 'Wikipedia' : 'Wiktionary'}, written by its contributors, under ${p.licence}. ` +
    (wiki
      ? 'Changed: only the opening of each article is kept.'
      : 'Changed: English entries only, as short plain text.')
  );
}
