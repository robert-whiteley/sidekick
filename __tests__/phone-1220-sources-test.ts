/**
 * Phone run 20 Dec (Pixel 5): open sources, news, reply language and the assist mic, as classes.
 * The sentences here are made up for these tests, in several languages.
 */
import { typedProductCode } from '@/engine/typed-code';
import { detectLanguage } from '@/engine/language-logic';
import { languageLine, questionLanguage } from '@/engine/written-language';
import {
  ENTRY_SILENT_CHECK_MS,
  ENTRY_SILENT_READINGS,
  micSilenced,
  whenInFront,
} from '@/features/ask/entry-listen-logic';
import { askWithLookup, type LookupDeps } from '@/web/lookup';
import {
  citesSources,
  headlineList,
  NEWS_FROM_SOURCES,
  withoutControlWords,
  type WebSource,
} from '@/web/lookup-logic';
import { fdaTerms, parseReference, recallSource, referenceUrls } from '@/web/reference-logic';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn(() => ({})) }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
  undoLastTurn: jest.fn(),
}));

const stats = { totalMs: 1, ttftMs: 1 };
const now = new Date('2026-12-20T09:00:00Z');
const src = (title: string, text: string, extra: Partial<WebSource> = {}): WebSource => ({
  name: 'Example',
  title,
  url: `https://news.example.org/${encodeURIComponent(title)}`,
  text,
  ...extra,
});
const deps = (found: WebSource[], over: Partial<LookupDeps> = {}): LookupDeps => ({
  enabled: () => true,
  searxUrl: () => '',
  feeds: () => [],
  knownNames: async () => [],
  online: async () => true,
  search: jest.fn(async () => found),
  writeQuery: async () => ({ query: 'some words' }),
  now: () => now,
  undoLast: jest.fn(),
  ...over,
});
/** A model that writes [texts] in turn (the last one again after that), streaming each. */
const replies = (...texts: string[]) => {
  let i = 0;
  return jest.fn(async (p: string, onText: (t: string) => void) => {
    const text = texts[Math.min(i++, texts.length - 1)];
    onText(text);
    return { text, stats, prompt: p };
  });
};
const build = (w: string) => `${w}Question: q`;

describe('a request word for the app is never the answer (LOOKUP, SEARCH)', () => {
  test('cut wherever it is, and a tail that could still become one is held', () => {
    expect(withoutControlWords('LOOKUP')).toBe('');
    expect(withoutControlWords('  LOOKUP.')).toBe('');
    expect(withoutControlWords('Take it with food [1]. LOOKUP')).toBe('Take it with food [1].');
    expect(withoutControlWords('Two tablets at most [2]. SEARCH dose')).toBe(
      'Two tablets at most [2].',
    );
    expect(withoutControlWords('Here it is. LOOK')).toBe('Here it is.');
    // Ordinary words in capitals stay.
    expect(withoutControlWords('Keep it AWAY from children.')).toBe('Keep it AWAY from children.');
  });

  test('after a lookup the model writes only the word: asked again, never shown', async () => {
    const shown: string[] = [];
    const ask = replies('LOOKUP', 'Up to four doses a day [1].');
    const d = deps([src('Label', 'Directions: up to four doses a day.')]);
    const r = await askWithLookup(
      'q',
      false,
      build,
      ask,
      (t) => shown.push(t),
      d,
      undefined,
      undefined,
      {
        force: true,
        product: true,
      },
    );
    expect(r.text).toBe('Up to four doses a day [1].');
    expect(shown.join(' ')).not.toMatch(/LOOKUP/);
    expect(d.undoLast).toHaveBeenCalledTimes(1);
  });

  test('written twice: the answer is empty (the app asks once more), the word is never shown', async () => {
    const shown: string[] = [];
    const ask = replies('LOOKUP');
    const r = await askWithLookup(
      'q',
      false,
      build,
      ask,
      (t) => shown.push(t),
      deps([src('Label', 'Directions.')]),
      undefined,
      undefined,
      { force: true },
    );
    expect(r.text).toBe('');
    expect(shown.join(' ')).not.toMatch(/LOOKUP/);
  });

  test('with Online lookup off and nothing on the phone: the bare word is not the answer either', async () => {
    const ask = replies('LOOKUP');
    const shown: string[] = [];
    const r = await askWithLookup(
      'q',
      false,
      build,
      ask,
      (t) => shown.push(t),
      deps([], { enabled: () => false }),
      undefined,
      undefined,
      { force: true },
    );
    expect(r.text).not.toMatch(/LOOKUP/);
    expect(shown.join(' ')).not.toMatch(/LOOKUP/);
  });
});

