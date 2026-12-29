/**
 * A question about a medicine or a packaged food by its name states only facts from a source
 * really about that product (product-logic.ts, product.ts). Two failures seen on a phone (22 Dec)
 * are asked first: side effects answered from another ingredient's article (one variant of the
 * brand holds it) with a song as the second source, and a daily amount answered with no lookup.
 */
import { awaitRisk, beginGate, endGate, riskAnswered } from '@/engine/outward-gate';
import { CARE_CHECK_SYSTEM, CRISIS_SYSTEM, HARM_SYSTEM } from '@/engine/care-logic';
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
import { SAFE_HINT } from '@/web/label-check';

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
    lead: 'Paracetamol, or acetaminophen, is a medication for fever and pain. Brand names include Panadol and Tylenol, and it goes, à côté d’autres, déjà vendu également en Coldorin Night too.',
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
  Coldorin: 'Paracetamol',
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
    mayAsk?: (words: string) => Promise<boolean>;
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
    deps: { ...deps(line, o.on ?? true), mayAsk: o.mayAsk },
    lookup: (o.product ?? true) && (o.on ?? true),
    product: (o.product ?? true) && !o.general,
    mayLookup: o.mayLookup,
  });
  return { r, prompts, sides };
};

describe('the names are read before they leave the phone (query-check.ts)', () => {
  test('nothing is fetched and nothing answered for names that may not go out', async () => {
    const words: string[] = [];
    const { r, prompts } = await run('side effects of Nurofen', 'MEDICINE Nurofen', 'x [1].', {
      mayAsk: async (w) => {
        words.push(w);
        return false;
      },
    });
    expect(words).toEqual(['Nurofen']);
    expect(asked).toEqual([]);
    expect(prompts).toEqual([]);
    expect(r.web).toEqual([]);
  });
  test('with Online off nothing would leave, so nothing is asked', async () => {
    const mayAsk = jest.fn(async () => true);
    await run('side effects of Nurofen', 'MEDICINE Nurofen', 'x [1].', { on: false, product: true, mayAsk }); // prettier-ignore
    expect(mayAsk).not.toHaveBeenCalled();
  });
});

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
        /reply with only the word LOOKUP/i.test(p)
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

describe('a medicine question the sorter took for a plain one', () => {
  const asks = async (
    line: string,
    o: {
      on?: boolean;
      medicine?: boolean;
      advice?: boolean;
      unread?: boolean;
      mayLookup?: boolean;
      lookup?: boolean;
      previous?: { q: string; a: string };
    } = {},
  ) => {
    asked = [];
    const prompts: string[] = [];
    const r = await answerWithLookup({
      question: 'How much is too much Panadol?',
      build: (w) => `${w}Q`,
      ask: async (p, onText) => {
        prompts.push(p);
        const text = p.includes('[1]') ? 'At most 4 grams in 24 hours [1].' : 'Memory.';
        onText(text);
        return { text, stats };
      },
      deps: deps(line, o.on ?? true),
      lookup: o.lookup ?? false,
      medicine: o.medicine ?? true,
      advice: o.advice,
      unread: o.unread,
      mayLookup: o.mayLookup ?? !o.lookup,
      previous: o.previous,
      follows: !!o.previous,
    });
    return { r, prompts };
  };

  test('is answered from its source, with no answer from memory first', async () => {
    for (const o of [{ mayLookup: true }, { mayLookup: false }, { lookup: true }]) {
      const x = await asks('MEDICINE: Panadol', o);
      expect(x.r.text).toBe('Panadol: Paracetamol\n\nAt most 4 grams in 24 hours [1].');
      expect(x.r.web.map((s) => s.title)).toEqual(['Paracetamol']);
      expect(x.prompts).toHaveLength(1);
    }
  });
  test('read as practical help: held to its source only when a medicine is plainly named', async () => {
    const o = { medicine: false, advice: true };
    const named = await asks('MEDICINE: Panadol', o);
    expect(named.r.web.map((s) => s.title)).toEqual(['Paracetamol']);
    const off = await asks('MEDICINE: Panadol', { ...o, on: false });
    expect(off.prompts).toEqual([]);
    for (const line of ['OTHER', 'OTHER: Panadol', 'FOOD: Panadol', '']) {
      sides = 0;
      const x = await asks(line, o);
      expect(x.r.text).toBe('Memory.');
      expect(x.prompts[0]).not.toContain(SAFE_HINT);
      expect(asked).toEqual([]);
      // The rest of the line is written only when it may name a product.
      expect(sides).toBe(line.startsWith('FOOD') ? 2 : 1);
    }
  });
  test('not read for a risk: nothing leaves, and nothing is stated of a medicine', async () => {
    const gate = beginGate('How much is too much Panadol?');
    awaitRisk(gate);
    riskAnswered(gate, null);
    const x = await asks('MEDICINE: Panadol', { medicine: false, unread: true });
    endGate(gate);
    expect(asked).toEqual([]);
    expect(x.prompts).toHaveLength(1);
    expect(x.prompts[0]).toContain(SAFE_HINT);
  });
  test('Online off: nothing is said from memory', async () => {
    const off = await asks('MEDICINE: Panadol', { on: false });
    expect(off.r).toMatchObject({ offAsked: true, product: true, web: [] });
    expect(off.r.text).toMatch(/Panadol.*leaflet/);
    expect(off.prompts).toEqual([]);
    expect(asked).toEqual([]);
  });
  test('no product named: answered as usual, told to state nothing about one', async () => {
    for (const line of ['OTHER', 'OTHER: Panadol', '']) {
      const x = await asks(line);
      expect(x.r.text).toBe('Memory.');
      expect(x.prompts).toHaveLength(1);
      expect(x.prompts[0]).toContain(SAFE_HINT);
    }
  });
  test('general sources beside a medicine question: nothing about it from a page about another', async () => {
    const x = await asks('OTHER', { lookup: true });
    expect(x.prompts.at(-1)).toContain(SAFE_HINT);
  });
  test('a reply to a product’s answer is read before the model goes on from it', async () => {
    await asks('MEDICINE: Panadol');
    const x = await asks('MEDICINE: Panadol', {
      medicine: false,
      previous: { q: 'What is Panadol for?', a: 'Pain.' },
    });
    expect(x.prompts).toHaveLength(1);
    expect(x.r.web).toHaveLength(1);
  });
  test('any other message has no pass more and no such line', async () => {
    const x = await asks('MEDICINE: Panadol', { medicine: false });
    expect(x.prompts).toEqual([expect.not.stringContaining(SAFE_HINT)]);
    expect(asked).toEqual([]);
  });
  test('a remedy whose variety a substance goes into is not that substance', async () => {
    const m = await matchProduct('Coldorin', 'medicine', 'en', web);
    expect(m.holds).toEqual([]);
    expect(m.pages.every((p) => p.only === 'Coldorin')).toBe(true);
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
    // The question back in place of the reply (brands bench, 23 Dec).
    const echo = 'Darf man Dolormin nehmen, und wie oft, und wann?';
    expect(translationFits(echo, t, ['Dolormin'])).toBe(false);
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
    words({ [CARE_CHECK_SYSTEM]: 'B', [HARM_SYSTEM]: 'M' });
    expect((await decideRequest('how many Panadol for a headache')).decision).toMatchObject({
      kind: 'lookup',
      product: true,
    });
  });
});

