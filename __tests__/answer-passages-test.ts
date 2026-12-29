import {
  answerPassages,
  anyWordQuery,
  articleFacts,
  cleanArticle,
  passagesOf,
  rankCandidates,
  type ReadPage,
  titledIn,
  wikipediaArticleFactsUrl,
} from '@/web/research-logic';
import type { WebSource } from '@/web/lookup-logic';

const src = (title: string, text = 'snippet'): WebSource => ({
  name: 'Wikipedia',
  title,
  url: `https://en.wikipedia.org/wiki/${title.replace(/ /g, '_')}`,
  text,
});
const page = (title: string, text: string, query: string, facts?: string[]): ReadPage => ({
  source: src(title),
  query,
  text,
  facts,
});
const given = (pages: ReadPage[], question: string, budget = 700) =>
  answerPassages(pages, question, budget).map((p) => ({
    title: p.source.title,
    text: p.passages.join(' '),
  }));

/** Many lines that only repeat the thing's name, and one far down with the fact. */
const NAMES = Array.from(
  { length: 12 },
  (_, i) =>
    `The Marlow Lantern Cup is loved in Marlow, and Lantern Cup stalls number ${i} sold Marlow Lantern Cup scarves and Lantern Cup hats.`,
).join('\n');

describe('what an answer reads of a page about the thing asked', () => {
  test('the line with the fact wins over the lines that repeat the name', () => {
    const text = `The Marlow Lantern Cup is a rowing race.\n## Fans\n${NAMES}\n## Final\nHolmby crossed the line first and was declared winner after a long inquiry by the stewards.`;
    const [first] = given([page('Marlow Lantern Cup', text, 'Marlow Lantern Cup winner')], 'q');
    expect(first.text).toContain('Holmby');
    expect(first.text.startsWith('The Marlow Lantern Cup is a rowing race.')).toBe(true);
  });

  test('another form of a word counts, in any language', () => {
    const text = `Der Turm steht in Aldorf.\n## Lage\n${NAMES}\n## Geschichte\nDie Konstruktionen begannen nach langem Streit im Jahr 1911 und endeten zwei Jahre danach.`;
    const [first] = given([page('Aldorfer Turm', text, 'Aldorfer Turm Konstruktion')], 'q');
    expect(first.text).toContain('1911');
  });

  test('the page titled by the thing asked comes first, not another year of it', () => {
    const text = (y: number, who: string) => `The ${y} Marlow Lantern Cup was won by ${who}.`;
    const q = 'Who won the 1987 Marlow Lantern Cup?';
    const got = given(
      [
        page('1991 Marlow Lantern Cup', text(1991, 'Tarn'), 'Marlow Lantern Cup 1987 winner'),
        page('1987 Marlow Lantern Cup', text(1987, 'Holmby'), 'Marlow Lantern Cup 1987 winner'),
      ],
      q,
    );
    expect(got[0].title).toBe('1987 Marlow Lantern Cup');
  });

  test('a title written as in the question comes before the same words in another order', () => {
    const q = 'When was the Aldorf Boat House built?';
    const text = (y: number) =>
      `It was built in ${y} by the river, and is still used every summer.`;
    const pages = ['Boat House, Aldorf', 'Aldorf Boat House'].map((t, i) =>
      page(t, text(1850 + i), 'Aldorf Boat House built'),
    );
    expect(given(pages, q)[0].title).toBe('Aldorf Boat House');
    const hits = ['Boat House, Aldorf', 'Aldorf Boat House'].map((t) =>
      src(t, 'boat house aldorf'),
    );
    expect(rankCandidates(hits, q, 'Aldorf Boat House built')[0].title).toBe('Aldorf Boat House');
  });

  test("the year's own page stays before the page of the contest named in the question", () => {
    const q = "Who won this year's Aldorf Regatta?";
    const query = 'Aldorf Regatta 2026 winner';
    const pages = [
      page(
        'Aldorf Regatta',
        'The Aldorf Regatta is held every year. Ida Berg won it in 2024.',
        query,
      ),
      page('2026 Aldorf Regatta', 'The 2026 Aldorf Regatta was held in May. Jon Falk won.', query),
    ];
    expect(given(pages, q)[0].title).toBe('2026 Aldorf Regatta');
    const hits = pages.map((p) => src(p.source.title, 'aldorf regatta winner'));
    expect(rankCandidates(hits, q, query)[0].title).toBe('2026 Aldorf Regatta');
  });

  test('the fact box is given for the first page alone, and all stays within the room', () => {
    const long = `The Aldorf Tower is a tower.\n${NAMES}`;
    const got = given(
      [
        page('Aldorf Tower', long, 'Aldorf Tower height', ['height: 91 m', 'owner: the town']),
        page('Aldorf', long, 'Aldorf Tower height', ['population: 12']),
      ],
      'How tall is the Aldorf Tower?',
      900,
    );
    expect(got[0].text).toContain('height: 91 m');
    expect(got.map((g) => g.text).join(' ')).not.toContain('population');
    expect(got.reduce((n, g) => n + g.text.length, 0)).toBeLessThanOrEqual(920);
  });

  test('a fact row that only repeats the name gives way to one that says something', () => {
    const facts = [
      'caption: The Aldorf Tower seen from the south side of the river in the early morning',
      ...Array.from({ length: 12 }, (_, i) => `detail ${i}: some words of no use to anyone here`),
      'storeys: 14',
    ];
    const text = 'The Aldorf Tower is a tower.';
    const [first] = given(
      [page('Aldorf Tower', text, 'Aldorf Tower storeys', facts)],
      'How many storeys has the Aldorf Tower?',
    );
    expect(first.text).toContain('storeys: 14');
    expect(first.text).not.toContain('caption');
  });

  test('a page that could not be read keeps its snippet', () => {
    expect(given([page('Aldorf Tower', '', 'Aldorf Tower')], 'q')[0].text).toBe('snippet');
  });
});

