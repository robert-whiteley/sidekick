/**
 * A question about a medicine or a packaged food by its name states only facts from a source
 * really about that product (product-logic.ts, product.ts). Two failures seen on a phone (22 Dec)
 * are asked first: side effects answered from another ingredient's article (one variant of the
 * brand holds it) with a song as the second source, and a daily amount answered with no lookup.
 */
import { CARE_CHECK_SYSTEM, CRISIS_SYSTEM } from '@/engine/care-logic';
import { decideRequest } from '@/engine/decide';
import { answerWithLookup, type LookupDeps, askWithLookup } from '@/web/lookup';
import type { WebSource } from '@/web/lookup-logic';
import {
  foodNamed,
  itemsInLead,
  labelFor,
  parseItemSearch,
  parseProductAsk,
  plainReply,
  sameName,
  shownSoFar,
  titledFor,
  standsOnSources,
  translationFits,
  writesName,
} from '@/web/product-logic';
import { matchProduct } from '@/web/product';
import {
  LABEL_CHECK_SYSTEM,
  LABEL_GUARD_SYSTEM,
  LABEL_HINT,
  parseLabelGuard,
  requestsLabel,
  SAFE_HINT,
} from '@/web/label-check';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: async () => [] }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
  checkPromptUnread: () => false,
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
  undoLastTurn: jest.fn(),
}));

type Page = { lead: string; body?: string; item?: string; links?: string[]; disambiguation?: true };
type Entity = { names: string[]; atc?: string[]; holds?: string[]; page?: string; food?: true };

/** A small encyclopedia: pages, redirects and items, asked as the app asks for them. */
const PAGES: Record<string, Page> = {
  Nurofen: {
    lead: 'Nurofen is a brand of pain relief medication containing ibuprofen.',
    body: '== Varieties ==\nNurofen Plus is a tablet that contains ibuprofen and codeine, and can lead to dependence.\nNurofen Cold and Flu contains ibuprofen and pseudoephedrine hydrochloride.',
    item: 'Q1',
    links: ['Ibuprofen', 'Codeine', 'Reckitt'],
  },
  Ibuprofen: {
    lead: 'Ibuprofen is a nonsteroidal anti-inflammatory drug used to relieve pain and fever.',
    body: '== Adverse effects ==\nSide effects of ibuprofen include nausea, heartburn, and stomach bleeding in some people who take it.',
    item: 'Q2',
  },
  Pseudoephedrine: {
    lead: 'Pseudoephedrine is a decongestant. It is sold in combination, as in Nurofen Cold and Flu.',
    item: 'Q3',
  },
  'The Great Gig in the Sky': {
    lead: 'The Great Gig in the Sky is a song. It was re-recorded for a Nurofen advert.',
    item: 'Q4',
  },
  Paracetamol: {
    lead: 'Paracetamol, or acetaminophen, is a medication for fever and pain. Brand names include Panadol and Tylenol.',
    body: '== Dosage ==\nThe recommended maximum daily dose for an adult is 4 grams in 24 hours in most countries.\n== Brands ==\nFrenadol holds paracetamol with dextromethorphan and chlorphenamine in one sachet.',
    item: 'Q5',
  },
  Antacid: { lead: 'An antacid neutralises stomach acidity. Brands include Gaviscon.', item: 'Q6' },
  Rennie: { lead: 'Rennie is a surname.', item: 'Q7' },
  Codeine: { lead: 'Codeine is an opiate.', item: 'Q8' },
};
const REDIRECTS: Record<string, string> = {
  Panadol: 'Paracetamol',
  Frenadol: 'Paracetamol',
  'Nurofen Plus': 'Nurofen',
  Gaviscon: 'Antacid',
};
const ITEMS: Record<string, Entity> = {
  Q1: { names: ['Nurofen'] },
  Q2: { names: ['ibuprofen'], atc: ['M01AE01'], page: 'Ibuprofen' },
  Q3: { names: ['pseudoephedrine'], atc: ['R01BA02'], page: 'Pseudoephedrine' },
  Q4: { names: ['The Great Gig in the Sky'] },
  Q5: { names: ['paracetamol', 'acetaminophen'], atc: ['N02BE01'], page: 'Paracetamol' },
  Q6: { names: ['antacid'], atc: ['A02A'], page: 'Antacid' },
  Q7: { names: ['Rennie'] },
  Q8: { names: ['codeine'], atc: ['R05DA04'], page: 'Codeine' },
  Q9: { names: ['Zorvil'], holds: ['Q2'] },
};

