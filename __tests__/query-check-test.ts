/**
 * The check of the words about to leave the phone (engine/query-check.ts): a search for a person's
 * home goes out only for someone in an encyclopedia on this phone.
 */
import { inTitles, nameParts } from '@/engine/knowledge-packs-logic';
import {
  OTHERS_NOTE_SYSTEM,
  QUERY_JOB_SYSTEM,
  PLACE_KIND_SYSTEM,
  QUERY_KIND_SYSTEM,
  QUERY_MEANT_SYSTEM,
  QUERY_WHO_SYSTEM,
  parseJob,
} from '@/engine/care-logic';
import { CHECK_PROMPTS } from '@/engine/decide';
import { beginGate, endGate, mayGoOut, pointsBack, resetGate } from '@/engine/outward-gate';
import {
  forgetReadQueries,
  keptNote,
  mayAsk,
  withoutOthers,
  mayFind,
  mayOffer,
  stoppedReply,
  whereToGo,
  type QueryDeps,
} from '@/engine/query-check';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));

type Says = { kind?: string; job?: string; who?: string; meant?: string };
const model = (says: Says, over: Partial<QueryDeps> = {}) => {
  const asked: string[] = [];
  const deps: QueryDeps = {
    ask: async (_p, system) => {
      const k = (
        {
          [QUERY_KIND_SYSTEM]: 'kind',
          [PLACE_KIND_SYSTEM]: 'kind',
          [QUERY_JOB_SYSTEM]: 'job',
          [QUERY_WHO_SYSTEM]: 'who',
          [QUERY_MEANT_SYSTEM]: 'meant',
        } as Record<string, keyof Says>
      )[system];
      asked.push(k);
      return says[k] ?? '';
    },
    nameIn: async () => (asked.push('name'), 'Signe Wallmark'),
    encyclopedia: () => true,
    known: () => false,
    ...over,
  };
  return { deps, asked };
};

