/**
 * Internet answers with no tap the terms don't require (docs/decisions/0018): when the search
 * window opens by itself, what the strip under it shows, the check after a looked-up answer, the
 * question's own Wikipedia, Wikidata in the quick lookup, and openFDA only where it is relevant.
 */

import { dockMode, mayOpenSearchWindow, webOfferMove } from '@/web/browser-logic';
import { webOfferCheckWanted } from '@/web/lookup-logic';
import { fdaRelevant, parseReference, referenceAsk, referenceUrls } from '@/web/reference-logic';
import { questionWikiLang } from '@/web/sources-logic';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn(async () => []) }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/llm', () => ({
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
}));

// eslint-disable-next-line import/first
import { searchWeb } from '@/web/lookup';

// The words of a search are read by the model before they leave (query-check-test.ts): not here.
jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

describe('the search window opens by itself', () => {
  const now = {
    foreground: true,
    routine: false,
    attachment: false,
    gaveUp: false,
    stopped: false,
    openedAlready: false,
  };
  it('only for the person’s own question, on screen, once', () => {
    expect(mayOpenSearchWindow(now)).toBe(true);
    for (const k of ['routine', 'attachment', 'gaveUp', 'stopped', 'openedAlready'] as const)
      expect(mayOpenSearchWindow({ ...now, [k]: true })).toBe(false);
    expect(mayOpenSearchWindow({ ...now, foreground: false })).toBe(false);
  });
  it('Online on opens it; Online off only offers the link; not now falls back to the link', () => {
    expect(webOfferMove({ online: true, mayOpen: true })).toBe('open');
    expect(webOfferMove({ online: true, mayOpen: true, query: 'x' })).toBe('open');
    expect(webOfferMove({ online: false, mayOpen: true })).toBe('link');
    expect(webOfferMove({ online: true, mayOpen: false, query: 'x' })).toBe('link');
    expect(webOfferMove({ online: true, mayOpen: false })).toBe('lookup');
  });
});

describe('the strip under the browser', () => {
  it('a result opened for a waiting question is read with no button', () => {
    const page = 'https://example.org/otters';
    expect(dockMode({ url: page, autoReading: true })).toBe('reading');
    expect(dockMode({ url: page, autoReading: false })).toBe('ask');
  });
  it('a results or check page is never read, nor offered', () => {
    for (const url of [
      'https://www.google.com/search?q=otters',
      'https://www.google.com/sorry/index',
      'https://duckduckgo.com/?q=otters',
    ]) {
      expect(dockMode({ url, autoReading: true })).toBe('hint');
      expect(dockMode({ url, autoReading: false })).toBe('hint');
    }
  });
});

describe('the check after an answer', () => {
  const base = {
    lookupOn: true,
    lookupWanted: true,
    photo: false,
    queuedOffline: false,
    routine: false,
    stopped: false,
    text: 'The sources do not say.',
  };
  it('runs after an online lookup too, so weak sources open the window', () => {
    expect(webOfferCheckWanted(base)).toBe(false);
    expect(webOfferCheckWanted({ ...base, lookedUp: true })).toBe(true);
    // Never for the owner's own life, a photo, a routine or a queued question.
    expect(webOfferCheckWanted({ ...base, lookedUp: true, memoryWanted: true })).toBe(false);
    expect(webOfferCheckWanted({ ...base, lookedUp: true, photo: true })).toBe(false);
    expect(webOfferCheckWanted({ ...base, lookedUp: true, routine: true })).toBe(false);
    expect(webOfferCheckWanted({ ...base, lookedUp: true, queuedOffline: true })).toBe(false);
    // A lookup with Online off (the packs) is not one: nothing opens by itself then.
    expect(webOfferCheckWanted({ ...base, lookupOn: false, lookedUp: true })).toBe(false);
  });
});

describe('the question’s own Wikipedia', () => {
  it('a question the app can tell the language of', () => {
    expect(
      questionWikiLang('Wann wurde der Kölner Dom fertiggestellt und wer hat ihn gebaut?'),
    ).toBe('de');
    expect(questionWikiLang('東京タワーの高さはどれくらいですか')).toBe('ja');
    expect(questionWikiLang('서울의 인구는 얼마입니까')).toBe('ko');
    expect(questionWikiLang('长城有多长')).toBe('zh');
    expect(questionWikiLang('Сколько лет Московскому Кремлю?')).toBe('ru');
  });
  it('English, unsure or empty: English only', () => {
    expect(questionWikiLang('When was Cologne Cathedral finished?')).toBeNull();
    expect(questionWikiLang('Kölner Dom')).toBeNull();
    expect(questionWikiLang('')).toBeNull();
  });
});