describe('the box of facts at the top of an article', () => {
  const json = (content: string) => ({
    query: { pages: [{ revisions: [{ slots: { main: { content } } }] }] },
  });

  test('links, templates, notes and pictures are read or left out', () => {
    const rows = articleFacts(
      json(
        '{{Short description|A tower}}\n{{Infobox tower\n| image = Tower.jpg\n' +
          '| start_date = {{start date|1911|05|02|df=y}}\n' +
          '| architect = [[Ida Rohn (architect)|Ida Rohn]]<ref>{{cite web|title=x}}</ref>\n' +
          '| height = {{cvt|91|m}}\n| coordinates = {{coord|51.0125|1.5041}}\n' +
          '| champion = {{fb|TRN}}\n| owner =\n| site = https://example.org\n}}\nThe tower…',
      ),
    );
    expect(rows).toEqual(['start date: 1911 05 02', 'architect: Ida Rohn', 'height: 91 m']);
  });

  test('a figure keeps its own unit, not the ones it is also shown in', () => {
    const box =
      '{{Infobox|a={{cvt|829.8|m|ft|0}}|b={{convert|6|ft|2|in}}|c={{start date|1911|5|2}}}}';
    expect(articleFacts(json(box))).toEqual(['a: 829.8 m', 'b: 6 ft 2 in', 'c: 1911 5 2']);
  });

  test('a citation in a footnote is no fact box', () => {
    const cite = '<ref>{{cite web|title=T|url=u|date=2001|page=4|access-date=2002}}</ref>';
    expect(articleFacts(json(`The Aldorf Tower is a tower.${cite}`))).toEqual([]);
  });

  test('no box, no page, or a source cut short: nothing', () => {
    expect(articleFacts(json('A page of plain words.'))).toEqual([]);
    expect(articleFacts(json('{{Infobox | a = 1 | b = 2'))).toEqual([]);
    expect(articleFacts(null)).toEqual([]);
  });

  test('it comes with the article in one request', () => {
    const u = new URL(wikipediaArticleFactsUrl('de', 'Aldorfer Turm'));
    expect(u.searchParams.getAll('prop')).toEqual(['extracts|revisions']);
    expect(u.searchParams.get('titles')).toBe('Aldorfer Turm');
  });
});

test('an empty section does not take the next heading into its own', () => {
  const t = cleanArticle('Open.\n\n== One ==\n\n=== Two ===\nText of two.');
  expect(t.split('\n')).toEqual(['Open.', '## One', '## Two', 'Text of two.']);
});

test('sentences end in scripts that put no space after them', () => {
  const s = '塔は町の北に建てられた大きな建物である。'.repeat(40);
  expect(passagesOf(s).length).toBeGreaterThan(1);
});

test('a search with no page of the thing named is made again with any of its words', () => {
  expect(titledIn([src('Kleiner Dom')], 'Wann wurde der Aldorfer Dom gebaut?', '')).toBe(false);
  expect(titledIn([src('Aldorfer Dom')], 'Wann wurde der Aldorfer Dom gebaut?', '')).toBe(true);
  expect(anyWordQuery('Aldorfer Dom Baujahr')).toBe('Aldorfer OR Dom OR Baujahr');
  expect(anyWordQuery('Aldorf')).toBeNull();
});