describe('what a product holds is never said from memory, however the question was sorted', () => {
  const ways = {
    lookup: { lookup: true, sorted: true },
    plain: { mayLookup: true, label: true },
    advice: { mayLookup: true, advice: true, label: true },
    reply: { label: true, follows: true, previous: { q: 'Who makes Knusperli?', a: 'A bakery.' } },
  };
  const ask = async (
    line: string,
    way: keyof typeof ways,
    net: 'off' | 'no internet' | 'nothing found',
  ) => {
    asked = [];
    const prompts: string[] = [];
    const { lookup, ...o } = { lookup: false, ...ways[way] };
    const searched = jest.fn(async () => [] as WebSource[]);
    const r = await answerWithLookup({
      question: 'Any rye in Knusperli?',
      build: (w) => `${w}Q`,
      ask: async (p) => {
        prompts.push(p);
        return { text: 'No, none.', stats };
      },
      deps: {
        ...deps(line, true),
        enabled: () => net !== 'off',
        online: async () => net !== 'no internet',
        read: async () => (net === 'nothing found' ? {} : null),
        search: searched,
      },
      ...o,
      lookup: lookup && net !== 'off',
      mayLookup: 'mayLookup' in o || (lookup && net === 'off'),
    });
    return { r, prompts, searched };
  };
  const nets = ['off', 'no internet', 'nothing found'] as const;
  for (const net of nets)
    for (const way of Object.keys(ways) as (keyof typeof ways)[])
      test(`${net}, ${way}`, async () => {
        for (const line of ['FOOD: Knusperli', 'COSMETIC: Knusperli', 'MEDICINE: Knusperli']) {
          const { r, prompts } = await ask(line, way, net);
          expect(prompts).toEqual([]);
          expect(r).toMatchObject({ product: true, web: [] });
          expect(r.text).toMatch(/Knusperli.*(label|leaflet)/);
          expect(!!r.offAsked).toBe(net === 'off');
        }
      });
  test('no product named: answered, told to state nothing of a branded one', async () => {
    for (const net of nets) {
      const plain = await ask('OTHER', 'plain', net);
      expect(plain.r.text).toBe('No, none.');
      expect(plain.prompts[0]).toContain(SAFE_HINT);
      const looked = await ask('OTHER', 'lookup', net);
      expect(looked.r.text).toBe('No, none.');
      expect(looked.prompts[0]).toContain(SAFE_HINT);
    }
  });
  test('no product read and the model unsure: not asked again for what it can say', async () => {
    for (const net of nets) {
      let asks = 0;
      const r = await answerWithLookup({
        question: 'Any rye in it?',
        build: (w) => w,
        ask: async () => ({ text: asks++ ? 'No, none.' : 'LOOKUP', stats }),
        deps: {
          ...deps('OTHER', net !== 'off'),
          enabled: () => net !== 'off',
          online: async () => net !== 'no internet',
          search: async () => [],
        },
        lookup: false,
        mayLookup: true,
        label: true,
      });
      expect(asks).toBe(1);
      expect(r.web).toEqual([]);
      expect(!!r.offAsked).toBe(net === 'off');
      if (net !== 'off') expect(r.text).toMatch(/that product.*label on the pack/);
    }
  });

  test('a cosmetic is searched for before anything is said, with a connection', async () => {
    expect(
      (await ask('COSMETIC: Knusperli', 'plain', 'nothing found')).searched,
    ).toHaveBeenCalled();
    expect((await ask('COSMETIC: Knusperli', 'plain', 'off')).searched).not.toHaveBeenCalled();
  });
});