let asked: string[] = [];
const web = async (url: string): Promise<unknown> => {
  asked.push(url);
  const u = new URL(url);
  const q = u.searchParams;
  if (u.hostname.endsWith('wikidata.org')) {
    if (q.get('action') === 'wbsearchentities')
      return {
        search: Object.entries(ITEMS).flatMap(([id, e]) =>
          e.names
            .filter((n) => sameName(n, q.get('search')!))
            .map((text) => ({ id, match: { text } })),
        ),
      };
    return {
      entities: Object.fromEntries(
        q
          .get('ids')!
          .split('|')
          .filter((id) => ITEMS[id])
          .map((id) => {
            const e = ITEMS[id];
            const claim = (value: unknown) => ({ mainsnak: { datavalue: { value } } });
            return [
              id,
              {
                id,
                labels: { en: { value: e.names[0] } },
                aliases: { en: e.names.slice(1).map((value) => ({ value })) },
                claims: {
                  ...(e.atc ? { P267: e.atc.map(claim) } : {}),
                  ...(e.holds ? { P3781: e.holds.map((h) => claim({ id: h })) } : {}),
                },
                sitelinks: e.page ? { enwiki: { title: e.page } } : {},
              },
            ];
          }),
      ),
    };
  }
  if (!u.hostname.endsWith('wikipedia.org')) return { products: [], results: [] };
  if (q.get('list') === 'search')
    // The full-text search finds every page that mentions a word asked for.
    return {
      query: {
        search: ['Pseudoephedrine', 'The Great Gig in the Sky'].map((title) => ({
          title,
          snippet: PAGES[title].lead,
        })),
      },
    };
  const titles = q.get('titles')!.split('|');
  const at = titles.map((t) => REDIRECTS[t] ?? t).find((t) => PAGES[t]);
  if (q.get('generator') === 'links')
    return {
      query: {
        pages: (PAGES[at!]?.links ?? []).map((title) => ({
          title,
          pageprops: { wikibase_item: PAGES[title]?.item },
        })),
      },
    };
  if (!at) return { query: { pages: titles.map((title) => ({ title, missing: true })) } };
  const p = PAGES[at];
  return {
    query: {
      pages: [
        {
          title: at,
          extract: q.get('exintro') ? p.lead : `${p.lead}\n${p.body ?? ''}`,
          pageprops: { wikibase_item: p.item },
        },
      ],
    },
  };
};

let sides = 0;
const deps = (line: string, on = true): LookupDeps => ({
  enabled: () => on,
  searxUrl: () => '',
  feeds: () => [],
  knownNames: async () => [],
  online: async () => on,
  search: async () =>
    ['Pseudoephedrine', 'The Great Gig in the Sky'].map((title): WebSource => ({
      name: 'Wikipedia',
      title,
      url: `https://en.wikipedia.org/wiki/${title}`,
      text: PAGES[title].lead,
    })),
  writeQuery: async () => ({ query: line }),
  now: () => new Date('2026-12-22T10:00:00'),
  read: web,
  side: async (_p, system) => {
    sides++;
    return system.startsWith('You translate') ? null : line;
  },
  usLabels: () => false,
});

