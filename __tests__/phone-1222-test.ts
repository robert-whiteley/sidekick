/**
 * Phone run 1222 (Pixel 5, 22 Dec): the action and memory rows that failed, as classes. The
 * sentences, names and numbers here are made up for these tests. (A request for one thing kept in
 * the chat, and who the chat was about: answer-paths-test.ts.)
 */
// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import { requestForDraft } from '@/engine/approval-logic';
import type { Draft } from '@/engine/actions';
import type { Decision } from '@/engine/decide-logic';
import { typedProductCode } from '@/engine/typed-code';
import { ownerName } from '@/integrations/contacts';
import { relativeDay, titleWithoutDay, withRealDates } from '@/memory/followup-logic';
import {
  askWithLookup,
  clearJsonCache,
  fetchJson,
  type LookupDeps,
  readPages,
  searchWeb,
} from '@/web/lookup';
import { webContext } from '@/web/lookup-logic';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

type Fetch = NonNullable<Parameters<typeof fetchJson>[2]>;

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

jest.mock('@/memory/store', () => ({ listSpeakers: async () => [] }));
jest.mock('@/engine/llm', () => ({}));

const CONTACTS = [
  { name: 'Noor Haddad', phones: ['+44 7700 900461'], emails: [] },
  { name: 'Bram Visser', phones: ['020 7946 0182'], emails: [] },
  { name: 'Lotte Visser', phones: ['020 7946 0182'], emails: ['Lotte@example.org'] },
];

/** Tuesday 22 December 2026, 10:00. */
const NOW = new Date(2026, 11, 22, 10, 0);

describe('a number or an address that is a contact’s', () => {
  test('the card says whose it is, and the number', () => {
    const name = ownerName('07700 900461', CONTACTS);
    expect(name).toBe('Noor Haddad');
    const draft = {
      kind: 'message',
      fields: { name, to: '07700900461', text: 'on my way', app: 'auto' },
    } as unknown as Draft;
    expect(requestForDraft(draft).recipients).toEqual(['Noor Haddad (07700900461)']);
    expect(ownerName('lotte@example.org', CONTACTS)).toBe('Lotte Visser');
  });

  test('one shared by several people, or nobody’s, stays as said', () => {
    expect(ownerName('020 7946 0182', CONTACTS)).toBe('020 7946 0182');
    expect(ownerName('07700 900999', CONTACTS)).toBe('07700 900999');
  });
});

describe('a number alone is never warned about', () => {
  test('a product code: the product lookup, whatever the passes read into it', () => {
    const sorted: Decision[] = [
      { kind: 'lookup', care: 'warn' },
      { kind: 'answer', care: 'warn' },
      { kind: 'answer', care: 'advice' },
      { kind: 'do', tool: 'contact_number' },
    ];
    for (const d of sorted)
      for (const said of ['4006381333931', ' 4006381333931?', '¿4006381333931?'])
        expect(typedProductCode(d, said)).toEqual({ kind: 'lookup', product: true });
  });

  test('any other number: no warning, the rest of the decision as it was', () => {
    expect(typedProductCode({ kind: 'lookup', care: 'warn' }, '020 7946 0182')).toEqual({
      kind: 'lookup',
    });
    expect(typedProductCode({ kind: 'answer', care: 'warn' }, '٤٨٢١٣')).toEqual({ kind: 'answer' });
    // A number can be the reply to a question about what is declined: that is never taken away.
    const declined: Decision = { kind: 'answer', care: 'unsafe' };
    expect(typedProductCode(declined, '40')).toEqual(declined);
  });

  test('a message with words keeps its warning, with a code or a number in it too', () => {
    const d: Decision = { kind: 'answer', care: 'warn' };
    for (const said of ['Me piden pagar, código 4006381333931', '48213 と送れと言われた'])
      expect(typedProductCode(d, said)).toEqual(d);
  });
});

describe('a product code typed alone', () => {
  const CODE = '4006381333931';
  const reply = (status: number, body: object) =>
    (async () => ({ ok: status < 300, status, json: async () => body })) as unknown as Fetch;
  /** What the answer reads for the code, from a reply of the database. */
  const read = async (status: number, body: object) => {
    clearJsonCache();
    const asked: string[] = [];
    const found = await searchWeb(
      CODE,
      { searx: '', news: false, feeds: [], now: NOW, question: CODE, refer: 'product' },
      {
        json: async (u: string) => {
          asked.push(u);
          return u.includes('/api/v2/product/') ? fetchJson(u, 4000, reply(status, body)) : null;
        },
        text: async () => null,
      },
    );
    const pages = await readPages(found, CODE, CODE, async () => null);
    return { prompt: webContext(pages, NOW), asked };
  };

  test('found: the product is named as that number’s', async () => {
    const product = { code: CODE, product_name: 'Rye crispbread', brands: 'Fjellbrod' };
    const { prompt, asked } = await read(200, { status: 1, product });
    expect(prompt).toContain(`Barcode ${CODE} is Rye crispbread (Fjellbrod).`);
    // No article is about a number.
    expect(asked.some((u) => u.includes('wikipedia.org'))).toBe(false);
  });

  test('not in the database: the answer is told so, also when it comes as a 404', async () => {
    for (const status of [200, 404]) {
      const { prompt } = await read(status, { status: 0, status_verbose: 'product not found' });
      expect(prompt).toContain(`Barcode ${CODE} is not in the Open Food Facts database`);
    }
  });

  test('is never searched as news, whatever the search pass wrote', async () => {
    const search = jest.fn(async (_q: string, _o: { news: boolean }) => []);
    const r = await askWithLookup(
      CODE,
      false,
      (web) => web,
      async () => ({ text: 'Crispbread [1].', stats: { totalMs: 0, ttftMs: 0 } }),
      () => {},
      {
        enabled: () => true,
        searxUrl: () => '',
        feeds: () => [],
        knownNames: async () => [],
        online: async () => true,
        search: search as never,
        writeQuery: async () => ({ query: `${CODE} current event`, news: true }),
        now: () => NOW,
      } as LookupDeps,
      undefined,
      undefined,
      { force: true, product: true },
    );
    expect(search.mock.calls[0][1].news).toBe(false);
    expect(r.stale).toBeUndefined();
  });

  test('a failed request says nothing about the database', async () => {
    expect((await read(500, {})).prompt).toBe('');
  });
});

describe('a weekday that is not the coming one is kept as said', () => {
  test.each([
    'The kite day is held on the third Friday of May',
    'Choir practice is the first Monday in September',
    'Rent is due the last Monday of the month',
    'The regatta is on Friday 14 May',
    'We meet on Tuesday of the second week of March',
    'The office closes the Friday after Easter',
    'The market is the second Saturday at 9am',
  ])('%s', (said) => {
    expect(withRealDates(said, NOW)).toBe(said);
  });

  test('the coming one is still dated', () => {
    expect(withRealDates('The plumber comes on Friday', NOW)).toBe(
      'The plumber comes on Friday 25 December 2026',
    );
    expect(withRealDates('I hand in the form by Monday. The course starts in May.', NOW)).toBe(
      'I hand in the form by Monday 28 December 2026. The course starts in May.',
    );
    expect(withRealDates('My sister lands next Sunday', NOW)).toBe(
      'My sister lands on Sunday 27 December 2026',
    );
  });

  test('nor does a title or a phrase with a month give the coming one', () => {
    expect(relativeDay('Friday 14 May', NOW)).toBeNull();
    expect(titleWithoutDay('Kite day third Friday of May', NOW)).toBeNull();
    expect(titleWithoutDay('Send the form Friday', NOW)?.title).toBe('Send the form');
  });
});
