import { pickSentences, sentencesOf } from '@/web/answer-passages';
import type { ReadPage } from '@/web/research-logic';

const page = (title: string, text: string, query = 'q', snippet = ''): ReadPage => ({
  source: { name: 'Wikipedia', title, url: `https://example.org/${title}`, text: snippet },
  query,
  text,
});

describe('sentencesOf', () => {
  test('a decimal point, an initial and a short piece are not ends; headings are kept', () => {
    const s = sentencesOf(
      'The Orrin valley lies 1.75 km below the ridge of Talme. It was first mapped by J. Karvonen in 1902 on foot.\n## Climate\nWinters there last about seven months.',
    );
    expect(s.map((x) => x.text)).toEqual([
      'The Orrin valley lies 1.75 km below the ridge of Talme.',
      'It was first mapped by J. Karvonen in 1902 on foot.',
      'Winters there last about seven months.',
    ]);
    expect(s[2].heading).toBe('Climate');
  });
  test('a full-width stop ends a sentence without a space', () => {
    const a = 'オリン谷はタルメの尾根の下にある深くて長い谷であり、冬が長いことで知られている。';
    expect(sentencesOf(a + a)).toHaveLength(2);
  });
});

describe('pickSentences', () => {
  const lines = [
    'Tarns of the Orrin valley are fed by snow from the ridge.',
    'The average width of a tarn in the Orrin valley is 90 m, and the average tarn in the valley is shallow.',
    'Tarns in the Orrin valley freeze by October in most years.',
    'The widest tarn is Sul, at 640 m from shore to shore.',
    'Walkers visit the Orrin valley tarns in July.',
  ];
  test('the sentence with the measure asked for is kept, though others repeat the topic more', () => {
    const p = pickSentences(
      [page('Orrin valley tarns', lines.join(' '))],
      'Which tarn in the Orrin valley is the widest?',
      130,
    );
    expect(p[0].passages.join(' ')).toContain('Sul, at 640 m');
  });
  test('stays within the room, keeps the page order, says a heading once', () => {
    const text = `Orrin is a valley of many tarns.\n## Tarns\n${lines.join(' ')}`;
    const p = pickSentences([page('Orrin', text)], 'widest tarn Orrin valley', 400);
    const all = p.flatMap((x) => x.passages);
    expect(all.join(' ').replace(/\(Tarns\) /g, '').length).toBeLessThanOrEqual(400);
    expect(all.filter((x) => x.startsWith('(Tarns)')).length).toBeLessThanOrEqual(1);
    const at = all.map((x) => text.indexOf(x.replace('(Tarns) ', '')));
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  test('a page that could not be read keeps its snippet; nothing at all gives nothing', () => {
    const p = pickSentences([page('Sul', '', 'widest tarn', 'Sul is a tarn.')], 'widest tarn', 500);
    expect(p[0].passages).toEqual(['Sul is a tarn.']);
    expect(pickSentences([page('Sul', '')], 'widest tarn', 500)).toEqual([]);
  });
});

test('a question in another language than the pages: the search words choose the page', () => {
  const p = pickSentences(
    [
      page('Harbours of Quill', 'The largest harbour of Quill is Norr. It has nine piers in all.', 'largest harbour Quill'), // prettier-ignore
      page('Quill', 'Quill is a county on the coast. Its people fish for herring.', 'largest harbour Quill'), // prettier-ignore
    ],
    'Welcher Hafen in der Grafschaft ist am größten?',
    600,
  );
  expect(p[0].source.title).toBe('Harbours of Quill');
  expect(p[0].passages.join(' ')).toContain('is Norr');
});