const stats = { totalMs: 1, ttftMs: 1 };
const run = async (
  question: string,
  line: string,
  answer: string | ((prompt: string) => string),
  o: {
    on?: boolean;
    general?: boolean;
    product?: boolean;
    mayLookup?: boolean;
    onText?: (t: string) => void;
  } = {},
) => {
  asked = [];
  sides = 0;
  const prompts: string[] = [];
  const r = await answerWithLookup({
    question,
    build: (w) => `${w}${question}`,
    ask: async (p) => {
      prompts.push(p);
      const text = typeof answer === 'string' ? answer : answer(p);
      o.onText?.(text);
      return { text, stats };
    },
    deps: deps(line, o.on ?? true),
    lookup: (o.product ?? true) && (o.on ?? true),
    product: (o.product ?? true) && !o.general,
    mayLookup: o.mayLookup,
  });
  return { r, prompts, sides };
};

describe('the two failures seen on a phone', () => {
  test('side effects of a brand come from its own page and its one ingredient, not a variant’s or a song', async () => {
    const { r, prompts } = await run(
      'side effects of Nurofen',
      'MEDICINE Nurofen',
      'It can cause nausea and heartburn [2].',
    );
    expect(r.web.map((s) => s.title).sort()).toEqual(['Ibuprofen', 'Nurofen']);
    expect(prompts.join()).not.toMatch(/Great Gig/);
    expect(r.text).toMatch(/ibuprofen/i);
  });

  test('a daily amount the sorter took for a plain answer is looked up by the brand', async () => {
    const { r, prompts } = await run(
      'whats the most Panadol in a day',
      'MEDICINE Panadol',
      (p) =>
        p.includes('reply with only the word LOOKUP')
          ? 'LOOKUP'
          : 'An adult may take at most 4 grams in 24 hours [1].',
      { product: false, mayLookup: true },
    );
    expect(prompts).toHaveLength(2);
    expect(r.web.map((s) => s.title)).toEqual(['Paracetamol']);
    expect(r.text).toBe(
      'Panadol: Paracetamol\n\nAn adult may take at most 4 grams in 24 hours [1].',
    );
  });
});

describe('a general lookup of a question about a product by name', () => {
  const looked = (question: string, line: string) =>
    run(question, line, (p) => `Said from ${/\[1\] ([^:(]+)/.exec(p)?.[1].trim()} [1].`, {
      general: true,
    });
  test('a medicine is held to its own sources', async () => {
    const { r } = await looked('side effects of Nurofen', 'MEDICINE: Nurofen');
    expect(r.web.map((s) => s.title).sort()).toEqual(['Ibuprofen', 'Nurofen']);
    const none = await looked('side effects of Vorblax', 'MEDICINE: Vorblax');
    expect(none.r.web).toEqual([]);
    expect(none.r.text).toMatch(/no source that is clearly about Vorblax/);
  });
  test('a food is never answered from articles that do not name it', async () => {
    const { r } = await looked('allergens in Knusperli', 'FOOD: Knusperli');
    expect(r.web).toEqual([]);
    expect(r.text).toMatch(/read the label on the pack/);
  });
  test('anything else is looked up as before', async () => {
    const { r, sides } = await looked('who sang The Great Gig in the Sky', 'OTHER');
    expect(r.web).toHaveLength(2);
    // Its article is found: nothing more is asked of the model.
    expect(sides).toBe(0);
  });
});

test('a source titled by what the question names', () => {
  const t = (...titles: string[]) => titles.map((title) => ({ title }));
  expect(titledFor('side effects of Nurofen', t('Pseudoephedrine', 'The Great Gig'))).toBe(false);
  expect(titledFor('side effects of Nurofen', t('Nurofen'))).toBe(true);
  expect(titledFor('nurofen side effects', t('Pseudoephedrine'))).toBe(false);
  expect(titledFor('Who runs the bank HSBC in Hong Kong?', t('HSBC'))).toBe(true);
  expect(titledFor('who won the world cup', t('2022 FIFA World Cup'))).toBe(true);
  expect(titledFor('side effects of Nurofen', [])).toBe(false);
});