describe('news found is the answer: never "no access" beside the sources', () => {
  const news = [
    src('Storm closes mountain passes', 'Storm closes mountain passes', { domain: 'a.example' }),
    src('Elections called for spring', 'Elections called for spring', { domain: 'b.example' }),
  ];

  test('citations are what shows the sources were used', () => {
    expect(citesSources('Passes are closed [1].', 2)).toBe(true);
    expect(citesSources('Two stories [1, 2].', 2)).toBe(true);
    expect(citesSources('Nothing cited.', 2)).toBe(false);
    expect(citesSources('Out of range [5].', 2)).toBe(false);
  });

  test('answered without them: asked again with the news named as found', async () => {
    const ask = replies('I cannot follow events as they happen.', 'A storm closed passes [1].');
    const d = deps(news);
    const r = await askWithLookup('q', false, build, ask, () => {}, d, undefined, undefined, {
      force: true,
      news: true,
    });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(String(ask.mock.calls[1][0])).toContain(NEWS_FROM_SOURCES);
    expect(r.text).toBe('A storm closed passes [1].');
    expect(d.undoLast).toHaveBeenCalledTimes(1);
  });

  test('the news with no topic, still without them: the headlines found are the answer', async () => {
    const shown: string[] = [];
    const ask = replies('Je ne peux pas suivre l’actualité.');
    const r = await askWithLookup(
      'q',
      false,
      build,
      ask,
      (t) => shown.push(t),
      deps(news, { writeQuery: async () => ({ query: 'news today', news: true }) }),
      undefined,
      undefined,
      { force: true, news: true },
    );
    expect(r.text).toBe(headlineList(r.web));
    expect(r.text).toBe('- Storm closes mountain passes [1]\n- Elections called for spring [2]');
    expect(shown[shown.length - 1]).toBe(r.text);
  });

  test('news about a topic, still without them: the second answer stands, no list in its place', async () => {
    const ask = replies('Keine Angabe.', 'Die Pässe sind wegen Sturm gesperrt.');
    const r = await askWithLookup(
      'q',
      false,
      build,
      ask,
      () => {},
      deps(news, { writeQuery: async () => ({ query: 'mountain passes storm', news: true }) }),
      undefined,
      undefined,
      { force: true, news: true },
    );
    expect(ask).toHaveBeenCalledTimes(2);
    expect(r.text).toBe('Die Pässe sind wegen Sturm gesperrt.');
  });

  test('an answer that is not news is left as written', async () => {
    const ask = replies('It is a town in the hills.');
    const r = await askWithLookup(
      'q',
      false,
      build,
      ask,
      () => {},
      deps(news),
      undefined,
      undefined,
      {
        force: true,
      },
    );
    expect(ask).toHaveBeenCalledTimes(1);
    expect(r.text).toBe('It is a town in the hills.');
  });
});

describe('a typed product code is looked up, whatever the sorter made of it', () => {
  // A valid EAN-13 (its check digit fits) and the same number with a wrong last digit.
  const code = '4006381333931';
  const bad = '4006381333932';
  test('a plain answer, a look at the camera or a scan becomes a product lookup', () => {
    const want = { kind: 'lookup', product: true };
    expect(typedProductCode({ kind: 'answer' }, `Was ist ${code}?`)).toEqual(want);
    expect(typedProductCode({ kind: 'answer' }, code)).toEqual(want);
    expect(typedProductCode({ kind: 'do', tool: 'look_now' }, `¿Qué es ${code}?`)).toEqual(want);
    expect(typedProductCode({ kind: 'do', tool: 'scan' }, `code ${code}`)).toEqual(want);
    expect(typedProductCode({ kind: 'lookup' }, `${code} ?`)).toEqual(want);
  });
  test('left as sorted: no valid code, a photo sent, an action, news, a request it cannot do', () => {
    expect(typedProductCode({ kind: 'answer' }, `Was ist ${bad}?`)).toEqual({ kind: 'answer' });
    expect(typedProductCode({ kind: 'answer' }, code, true)).toEqual({ kind: 'answer' });
    const msg = { kind: 'do' as const, tool: 'message' };
    expect(typedProductCode(msg, `send ${code}`)).toBe(msg);
    const news = { kind: 'lookup' as const, news: true };
    expect(typedProductCode(news, code)).toBe(news);
    const cannot = { kind: 'answer' as const, cannot: 'no' };
    expect(typedProductCode(cannot, code)).toBe(cannot);
  });
});

