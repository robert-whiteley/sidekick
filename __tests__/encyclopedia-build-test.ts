/**
 * The offline encyclopedia's file as scripts/build-encyclopedia.py writes it: what is kept of an
 * article, what is left out, and that the licence travels inside the file.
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

type Db = { prepare: (sql: string) => { all: (...a: unknown[]) => Record<string, string>[] } };

const ROWS = [
  {
    title: 'Photosynthesis',
    text: 'Photosynthesis is how plants and some other living things make food from sunlight. It uses carbon dioxide and water, and gives off oxygen.\n\nThe process happens in parts of the cell called chloroplasts, which hold a green chemical called chlorophyll.\n\nRelated pages\n\nCellular respiration',
  },
  { title: 'Mercury', text: 'Mercury may refer to:\n\nMercury (planet)\nMercury (element)' },
  {
    title: 'Paris',
    text: 'Paris is the capital city of France. About two million people live in the city itself, and many more around it. The river Seine runs through it.',
  },
  { title: 'Stub', text: 'Short.' },
  { title: 'Long', text: `${'This sentence is one of very many in a long article. '.repeat(60)}` },
];

function built(): Db {
  const dir = fs.mkdtempSync(`${os.tmpdir()}/enc-`);
  fs.writeFileSync(`${dir}/a.jsonl`, ROWS.map((r) => JSON.stringify(r)).join('\n'));
  execFileSync('python3', [
    `${__dirname}/../scripts/build-encyclopedia.py`,
    `${dir}/a.jsonl`,
    `${dir}/out.sqlite`,
    '20231101',
  ]);
  const { DatabaseSync } = jest.requireActual<{ DatabaseSync: new (p: string) => Db }>(
    'node:sqlite',
  );
  return new DatabaseSync(`${dir}/out.sqlite`);
}

describe('the encyclopedia file', () => {
  const db = built();
  const titles = () => db.prepare('SELECT title FROM article ORDER BY title').all();

  it('keeps articles, not lists of meanings or stubs', () => {
    expect(titles().map((r) => r.title)).toEqual(['Long', 'Paris', 'Photosynthesis']);
  });

  it('keeps the opening only: whole paragraphs, no trailing list of links, a size limit', () => {
    const text = (t: string) =>
      db.prepare('SELECT text FROM article WHERE title = ?').all(t)[0].text;
    expect(text('Photosynthesis')).toMatch(/^Photosynthesis is how plants[\s\S]*chlorophyll\.$/);
    expect(text('Photosynthesis')).not.toMatch(/Related pages|Cellular respiration/);
    expect(text('Long').length).toBeLessThanOrEqual(1200);
    expect(text('Long')).toMatch(/article\.$/);
  });

  it('is found by its words, the title counting most', () => {
    const find = (q: string) =>
      db
        .prepare(
          'SELECT a.title FROM find JOIN article a ON a.id = find.rowid WHERE find MATCH ? ORDER BY bm25(find, 10, 1) LIMIT 3',
        )
        .all(q)
        .map((r) => r.title);
    expect(find('capital OR france')).toEqual(['Paris']);
    expect(find('plants OR making OR food')[0]).toBe('Photosynthesis');
  });

  it('says inside the file where the text is from and its licence', () => {
    const about = Object.fromEntries(
      db
        .prepare('SELECT key, value FROM about')
        .all()
        .map((r) => [r.key, r.value]),
    );
    expect(about.source).toMatch(/Simple English Wikipedia/);
    expect(about.licence).toMatch(/CC BY-SA 4\.0/);
    expect(about.snapshot).toBe('20231101');
    expect(about.articles).toBe('3');
  });
});