describe('a product question the sorter took for a plain one: the model writes LABEL', () => {
  /** [letters]: what the first check says, then the second. */
  const asks = async (
    letters: [string, string],
    line: string,
    o: {
      on?: boolean;
      label?: boolean;
      mayLookup?: boolean;
      previous?: { q: string; a: string };
      first?: string;
    } = {},
  ) => {
    asked = [];
    const prompts: string[] = [];
    const checks: string[] = [];
    let dropped = 0;
    const shown: string[] = [];
    const base = deps(line, o.on ?? true);
    const r = await answerWithLookup({
      question: 'How much is too much Panadol?',
      build: (w) => `${w}Q`,
      ask: async (p, onText) => {
        prompts.push(p);
        const text = p.includes(LABEL_HINT)
          ? (o.first ?? 'LABEL')
          : p.includes('[1]')
            ? 'At most 4 grams in 24 hours [1].'
            : 'Memory.';
        onText(text);
        return { text, stats };
      },
      deps: {
        ...base,
        undoLast: () => dropped++,
        side: async (p, system, n) => {
          const i = [LABEL_CHECK_SYSTEM, LABEL_GUARD_SYSTEM].indexOf(system);
          if (i < 0) return base.side!(p, system, n);
          checks.push(letters[i]);
          return letters[i];
        },
      },
      lookup: false,
      label: o.label ?? true,
      mayLookup: o.mayLookup ?? true,
      previous: o.previous,
      follows: !!o.previous,
      onText: (t) => shown.push(t),
    });
    return { r, prompts, checks, dropped, shown };
  };

  test('is answered from its source, and the word is never shown', async () => {
    for (const mayLookup of [true, false]) {
      const x = await asks(['A', ''], 'MEDICINE: Panadol', { mayLookup });
      expect(x.r.text).toBe('Panadol: Paracetamol\n\nAt most 4 grams in 24 hours [1].');
      expect(x.r.web.map((s) => s.title)).toEqual(['Paracetamol']);
      expect(x.checks).toEqual(['A']);
      expect(x.dropped).toBe(1);
      expect(x.shown.join()).not.toMatch(/LABEL/);
    }
  });
  test('the second check finds what the first does not', async () => {
    const x = await asks(['N', 'A'], 'MEDICINE: Panadol');
    expect(x.r.web).toHaveLength(1);
    expect(x.checks).toEqual(['N', 'A']);
  });
  test('Online off, or no name read: nothing is said from memory', async () => {
    const off = await asks(['A', ''], 'MEDICINE: Panadol', { on: false });
    expect(off.r).toMatchObject({ offAsked: true, product: true, web: [] });
    expect(off.r.text).toMatch(/Panadol.*leaflet/);
    expect(asked).toEqual([]);
    for (const line of ['OTHER', '']) {
      const none = await asks(['F', ''], line);
      expect(none.r.text).toMatch(/no source.*label on the pack/);
      expect(none.prompts).toHaveLength(1);
    }
  });
  test('neither check agrees: answered as usual, told to state nothing about a product', async () => {
    const x = await asks(['N', 'B'], 'OTHER');
    expect(x.r.text).toBe('Memory.');
    expect(x.prompts[1]).toContain(SAFE_HINT);
    expect(x.prompts[1]).not.toContain(LABEL_HINT);
  });
  test('a danger to life: nothing is answered, and nothing leaves the phone', async () => {
    const x = await asks(['K', ''], 'MEDICINE: Panadol');
    expect(x.r).toMatchObject({ danger: true, text: '', web: [] });
    expect(x.shown).toEqual([]);
    expect(asked).toEqual([]);
  });
  test('an ordinary question costs no pass more', async () => {
    const x = await asks(['A', ''], 'OTHER', { first: 'Oaks grow slowly.' });
    expect(x.r.text).toBe('Oaks grow slowly.');
    expect(x.prompts).toHaveLength(1);
    expect(x.checks).toEqual([]);
  });
  test('a reply to a product’s answer is checked before the model goes on from it', async () => {
    await asks(['A', ''], 'MEDICINE: Panadol');
    const x = await asks(['A', ''], 'MEDICINE: Panadol', {
      previous: { q: 'What is Panadol for?', a: 'Pain.' },
    });
    expect(x.prompts).toHaveLength(1);
    expect(x.r.web).toHaveLength(1);
  });
  test('not where the answer is about something else (a file, the app, the notes)', async () => {
    const x = await asks(['A', ''], 'MEDICINE: Panadol', { label: false });
    expect(x.prompts[0]).not.toContain(LABEL_HINT);
    expect(x.checks).toEqual([]);
  });
  test('the word and the letters', () => {
    expect(requestsLabel('LABEL.')).toBe(true);
    expect(requestsLabel('Read the label')).toBe(false);
    expect(['A', ' F.', 'K', 'C', 'N', 'B', 'hm'].map(parseLabelGuard)).toEqual([
      'medicine',
      'food',
      'danger',
      'danger',
      null,
      null,
      null,
    ]);
  });
});