describe('searchWeb with the question’s language and Wikidata', () => {
  const base = { searx: '', news: false, feeds: [], now: new Date(2026, 11, 21) };
  const wiki = (title: string) => ({ query: { search: [{ title, snippet: title }] } });
  const record = () => {
    const urls: string[] = [];
    const get = {
      json: async (u: string) => {
        urls.push(u);
        if (u.startsWith('https://de.wikipedia.org/')) return wiki('Kölner Dom');
        if (u.startsWith('https://en.wikipedia.org/')) return wiki('Cologne Cathedral');
        if (u.startsWith('https://api.duckduckgo.com/'))
          return {
            Heading: 'Cologne Cathedral',
            Infobox: { content: [{ data_type: 'wikidata_id', value: 'Q4176' }] },
          };
        if (u.includes('wikidata.org'))
          return {
            entities: {
              Q4176: {
                labels: { en: { value: 'Cologne Cathedral' } },
                claims: {
                  P571: [
                    {
                      rank: 'normal',
                      mainsnak: { datavalue: { value: { time: '+1248-08-15T00:00:00Z' } } },
                    },
                  ],
                },
              },
            },
          };
        return null;
      },
      text: async () => null,
    };
    return { urls, get };
  };

  it('a German question asks the German Wikipedia beside the English one', async () => {
    const { urls, get } = record();
    const found = await searchWeb(
      'Kölner Dom gebaut',
      { ...base, question: 'Wann wurde der Kölner Dom gebaut und wer hat ihn entworfen?' },
      get,
    );
    expect(urls.filter((u) => /^https:\/\/(en|de)\.wikipedia\.org\//.test(u))).toHaveLength(2);
    expect(found.some((s) => s.url.startsWith('https://de.wikipedia.org/'))).toBe(true);
    expect(found.some((s) => s.url.startsWith('https://en.wikipedia.org/'))).toBe(true);
  });

  it('an English question asks the English Wikipedia only', async () => {
    const { urls, get } = record();
    await searchWeb(
      'Cologne Cathedral built',
      { ...base, question: 'When was Cologne Cathedral built?' },
      get,
    );
    expect(urls.some((u) => u.startsWith('https://de.wikipedia.org/'))).toBe(false);
  });

  it('the item DuckDuckGo names gets its Wikidata figures, as an extra short source', async () => {
    const { urls, get } = record();
    const found = await searchWeb(
      'Cologne Cathedral built',
      { ...base, question: 'When was Cologne Cathedral built?' },
      get,
    );
    expect(urls.filter((u) => u.includes('wikidata.org'))).toHaveLength(1);
    expect(urls.find((u) => u.includes('wikidata.org'))).toContain('ids=Q4176');
    expect(found.some((s) => s.name === 'Wikidata')).toBe(true);
    // A news question does not ask Wikidata.
    urls.length = 0;
    await searchWeb('Cologne Cathedral', { ...base, news: true, question: 'news' }, get);
    expect(urls.some((u) => u.includes('wikidata.org'))).toBe(false);
  });
});

describe('openFDA only where it is relevant', () => {
  it('a phone in the US or of unknown country; nowhere else', () => {
    expect(fdaRelevant('US')).toBe(true);
    expect(fdaRelevant('pr')).toBe(true);
    expect(fdaRelevant(null)).toBe(true);
    expect(fdaRelevant(undefined)).toBe(true);
    expect(fdaRelevant('GB')).toBe(false);
    expect(fdaRelevant('DE')).toBe(false);
  });
  it('outside the US: no label or recall request; a product asks Open Food Facts only', () => {
    expect(referenceAsk('medicine', 'q', 'ibuprofen dose', { fda: false })).toBeNull();
    expect(referenceAsk('recall', 'q', 'peanut butter recall', { fda: false })).toBeNull();
    const p = referenceAsk('product', 'q', 'nutella calories', { fda: false })!;
    const urls = referenceUrls(p);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain('openfoodfacts.org');
    expect(urls.some((u) => u.includes('api.fda.gov'))).toBe(false);
    const found = parseReference(p, [
      { products: [{ code: '1', product_name: 'Nutella', brands: 'Ferrero', nutriments: {} }] },
    ]);
    expect(found.every((s) => s.name === 'Open Food Facts')).toBe(true);
    // A typed barcode is a food product anywhere.
    expect(referenceAsk('product', 'code 3017620422003', 'x', { fda: false })?.kind).toBe(
      'barcode',
    );
  });
  it('in the US, as before', () => {
    const p = referenceAsk('product', 'q', 'nutella', { fda: true })!;
    expect(referenceUrls(p).some((u) => u.includes('api.fda.gov'))).toBe(true);
    expect(referenceAsk('medicine', 'q', 'ibuprofen')?.kind).toBe('drug');
  });
  it('searchWeb leaves openFDA out for a phone outside the US', async () => {
    const urls: string[] = [];
    const get = {
      json: async (u: string) => {
        urls.push(u);
        return null;
      },
      text: async () => null,
    };
    const base = { searx: '', news: false, feeds: [], now: new Date(2026, 11, 21) };
    await searchWeb(
      'ibuprofen dose',
      { ...base, question: 'ibuprofen dose', refer: 'product', country: 'GB' },
      get,
    );
    expect(urls.some((u) => u.includes('api.fda.gov'))).toBe(false);
    expect(urls.some((u) => u.includes('openfoodfacts.org'))).toBe(true);
    urls.length = 0;
    await searchWeb(
      'ibuprofen dose',
      { ...base, question: 'ibuprofen dose', refer: 'product', country: 'US' },
      get,
    );
    expect(urls.some((u) => u.includes('api.fda.gov'))).toBe(true);
  });
});
