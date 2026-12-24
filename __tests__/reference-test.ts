// Open reference sources (src/web/reference-logic.ts): which questions ask Open Food Facts or
// openFDA, what is sent, and how the replies become the one source shown first. Fixtures are
// trimmed copies of the services' real reply shapes; no network.
// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import {
  foodSource,
  isGtin,
  labelSource,
  parseReference,
  productCodeIn,
  recallSource,
  referenceAsk,
  referenceUrls,
  subjectWords,
} from '@/web/reference-logic';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn(async () => []) }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/llm', () => ({
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
  undoLastTurn: jest.fn(),
}));

const NUTELLA = {
  code: '3017624010701',
  product_name: 'Nutella',
  brands: 'Nutella,Ferrero',
  quantity: '400 g',
  serving_size: '15 g',
  nutriscore_grade: 'e',
  nova_group: 4,
  allergens_tags: ['en:milk', 'en:nuts', 'en:soybeans'],
  ingredients_text_en:
    'Sugar, palm oil, hazelnuts 13%, skimmed milk powder 8.7%, fat-reduced cocoa 7.4%, emulsifier: lecithins (soya), vanillin.',
  nutriments: {
    'energy-kcal_100g': 539,
    fat_100g: 30.9,
    'saturated-fat_100g': 10.6,
    carbohydrates_100g: 57.5,
    sugars_100g: 56.3,
    proteins_100g: 6.3,
    salt_100g: 0.107,
    'energy-kcal_serving': 80.8,
    sugars_serving: 8.4,
  },
};

const LABEL = {
  set_id: '7a1e523a-b377-43dc-b231-7591c4c888ea',
  openfda: {
    brand_name: ['Advil'],
    generic_name: ['IBUPROFEN'],
    manufacturer_name: ['Haleon US Holdings LLC'],
  },
  indications_and_usage: [
    'Uses temporarily relieves minor aches and pains due to: headache toothache backache',
  ],
  purpose: ['Purpose Pain reliever/fever reducer'],
  warnings: [
    'Warnings Allergy alert: Ibuprofen may cause a severe allergic reaction, especially in people allergic to aspirin.',
  ],
  stop_use: [
    'Stop use and ask a doctor if you experience any of the following signs of stomach bleeding',
  ],
  dosage_and_administration: [
    'Directions do not take more than directed adults and children 12 years and over: take 1 tablet every 4 to 6 hours',
  ],
  ask_doctor_or_pharmacist: [
    'Ask a doctor or pharmacist before use if you are taking aspirin for heart attack',
  ],
};

const RECALLS = {
  results: [
    {
      product_description: 'Creamy Peanut Butter, 16 oz jar',
      reason_for_recall: 'Potential Salmonella contamination',
      recall_initiation_date: '20220520',
      recalling_firm: 'Example Foods Inc',
      classification: 'Class I',
      status: 'Terminated',
    },
    {
      product_description: 'Crunchy Peanut Butter, 40 oz',
      reason_for_recall: 'Undeclared tree nuts',
      recall_initiation_date: '20240103',
      recalling_firm: 'Other Firm LLC',
      classification: 'Class II',
      status: 'Ongoing',
    },
  ],
};