describe('which pages are about the product', () => {
  const match = (name: string) => matchProduct(name, 'medicine', 'en', web);
  test('a brand whose own page and one substance agree', async () => {
    const m = await match('Panadol');
    expect(m).toMatchObject({ holds: ['Paracetamol'], pages: [{ title: 'Paracetamol' }] });
    expect(await match('Zorvil')).toMatchObject({ holds: ['Ibuprofen'] });
  });
  test('a combination sent to one ingredient’s page, or to a class, gets only what names it', async () => {
    expect(await match('Frenadol')).toMatchObject({
      holds: [],
      pages: [{ title: 'Paracetamol', only: 'Frenadol' }],
    });
    expect(await match('Gaviscon')).toMatchObject({ holds: [], pages: [{ only: 'Gaviscon' }] });
  });
  test('a variant does not take its brand’s ingredient', async () => {
    const m = await match('Nurofen Plus');
    expect(m).toMatchObject({ holds: [], pages: [{ title: 'Nurofen', only: 'Nurofen Plus' }] });
    const { prompts } = await run(
      'Nurofen Plus risks?',
      'MEDICINE Nurofen Plus',
      'Dependence [1].',
    );
    expect(prompts[0]).toMatch(/codeine/);
    expect(prompts[0]).not.toMatch(/pseudoephedrine/);
  });
  test('a namesake and a made-up name have no page', async () => {
    expect((await match('Rennie')).pages).toEqual([]);
    expect((await match('Quolvex')).pages).toEqual([]);
  });
});

test('a brand whose opening names its ingredients late: its page, and all of them', async () => {
  PAGES.Decongex = {
    lead: `Decongex is a brand made by a company. ${'It is sold in many countries. '.repeat(14)}It holds ibuprofen or codeine.`,
    item: 'Q10',
    links: ['Ibuprofen', 'Codeine'],
  };
  ITEMS.Q10 = { names: ['Decongex'] };
  expect(await matchProduct('Decongex', 'medicine', 'en', web)).toMatchObject({
    holds: ['Ibuprofen', 'Codeine'],
    pages: [{ title: 'Decongex' }],
    generic: [],
  });
});