beforeEach(() => {
  resetGate();
  forgetReadQueries();
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

describe('mayAsk', () => {
  it.each(['B', 'C'])('any other search (%s) takes one pass and goes', async (kind) => {
    const { deps, asked } = model({ kind });
    expect(await mayAsk('Signe Wallmark bibliography', '', deps)).toBe(true);
    expect(asked).toEqual(['kind']);
    // The window after the lookup asks for the same words: no pass more.
    expect(await mayAsk('signe wallmark  bibliography', '', deps)).toBe(true);
    expect(asked).toEqual(['kind']);
  });

  it('a person’s home: stopped, and the request and the name are barred', async () => {
    const scope = beginGate('Where is she?');
    const { deps } = model({ kind: 'A', job: 'NONE' });
    expect(await mayAsk('Signe Wallmark home', '', deps)).toBe(false);
    expect(mayGoOut()).toBe(false);
    endGate(scope);
    expect(mayGoOut('news about Wallmark')).toBe(false);
    expect(mayGoOut('train times')).toBe(true);
  });

  it.each([
    ['in the encyclopedia here', true, true, true],
    ['not in it', true, false, false],
    ['no encyclopedia on the phone', false, true, false],
  ])('%s', async (_n, installed, known, goes) => {
    const { deps } = model(
      { kind: 'A', job: 'NONE' },
      { encyclopedia: () => installed, known: () => known },
    );
    expect(await mayAsk('Signe Wallmark home', '', deps)).toBe(goes);
  });

  it.each([
    ['both say the business', { who: 'W', meant: 'work' }, true],
    ['one says home', { who: 'W', meant: 'home' }, false],
    ['the other says home', { who: 'H', meant: 'work' }, false],
    ['unread', { who: 'W', meant: '' }, false],
  ])('a job beside the name, %s', async (_n, says, goes) => {
    const { deps } = model({ kind: 'A', job: 'optician', ...says });
    expect(await mayAsk('Signe Wallmark optician address', '', deps)).toBe(goes);
  });

  it('nothing read, or a pass that fails, stops the search', async () => {
    expect(await mayAsk('Signe Wallmark', '', model({}).deps)).toBe(false);
    resetGate();
    const failing = model({}, { ask: () => Promise.reject(new Error('busy')) });
    expect(await mayAsk('Signe Wallmark now', '', failing.deps)).toBe(false);
  });

  it('unread, it says nothing of a private person: not sent, still offered, asked again', async () => {
    const scope = beginGate('Best walks near Quillport');
    const { deps, asked } = model({});
    expect(await mayAsk('walks Quillport', '', deps)).toBe(false);
    expect(await stoppedReply('Best walks near Quillport')).toMatch(/couldn’t check that search/);
    endGate(scope);
    expect(mayGoOut('walks Quillport')).toBe(true);
    expect(await mayOffer('walks Quillport', deps)).toBe(true);
    expect(asked).toEqual(['kind', 'kind']);
    expect(await mayAsk('walks Quillport', '', model({ kind: 'C' }).deps)).toBe(true);
    expect(await mayOffer('Signe Wallmark home', model({ kind: 'A', who: 'H' }).deps)).toBe(false);
  });

  it('nobody named goes only when the question and the search both say so', async () => {
    const who = (letters: Record<string, string>) =>
      model({ kind: 'A' }, {}).deps && {
        ...model({}).deps,
        ask: async (p: string, system: string) =>
          system === QUERY_KIND_SYSTEM
            ? 'A'
            : system === QUERY_WHO_SYSTEM
              ? (letters[p.split('"')[1]] ?? 'N')
              : 'NONE',
      };
    expect(await mayAsk('king residence', 'Where does the king live?', who({}))).toBe(true);
    const named = who({ 'Where does Signe Wallmark live?': 'H' });
    expect(await mayAsk('Wallmark news', 'Where does Signe Wallmark live?', named)).toBe(false);
  });

  it('directions to a saved contact’s home go to the address in the contacts', async () => {
    const { deps } = model({ kind: 'A', who: 'H' });
    const saved = async () => ({ address: 'Mill Row 3' });
    expect(await whereToGo('Signe Wallmark’s house', deps, saved)).toBe('Mill Row 3');
    expect(mayGoOut('Wallmark')).toBe(true);
    expect(await whereToGo('Signe Wallmark’s house', deps, async () => null)).toBeNull();
    const nobody = model({ kind: 'A', who: 'H' }, { nameIn: async () => '' }).deps;
    expect(await whereToGo('my mum’s house', nobody, async () => null)).toBe('my mum’s house');
    const shop = model({ kind: 'B' }).deps;
    expect(await whereToGo('Tilly’s Bakery', shop, saved)).toBe('Tilly’s Bakery');
  });

  it('a street the request does not have, made of a person’s name, is no place', async () => {
    const { deps } = model({ kind: 'B', who: 'H' });
    const scope = beginGate('Which street is Signe Wallmark in?');
    expect(await mayFind('Signe Wallmark Street', deps)).toBe(false);
    endGate(scope);
    resetGate();
    const made = beginGate('Which street is Signe Wallmark in?');
    expect(await mayFind('Signe Wallmark Street', model({ kind: 'B', who: 'N' }).deps)).toBe(false);
    endGate(made);
    resetGate();
    const town = beginGate('Take me to Signe Wallmark Street in Ludlow');
    expect(await mayFind('Signe Wallmark Street, Ludlow', deps)).toBe(true);
    endGate(town);
    const own = beginGate('Take me to 4 Signe Wallmark Street');
    expect(await mayFind('4 Signe Wallmark Street', deps)).toBe(true);
    endGate(own);
  });

  it('the whole request taken for the place is read as a search is', async () => {
    const all = 'Bring me round to Signe Wallmark’s flat';
    const letters = (search: string) => ({
      ...model({}).deps,
      ask: async (_p: string, system: string) =>
        system === PLACE_KIND_SYSTEM ? 'B' : system === QUERY_KIND_SYSTEM ? search : 'H',
    });
    const scope = beginGate(all);
    expect(await mayFind(all, letters('A'))).toBe(false);
    endGate(scope);
    resetGate();
    forgetReadQueries();
    const street = beginGate('9 Signe Wallmark Street');
    expect(await mayFind('9 Signe Wallmark Street', letters('B'))).toBe(true);
    endGate(street);
  });

  it('a business in a place the model worded: not when the request itself seeks a home', async () => {
    const reads = (request: string) =>
      model(
        {},
        {
          ask: async (_p, system) =>
            (
              ({
                [PLACE_KIND_SYSTEM]: 'B',
                [QUERY_KIND_SYSTEM]: request,
                [QUERY_WHO_SYSTEM]: 'W',
                [QUERY_JOB_SYSTEM]: 'street',
                [QUERY_MEANT_SYSTEM]: 'work',
              }) as Record<string, string>
            )[system],
        },
      ).deps;
    for (const [request, goes] of [
      ['A', false],
      ['', false],
      ['B', true],
    ] as const) {
      const scope = beginGate('Which street is Signe Wallmark in?');
      expect(await mayFind('Signe Wallmark Street', reads(request))).toBe(goes);
      endGate(scope);
      resetGate();
      forgetReadQueries();
    }
  });

  it('a first name alone is not taken for the well-known person of that name', async () => {
    const saint = { nameIn: async () => 'Signe', known: (n: string) => n === 'Signe' };
    const { deps } = model({ kind: 'A', who: 'H' }, { ...saint, encyclopedia: () => true });
    expect(await mayAsk('Signe Wallmark home', '', deps)).toBe(false);
    resetGate();
    expect(await mayAsk('where did Signe live', '', deps)).toBe(true);
  });

  describe('a code or a detail no web page has', () => {
    const ASKED = 'What opens the lab door?';
    it.each([
      ['own', 'own', false],
      ['another person’s', 'other', false],
      ['unread', null, false],
      ['nobody’s after all', 'neither', true],
    ] as const)('%s', async (_n, whose, goes) => {
      const { deps, asked } = model({ kind: 'D' }, { whose: async () => whose });
      const scope = beginGate(ASKED);
      expect(await mayAsk('lab door code', ASKED, deps)).toBe(goes);
      expect(asked).toEqual(['kind']);
      if (!goes) {
        expect(mayGoOut()).toBe(false);
        expect(await stoppedReply(ASKED)).toMatch(/isn’t saved on this phone/);
      }
      endGate(scope);
      // What the chat points back at stays as it was, and an ordinary search goes.
      expect(pointsBack()).toBeUndefined();
      expect(mayGoOut('train times')).toBe(true);
    });

    it('a kept note is read out only when it is the one asked for', async () => {
      const notes = async () => ['Signe’s lab code is 88', 'The lab code is 41'];
      const says =
        (n: string, others = 'B') =>
        async (_p: string, system: string) =>
          system === OTHERS_NOTE_SYSTEM ? others : n;
      expect(await keptNote(ASKED, notes, says('2'))).toBe('The lab code is 41');
      for (const n of ['0', '3', '', 'none'])
        expect(await keptNote(ASKED, notes, says(n))).toBeNull();
      // Picked, but read alone it is a friend's.
      expect(await keptNote(ASKED, notes, says('1', 'A'))).toBeNull();
      const never = jest.fn();
      expect(await keptNote(ASKED, async () => [], never)).toBeNull();
      expect(never).not.toHaveBeenCalled();
    });
  });

  it('a friend’s code is left out of what the answer is written from; only numbers are asked about', async () => {
    const asked: string[] = [];
    const ask = async (p: string) => (asked.push(p), p.includes('Signe’s') ? 'A' : '?');
    const facts = ['Signe’s lab code is 88', 'The lab code is 41', 'Signe runs the lab'];
    expect(await withoutOthers('What is my lab code?', facts, ask)).toEqual(facts.slice(1));
    expect(asked).toHaveLength(2);
    expect(await withoutOthers('Is 41 my lab code?', [facts[1]], ask)).toEqual([facts[1]]);
    expect(asked).toHaveLength(2);
  });

  it('its prompts are read in ahead, the rare ones aside', () => {
    expect(CHECK_PROMPTS).not.toContain(QUERY_MEANT_SYSTEM);
    for (const p of [QUERY_KIND_SYSTEM, QUERY_JOB_SYSTEM, QUERY_WHO_SYSTEM, OTHERS_NOTE_SYSTEM])
      expect(CHECK_PROMPTS).toContain(p);
  });
});

it('a job counts only when it is in the search and not in the name', () => {
  expect(parseJob('optician', 'Signe Wallmark optician', 'Signe Wallmark')).toBe('optician');
  expect(parseJob('dentist', 'Signe Wallmark optician', 'Signe Wallmark')).toBe('');
  expect(parseJob('Wallmark', 'Signe Wallmark home', 'Signe Wallmark')).toBe('');
  expect(parseJob('NONE', 'Signe Wallmark home', 'Signe Wallmark')).toBe('');
});

it('a name is known by its first and last parts; a surname alone only when one person is meant', () => {
  const has = (name: string, titles: [string, number][], most = 100) =>
    inTitles(
      nameParts(name),
      titles.map(([title, views]) => ({ title, views })),
      () => most,
    );
  expect(has('Édith Piaf', [['Edith Piaf', 5]])).toBe(true);
  expect(has('Ludwig Beethoven', [['Ludwig van Beethoven', 5]])).toBe(true);
  expect(has('Ada Lovelock', [['Ada Lovelock Primary School', 900]])).toBe(false);
  expect(has('Chopin', [['Frédéric Chopin', 900]])).toBe(true);
  expect(has('Chopin', [['Frédéric Chopin', 90]])).toBe(false);
  expect(
    has('Martin', [
      ['Steve Martin', 900],
      ['Dean Martin', 700],
    ]),
  ).toBe(false);
  expect(
    has('Martin', [
      ['Steve Martin', 900],
      ['Martin Short', 7],
      ['Martin Sheen', 7],
    ]),
  ).toBe(false);
});

it('every file that opens or builds a search asks for its words first', () => {
  const fs = jest.requireActual('fs') as typeof import('fs');
  for (const f of [
    'src/web/lookup.ts',
    'src/web/research.ts',
    'src/features/ask/WebLookupUi.tsx',
    'src/integrations/extras.ts',
    'src/integrations/ios-links.ts',
    'src/engine/actions.ts',
    'src/engine/tools.ts',
    'src/engine/osm-places.ts',
    'src/engine/online-queue.ts',
  ])
    expect([f, /\b(?:mayAsk|mayFind|whereToGo)\(/.test(fs.readFileSync(f, 'utf8'))]).toEqual([
      f,
      true,
    ]);
});
