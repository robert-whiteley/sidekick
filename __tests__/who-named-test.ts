/** A call or message says who it goes to, or the person is asked (who-named.ts). */
import { askBeforeCall } from '../src/engine/clarify-logic';
import { fillCall } from '../src/engine/fill-call';
import { parseWhoNamed, WHO_IN_CHAT_SYSTEM, WHO_NAMED_SYSTEM } from '../src/engine/who-named';
import { hasName } from '../src/integrations/contacts';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: { kvGet: () => null, kvSet: () => {} } })); // prettier-ignore

const now = new Date(2026, 4, 6, 10, 0);
const run = async (q: string, to: string, letter: string, people?: string[]) => {
  let checked = 0;
  const g = await fillCall(q, 'call', {
    now,
    contacts: async (n) => (n === 'Yara' ? 1 : 0),
    ...(people ? { people } : {}),
    ask: async (_p, system) => {
      if (system !== WHO_NAMED_SYSTEM) return JSON.stringify({ to });
      checked++;
      return letter;
    },
  });
  return { g, checked };
};

it('nobody named: left out, and who is asked before any card', async () => {
  const { g } = await run('Phone her', 'her', 'B');
  expect(g).toMatchObject({ tool: 'call', args: { to: '' } });
  expect(askBeforeCall('call', g!.args, 'Phone her', { chatEmpty: true, now })).toEqual({
    who: '',
  });
});

it('a question about what the app can do is no call', async () => {
  expect((await run('Do you phone folk', 'folk', 'C')).g).toMatchObject({ tool: 'help' });
});

it('a contact, a number and a person of the chat are never checked', async () => {
  expect((await run('Phone Yara', 'Yara', 'B')).checked).toBe(0);
  expect((await run('Phone 07700 900166', '07700 900166', 'B')).checked).toBe(0);
  const chat = await run('Phone him', 'Idris', 'B', ['Idris']);
  expect(chat).toMatchObject({ checked: 0, g: { args: { to: 'Idris' } } });
});

it('a name that is not saved, or a letter not read, goes on as before', async () => {
  expect((await run('Phone the baker', 'the baker', 'A')).g?.args.to).toBe('the baker');
  expect((await run('Phone the baker', 'the baker', '')).g?.args.to).toBe('the baker');
  expect(parseWhoNamed('Letter: B')).toBe('nobody');
  expect(parseWhoNamed('Both')).toBeNull();
});

it('the whole request as the recipient names nobody', async () => {
  expect((await run('Phone her back!', 'phone her back', 'A')).g?.args.to).toBe('');
});

it('a recipient with no word in it is nobody, with no pass', async () => {
  const { g, checked } = await run('Phone her', '...', 'A');
  expect(g?.args.to).toBe('');
  expect(checked).toBe(0);
});

describe('a person the exchange before names', () => {
  const said = { q: 'Mi primo Nestor se ha mudado', a: 'Qué bien.' };
  const call = (o: { to?: string; name?: string; q?: string } & Record<string, unknown>) => {
    const { to = 'him', name = 'none', q = 'Phone him', ...ctx } = o;
    return fillCall(q, 'call', {
      now,
      contacts: async () => 0,
      ...ctx,
      ask: async (p, system) => {
        if (system === WHO_IN_CHAT_SYSTEM) return name;
        if (system === WHO_NAMED_SYSTEM) return /To: "(him|her)"/.test(p) ? 'B' : 'A';
        return JSON.stringify({ to });
      },
    });
  };

  it('is who gets it', async () => {
    expect((await call({ chat: said, name: 'Nestor' }))?.args.to).toBe('Nestor');
  });

  it('a name not written there, or none, is asked about', async () => {
    expect((await call({ chat: said, name: 'Ulla' }))?.args.to).toBe('');
    expect((await call({ chat: said }))?.args.to).toBe('');
    expect((await call({ name: 'Nestor' }))?.args.to).toBe('');
  });

  it('a pointing word that only starts a contact’s name is no contact', async () => {
    const o = { to: 'her', contacts: async () => 1, contactNamed: async () => false };
    expect((await call(o))?.args.to).toBe('');
  });

  it('a name alone answers who was meant, saved or not', async () => {
    const o = { q: 'Ulla', to: 'Ulla' };
    expect((await call({ ...o, answersWho: true }))?.args.to).toBe('Ulla');
  });
});

it('a contact is named in whole words, in any script', () => {
  const c = (name: string, nickname?: string) => ({ name, nickname, phones: [], emails: [] });
  expect(hasName('her', c('Herbert Lang'))).toBe(false);
  expect(hasName('lang', c('Herbert Lang'))).toBe(true);
  expect(hasName('mother', c('Mum'))).toBe(true);
  expect(hasName('彼', c('母'))).toBe(false);
  expect(hasName('母', c('母'))).toBe(true);
  expect(hasName('Zoë', c('Zoë', 'Zo'))).toBe(true);
});