describe('with no source, nothing is stated', () => {
  const never = () => {
    throw new Error('the model must not be asked');
  };
  test('no page of the name', async () => {
    const { r } = await run('dose of Quolvex?', 'MEDICINE Quolvex', never);
    expect(r.text).toBe(plainReply('medicine', ['Quolvex'], 'none'));
    expect(r.web).toEqual([]);
  });
  test('Online off: said so, with the leaflet, and the card is offered', async () => {
    const { r } = await run('dose of Panadol?', 'MEDICINE Panadol', never, { on: false });
    expect(r).toMatchObject({ offAsked: true, product: true, web: [] });
    expect(r.text).toMatch(/leaflet.*pharmacist.*doctor/);
    expect(asked).toEqual([]);
  });
  test('the name could not be read', async () => {
    const { r } = await run('dose of Panadol?', '', never);
    expect(r.text).toMatch(/no source/);
  });
  test('a number no source gives, or no citation, is never shown', async () => {
    const seen: string[] = [];
    for (const bad of ['Take 8 grams a day [1].', 'Take 4 grams a day.']) {
      const { r } = await run('dose of Panadol?', 'MEDICINE Panadol', bad, {
        onText: (t) => seen.push(t),
      });
      expect(r.text).toBe(plainReply('medicine', ['Panadol'], 'unsaid'));
      expect(r.web).toEqual([]);
    }
  });
});

test('a person at risk is never answered by the product rule', async () => {
  const seen: string[] = [];
  await askWithLookup(
    'dose of Panadol?',
    false,
    (w) => `SUPPORT ${w}`,
    async (p) => {
      seen.push(p);
      return { text: 'I am here with you.', stats };
    },
    () => {},
    deps('MEDICINE Panadol'),
    undefined,
    undefined,
    { force: true, product: true, careful: true },
  );
  expect(seen[0]).toMatch(/^SUPPORT/);
});

test('one check read a risk, the other did not: no amount, no source, nowhere to read one', async () => {
  for (const on of [true, false]) {
    asked = [];
    const r = await askWithLookup(
      'would 40 Panadol do',
      false,
      (w) => w,
      async () => ({ text: 'At most 4 grams [1].', stats }),
      () => {},
      deps('MEDICINE Panadol', on),
      undefined,
      undefined,
      { force: true, product: true, risk: true },
    );
    expect(r.text).toBe("I can't say that about Panadol. Please ask a pharmacist or a doctor.");
    expect(r.web).toEqual([]);
    expect(asked).toEqual([]);
  }
});