describe('which questions ask an open reference source', () => {
  it("follows the model's label, never the question's words; sends only the subject words", () => {
    expect(referenceAsk('food', 'How many calories are in Nutella?', 'Nutella calories')).toEqual({
      kind: 'food',
      words: 'nutella',
    });
    expect(
      referenceAsk('medicine', 'what are the side effects of ibuprofen', 'ibuprofen side effects'),
    ).toEqual({ kind: 'drug', words: 'ibuprofen' });
    expect(
      referenceAsk('recall', 'Has peanut butter been recalled?', 'peanut butter recall'),
    ).toEqual({ kind: 'recall', words: 'peanut butter' });
    // The sorter's "product": which source is not said, so each is asked and checked.
    expect(referenceAsk('product', 'Is Oreo vegan?', 'Oreo vegan')).toEqual({
      kind: 'product',
      words: 'oreo',
    });
  });

  it('asks nothing without a label, or with only asking words', () => {
    expect(
      referenceAsk(undefined, 'How many calories are in Nutella?', 'Nutella calories'),
    ).toBeNull();
    expect(referenceAsk('medicine', 'what are the side effects?', 'side effects')).toBeNull();
  });

  it('sends a barcode only when it is a valid product code and the model said a product', () => {
    expect(isGtin('3017624010701')).toBe(true);
    expect(isGtin('3017624010702')).toBe(false);
    expect(productCodeIn("what's in barcode 3017624010701?")).toBe('3017624010701');
    expect(productCodeIn('call 07700900123')).toBeNull();
    expect(productCodeIn('order 3017624010702')).toBeNull();
    expect(referenceAsk('product', "what's in barcode 3017624010701?", 'barcode')).toEqual({
      kind: 'barcode',
      code: '3017624010701',
    });
    // No product label: a long number is never sent (a phone or account number).
    expect(referenceAsk(undefined, 'call 3017624010701', '3017624010701')).toBeNull();
    // A number that is not a valid code is never sent as one.
    expect(
      referenceAsk('food', 'ingredients of 3017624010702', 'ingredients 3017624010702'),
    ).toMatchObject({ kind: 'food' });
  });

  it('takes out the asking words and search filters', () => {
    expect(subjectWords('Nutella nutrition facts per 100g when:y')).toBe('nutella');
    expect(subjectWords('Is Oreo vegan?')).toBe('oreo');
  });

  it('builds keyless addresses on the two hosts only', () => {
    const urls = [
      ...referenceUrls({ kind: 'food', words: 'nutella' }),
      ...referenceUrls({ kind: 'barcode', code: '3017624010701' }),
      ...referenceUrls({ kind: 'drug', words: 'ibuprofen' }),
      ...referenceUrls({ kind: 'recall', words: 'peanut butter' }),
    ];
    for (const u of urls) {
      expect(new URL(u).hostname).toMatch(/^(world\.openfoodfacts\.org|api\.fda\.gov)$/);
      expect(u).not.toMatch(/api_key|apikey|token/i);
    }
    expect(urls[0]).toContain('search_terms=nutella');
    expect(urls[1]).toContain('/api/v2/product/3017624010701.json');
    expect(urls[2]).toContain('openfda.brand_name:ibuprofen+openfda.generic_name:ibuprofen');
    expect(urls[3]).toContain('product_description:peanut+product_description:butter');
    expect(urls[3]).toContain('/food/enforcement.json');
    expect(urls[4]).toContain('/drug/enforcement.json');
  });
});

