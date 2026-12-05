/** The offline encyclopedia's search: the words asked, the entries as sources, what the model is told. */
import {
  entrySources,
  fromOfflineCopy,
  matchQuery,
  OFFLINE_COPY,
  offlineContext,
  SEARCH_SQL,
} from '@/web/encyclopedia-logic';

declare const __dirname: string;
const { execFileSync } = jest.requireActual<{
  execFileSync: (cmd: string, args: string[]) => string;
}>('child_process');
const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

describe('search words', () => {
  it('quotes each word, drops the ones that say nothing, any may match', () => {
    expect(matchQuery('What is the capital of France?')).toBe('"capital" OR "france"');
    expect(matchQuery('photosynthesis')).toBe('"photosynthesis"');
  });
  it('never passes an operator or a quote through', () => {
    expect(matchQuery('cats AND dogs NOT "birds" NEAR(x) title:*')).toBe(
      '"cats" OR "dogs" OR "not" OR "birds" OR "near" OR "title"',
    );
  });
  it('is nothing when no word is left', () => {
    expect(matchQuery('what is it?')).toBeNull();
    expect(matchQuery('')).toBeNull();
  });
});

describe('entries as sources', () => {
  const sources = entrySources([{ title: 'Marie Curie', text: 'Marie Curie was a scientist.' }]);
  it('are named as the offline copy, with the licence and the live address', () => {
    expect(sources).toEqual([
      {
        name: OFFLINE_COPY,
        title: 'Marie Curie',
        url: 'https://simple.wikipedia.org/wiki/Marie_Curie',
        text: 'Marie Curie was a scientist.',
        licence: 'CC BY-SA 4.0',
      },
    ]);
    expect(fromOfflineCopy(sources)).toBe(true);
    expect(fromOfflineCopy([])).toBe(false);
  });
  it('tell the model no online search ran and how old the copy is', () => {
    const text = offlineContext(sources, '20231101');
    expect(text).toMatch(/No online search ran/);
    expect(text).toMatch(/saved in 2023/);
    expect(text).toContain(
      '- [Wikipedia (offline copy): Marie Curie] Marie Curie was a scientist.',
    );
  });
});

describe('against a file the build script wrote', () => {
  it('finds the right entry with the app’s own query', () => {
    const dir = fs.mkdtempSync(`${os.tmpdir()}/enc-`);
    const rows = [
      { title: 'Paris', text: `Paris is the capital city of France. ${'It is large. '.repeat(8)}` },
      { title: 'France', text: `France is a country in Europe. ${'It is old. '.repeat(8)}` },
      { title: 'Cat', text: `A cat is a small animal that people keep. ${'It purrs. '.repeat(8)}` },
    ];
    fs.writeFileSync(`${dir}/a.jsonl`, rows.map((r) => JSON.stringify(r)).join('\n'));
    execFileSync('python3', [
      `${__dirname}/../scripts/build-encyclopedia.py`,
      `${dir}/a.jsonl`,
      `${dir}/o.sqlite`,
    ]);
    type Db = { prepare: (sql: string) => { all: (...a: unknown[]) => { title: string }[] } };
    const { DatabaseSync } = jest.requireActual<{ DatabaseSync: new (p: string) => Db }>(
      'node:sqlite',
    );
    const db = new DatabaseSync(`${dir}/o.sqlite`);
    const find = (q: string) =>
      db
        .prepare(SEARCH_SQL)
        .all(matchQuery(q), 4)
        .map((r) => r.title);
    expect(find('What is the capital of France?')).toEqual(['Paris', 'France']);
    expect(find('cat')).toEqual(['Cat']);
    expect(find('volcano')).toEqual([]);
  });
});