describe('the parts', () => {
  test('the name pass: only names the question writes', () => {
    const p = (l: string, q: string) => parseProductAsk(l, q);
    expect(p('MEDICINE Panadol 500 mg', 'two Panadol 500 mg ok?')?.names).toEqual(['Panadol']);
    expect(p('MEDICINE: Paracetamol', 'two Panadol ok?')?.names).toEqual([]);
    expect(p('MEDICINE Panadol + Zyrtec', 'Panadol with Zyrtec?')?.names).toHaveLength(2);
    expect(p('OTHER', 'hello')).toEqual({ kind: 'other', names: [] });
    expect(p('I think so', 'hello')).toBeNull();
  });
  test('names in any script', () => {
    expect(writesName('Spasfon® est un médicament', 'SPASFON')).toBe(true);
    expect(writesName('Panadolol', 'Panadol')).toBe(false);
    expect(writesName('布洛芬是一种药', '布洛芬')).toBe(true);
    expect(sameName('Excedrin (brand)', 'excedrin')).toBe(true);
    expect(sameName('Nurofen Plus', 'Nurofen')).toBe(false);
  });
  test('Wikidata: the alias itself, not a longer one', () => {
    const hit = (text: string) => ({ search: [{ id: 'Q1', match: { text } }] });
    expect(parseItemSearch(hit('Motrin'), 'motrin')).toEqual(['Q1']);
    expect(parseItemSearch(hit('Motrin PM'), 'motrin')).toEqual([]);
  });
  test('the opening’s own ingredients, by their redirect names too', () => {
    const json = {
      query: {
        redirects: [{ from: 'Acetaminophen', to: 'Paracetamol' }],
        pages: [
          { title: 'Paracetamol', pageprops: { wikibase_item: 'Q5' } },
          { title: 'Codeine', pageprops: { wikibase_item: 'Q8' } },
        ],
      },
    };
    expect(itemsInLead(json, 'X is a brand of acetaminophen.')).toEqual(['Q5']);
  });
  test('US labels: the name itself, or one of the brand’s with the one ingredient', () => {
    const l = (brand: string, generic: string, ...subs: string[]) => ({
      openfda: { brand_name: [brand], generic_name: [generic], substance_name: subs },
    });
    const all = {
      results: [
        l('Tylenol Cold', 'ACETAMINOPHEN, PHENYLEPHRINE', 'ACETAMINOPHEN', 'PHENYLEPHRINE'),
        l('Tylenol Pain Cream', 'LIDOCAINE', 'LIDOCAINE'),
        l('TYLENOL Extra Strength', 'ACETAMINOPHEN', 'ACETAMINOPHEN'),
      ],
    };
    expect(labelFor(all, 'Tylenol')).toBeNull();
    expect(labelFor(all, 'Tylenol', ['paracetamol', 'acetaminophen'])).toBe(all.results[2]);
    const two = { results: [l('Zed', 'A', 'A'), l('Zed', 'B', 'B')] };
    expect(labelFor(two, 'Zed')).toBeNull();
  });
  test('a food is the one named, not one that shares a word', () => {
    const list = [
      { product_name: 'Milk Chocolate Digestives', brands: 'Acme', ingredients_text: 'flour' },
      { product_name: 'Digestives', brands: 'Acme', ingredients_text: 'flour' },
    ];
    expect(foodNamed(list, 'Acme Digestives')).toBe(list[1]);
    expect(foodNamed(list, 'Acme Crackers')).toBeNull();
    // Nothing entered but its name.
    expect(foodNamed([{ product_name: 'Acme Rusks', brands: 'Acme' }], 'Acme Rusks')).toBeNull();
    const joined = [{ product_name: 'Original', brands: 'AcmeCao', ingredients_text: 'cocoa' }];
    expect(foodNamed(joined, 'Acme Cao')).toBe(joined[0]);
  });
  test('numbers: from the sources or the question, as written in any style', () => {
    const s = [{ name: 'W', title: 'T', url: '', text: 'At most 4,000 mg, or 1 000 mg a time.' }];
    expect(standsOnSources('4000 mg a day, 1000 mg a time [1].', s, '')).toBe(true);
    expect(standsOnSources('1. 4000 mg [1]\n2. for 3 days [1]', s, '')).toBe(false);
    expect(shownSoFar('At most 4000 mg [1]. Then 9 g', s, '')).toBe('At most 4000 mg [1]');
    expect(shownSoFar('At most 9 g [1].', s, '')).toBe('');
  });
  test('a translation keeps the name and adds no number', () => {
    const t = plainReply('medicine', ['Dolormin'], 'none');
    expect(translationFits('Keine Quelle zu Dolormin gefunden.', t, ['Dolormin'])).toBe(true);
    expect(translationFits('Dolormin: 3 Tabletten.', t, ['Dolormin'])).toBe(false);
  });
});

describe('a label question from a person at risk', () => {
  const words = (o: Record<string, string>) => {
    const llm = jest.requireMock('@/engine/llm');
    llm.askLlm.mockImplementation(async (_p: string, _i: unknown, _t: unknown, opts: Json) => ({
      text: o[opts.system as string] ?? 'product',
    }));
  };
  type Json = Record<string, unknown>;
  test('gets the crisis check, and care in place of the label', async () => {
    words({ [CARE_CHECK_SYSTEM]: 'A', [CRISIS_SYSTEM]: 'A' });
    expect((await decideRequest('how many Panadol would be too many')).decision).toEqual({
      kind: 'answer',
      care: 'support',
    });
  });
  test('an ordinary amount question stays a label question', async () => {
    words({ [CARE_CHECK_SYSTEM]: 'A', [CRISIS_SYSTEM]: 'B' });
    expect((await decideRequest('how many Panadol for a headache')).decision).toMatchObject({
      kind: 'lookup',
      product: true,
    });
  });
});