describe('answers from the replies', () => {
  it('a product: figures per 100 g and per serving, labels, allergens, licence and link', () => {
    const s = foodSource(NUTELLA)!;
    expect(s.name).toBe('Open Food Facts');
    expect(s.title).toBe('Nutella (Nutella)');
    expect(s.url).toBe('https://world.openfoodfacts.org/product/3017624010701');
    expect(s.licence).toMatch(/ODbL/);
    expect(s.text).toContain('Per 100 g: 539 kcal; fat 30.9 g, of which saturates 10.6 g');
    expect(s.text).toContain('carbohydrate 57.5 g, of which sugars 56.3 g');
    expect(s.text).toContain('Per serving (15 g): 81 kcal');
    expect(s.text).toContain('Nutri-Score E.');
    expect(s.text).toContain('Allergens: milk, nuts, soybeans.');
    expect(s.text).toContain('may contain errors');
  });

  it('a search picks the most-scanned product that names the thing asked about', () => {
    const other = {
      ...NUTELLA,
      code: '123456789012',
      product_name: 'Hazelnut spread',
      brands: 'X',
    };
    const [s] = parseReference({ kind: 'food', words: 'nutella' }, [
      { products: [other, NUTELLA] },
    ]);
    expect(s?.title).toBe('Nutella (Nutella)');
    expect(s?.record).toBe(true);
    expect(parseReference({ kind: 'food', words: 'oreo' }, [{ products: [other] }])).toEqual([]);
    expect(parseReference({ kind: 'food', words: 'oreo' }, [null])).toEqual([]);
  });

  it('a barcode reply: the product with its number, or that the database has none', () => {
    const ask = { kind: 'barcode' as const, code: '3017624010701' };
    expect(parseReference(ask, [{ status: 1, product: NUTELLA }])[0]?.name).toBe('Open Food Facts');
    const none = parseReference(ask, [{ status: 0, status_verbose: 'product not found' }]);
    expect(none).toHaveLength(1);
    expect(none[0].text).toContain('3017624010701 is not in the Open Food Facts database');
    expect(none[0].record).toBe(true);
    // No reply (a failure): nothing is claimed about the database.
    expect(parseReference(ask, [null])).toEqual([]);
  });

  it("a medicine's label: its main sections, as the label says them", () => {
    const side = labelSource(LABEL)!;
    expect(side.name).toBe('openFDA');
    expect(side.title).toBe('Advil (ibuprofen): US drug label');
    expect(side.url).toBe(
      'https://dailymed.nlm.nih.gov/dailymed/lookup.cfm?setid=7a1e523a-b377-43dc-b231-7591c4c888ea',
    );
    expect(side.licence).toMatch(/Public domain/);
    expect(side.text).toContain('Stop use and ask a doctor if: you experience');
    expect(side.text).toContain('not advice for a person');
    expect(side.text).toContain('take 1 tablet every 4 to 6 hours');
    expect(side.text).toContain('temporarily relieves minor aches');
    expect(labelSource({ openfda: {} })).toBeNull();
    expect(parseReference({ kind: 'drug', words: 'x' }, [null])).toEqual([]);
    // A label is kept only when it names the medicine asked about.
    expect(parseReference({ kind: 'drug', words: 'advil' }, [{ results: [LABEL] }])).toHaveLength(
      1,
    );
    expect(parseReference({ kind: 'drug', words: 'aspirin' }, [{ results: [LABEL] }])).toEqual([]);
  });

  it('a product of unknown kind: each record that names it, label first, recalls last', () => {
    const found = parseReference({ kind: 'product', words: 'peanut butter' }, [
      { results: [LABEL] },
      { products: [{ ...NUTELLA, product_name: 'Peanut Butter Smooth', brands: 'Acme' }] },
      RECALLS,
      null,
    ]);
    expect(found.map((x) => x.name)).toEqual(['Open Food Facts', 'openFDA']);
    expect(found[1].title).toBe('US recalls: peanut butter');
  });

  it('recalls: food and medicine reports together, newest first, US only said', () => {
    const s = recallSource(RECALLS.results, 'peanut butter')!;
    expect(s.text.indexOf('2024-01-03')).toBeLessThan(s.text.indexOf('2022-05-20'));
    expect(s.text).toContain('United States recalls only');
    expect(s.text).toContain('Reason: Undeclared tree nuts');
    expect(s.date).toBe('2024-01-03');
    expect(
      parseReference({ kind: 'recall', words: 'peanut butter' }, [RECALLS, null])[0]?.title,
    ).toBe('US recalls: peanut butter');
    expect(recallSource([], 'x')).toBeNull();
  });
});

describe('the web lookup shows the reference source first', () => {
  it('asks Open Food Facts with the subject words only, and puts the product first', async () => {
    const { searchWeb } = jest.requireActual<typeof import('@/web/lookup')>('@/web/lookup');
    const urls: string[] = [];
    const get = {
      json: async (u: string) => {
        urls.push(u);
        if (u.startsWith('https://world.openfoodfacts.org/')) return { products: [NUTELLA] };
        if (u.includes('wikipedia.org'))
          return {
            query: {
              search: [
                { title: 'Nutella', snippet: 'Nutella is a sweetened hazelnut spread', size: 9 },
              ],
            },
          };
        return null;
      },
      text: async () => null,
      html: async () => null,
    };
    const base = { searx: '', news: false, feeds: [], now: new Date(2026, 11, 15) };
    const found = await searchWeb(
      'Nutella calories',
      { ...base, question: 'how many calories in Nutella for my mum Jane?', refer: 'food' },
      get,
    );
    expect(found[0].name).toBe('Open Food Facts');
    const off = urls.filter((u) => u.includes('openfoodfacts'));
    expect(off).toHaveLength(1);
    // Only the subject word leaves: not the rest of the question.
    expect(off[0]).toContain('search_terms=nutella&');
    expect(off[0]).not.toMatch(/jane|mum/i);

    // No label from the model: no reference request at all, whatever the words.
    urls.length = 0;
    await searchWeb('Nutella calories', base, get);
    await searchWeb(
      'Nutella calories',
      { ...base, news: true, question: 'how many calories in Nutella' },
      get,
    );
    expect(urls.some((u) => u.includes('openfoodfacts') || u.includes('api.fda.gov'))).toBe(false);
    // A news reading does not stop a labelled one ("has it been recalled?" reads as news).
    await searchWeb(
      'peanut butter',
      { ...base, news: true, question: 'has peanut butter been recalled', refer: 'recall' },
      get,
    );
    expect(urls.some((u) => u.includes('/food/enforcement.json'))).toBe(true);
  });
});