describe('openFDA is searched word by word, and the best match is kept', () => {
  const label = (brand: string, generic: string, set: string) => ({
    set_id: set,
    openfda: { brand_name: [brand], generic_name: [generic] },
    dosage_and_administration: ['Directions take 1 tablet every 8 hours with water'],
    adverse_reactions: ['Adverse reactions nausea and headache may occur'],
  });
  test('the words: no numbers, no punctuation, at most four', () => {
    expect(fdaTerms('naproxen 2026 adults')).toEqual(['naproxen', 'adults']);
    expect(fdaTerms('almond milk, unsweetened')).toEqual(['almond', 'milk', 'unsweetened']);
    expect(fdaTerms('a b c d e f')).toEqual([]);
  });
  test('an extra word no name holds does not empty the search (any word, by relevance)', () => {
    const [labelUrl] = referenceUrls({ kind: 'drug', words: 'naproxen adults' });
    expect(labelUrl).toContain('openfda.brand_name:naproxen+openfda.brand_name:adults');
    expect(labelUrl).toContain('openfda.generic_name:naproxen');
    expect(labelUrl).not.toContain('%22');
    const recalls = referenceUrls({ kind: 'recall', words: 'almond milk 2025' });
    expect(recalls[0]).toContain('product_description:almond+product_description:milk');
    expect(recalls[0]).not.toContain('2025');
    expect(recalls[0]).not.toContain('sort=');
  });
  test('of several labels, the one naming the medicine; none when no name holds a word', () => {
    const a = label('Sleep Aid', 'DIPHENHYDRAMINE', '11111111-2222-3333-4444-555555555555');
    const b = label('Aleve', 'NAPROXEN SODIUM', '66666666-7777-8888-9999-000000000000');
    const [s] = parseReference({ kind: 'drug', words: 'naproxen adults' }, [{ results: [a, b] }]);
    expect(s.title).toBe('Aleve (naproxen sodium): US drug label');
    expect(s.text).toContain('Side effects: nausea and headache');
    expect(parseReference({ kind: 'drug', words: 'melatonin' }, [{ results: [a, b] }])).toEqual([]);
  });
  test('recalls: only the reports that name the most of the words, newest first', () => {
    const row = (product: string, date: string) => ({
      product_description: product,
      reason_for_recall: 'Undeclared allergen',
      recall_initiation_date: date,
      recalling_firm: 'Firm',
    });
    const rows = [
      row('Oat milk 1 L', '20250301'),
      row('Almond milk unsweetened 1 L', '20240110'),
      row('Almond Milk vanilla', '20250505'),
    ];
    const s = recallSource(rows, 'almond milk')!;
    expect(s.text).toContain('Almond Milk vanilla');
    expect(s.text).toContain('Almond milk unsweetened');
    expect(s.text).not.toContain('Oat milk');
    expect(s.text.indexOf('2025-05-05')).toBeLessThan(s.text.indexOf('2024-01-10'));
    // Only one of two words named: not this product.
    expect(recallSource([row('Oat milk 1 L', '20250301')], 'almond milk')).toBeNull();
  });
});

describe('the reply language: unsure on short text means the app language, not a guess', () => {
  test('short questions with numbers and words several languages share stay unnamed', () => {
    for (const q of ['Is 64 a cube?', 'Is 7 a prime?', 'Is it 5 km?', 'Was 1066 a battle year?']) {
      expect(questionLanguage(q)).toBeNull();
      expect(languageLine(q)).toBe('');
      expect(detectLanguage(q).code).toBe('en');
    }
  });
  test('a language with its own signs is still named, short or not', () => {
    expect(questionLanguage('Ist 64 eine Kubikzahl?')).toBe('German');
    expect(questionLanguage('Est-ce que 64 est un cube ?')).toBe('French');
    expect(questionLanguage('¿Es 64 un número cúbico?')).toBe('Spanish');
    expect(questionLanguage('Il numero 64 è un cubo?')).toBe('Italian');
    expect(questionLanguage('Czy 64 to sześcian?')).toBe('Polish');
    expect(questionLanguage('64 は立方数ですか?')).toBe('Japanese');
  });
});

describe('the assist mic: silenced audio is reopened, and it opens once the app is in front', () => {
  const quiet = Array<number>(ENTRY_SILENT_READINGS).fill(0);
  test('only zeros for the watched stretch: silenced', () => {
    expect(micSilenced(quiet, ENTRY_SILENT_CHECK_MS)).toBe(true);
    expect(micSilenced(quiet, ENTRY_SILENT_CHECK_MS - 1)).toBe(false);
    expect(micSilenced(quiet.slice(1), ENTRY_SILENT_CHECK_MS)).toBe(false);
    // A quiet room still has some noise: not silenced.
    expect(micSilenced([...quiet.slice(1), 0.004], ENTRY_SILENT_CHECK_MS)).toBe(false);
  });
  test('waits for the foreground, or gives up after the limit', async () => {
    jest.useFakeTimers();
    try {
      let state = 'background';
      let listener: ((s: string) => void) | null = null;
      const removed = jest.fn();
      const on = (cb: (s: string) => void) => {
        listener = cb;
        return { remove: removed };
      };
      let done = false;
      void whenInFront(() => state, on, 3000).then(() => (done = true));
      await Promise.resolve();
      expect(done).toBe(false);
      state = 'active';
      listener!('active');
      await Promise.resolve();
      await Promise.resolve();
      expect(done).toBe(true);
      expect(removed).toHaveBeenCalled();
      let late = false;
      void whenInFront(() => 'background', on, 3000).then(() => (late = true));
      jest.advanceTimersByTime(3000);
      await Promise.resolve();
      await Promise.resolve();
      expect(late).toBe(true);
      await expect(whenInFront(() => 'active', on)).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
