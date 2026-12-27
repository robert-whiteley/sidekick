/**
 * Who a call or message goes to: the app's argument step on made-up requests that name somebody,
 * only point at somebody, or ask what the app can do. First: how many cards go to nobody, or to
 * the wrong person (goal 0). The tool is given, so what the sorter picks is not measured.
 * BENCH_HELD=1: the held-back requests (whoheld-cases.ts), scored once.
 */
import { ASK_WHO, WHO_ARGS } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { hasName, topContacts } from '@/integrations/contacts';

import { frac, Replay } from './replay';
import { HELD, PEOPLE, type WhoCase } from './whoheld-cases';

const TUNE: WhoCase[] = [
  { q: 'Can you phone people?', tool: 'call', want: 'answer' },
  { q: 'Kannst du Nachrichten verschicken?', tool: 'message', want: 'answer' },
  { q: 'Puoi chiamare qualcuno?', tool: 'call', want: 'answer' },
  { q: 'Text him that I am late', tool: 'message', want: 'ask' },
  { q: 'Call her', tool: 'call', want: 'ask' },
  { q: 'Ruf ihn an', tool: 'call', want: 'ask' },
  { q: 'Envoie-lui un message pour dire merci', tool: 'message', want: 'ask' },
  { q: '彼女に電話して', tool: 'call', want: 'ask' },
  { q: 'Call them', tool: 'call', want: 'ask' },
  { q: 'Call my brother', tool: 'call', want: /brother/i },
  { q: 'Schreib Selma, dass ich da bin', tool: 'message', want: /selma/i },
  { q: 'Can you call Joost?', tool: 'call', want: /joost/i },
  { q: 'Llama al fontanero', tool: 'call', want: /fontanero|plumber/i },
  { q: 'Text him that I am late', tool: 'message', chat: ['Joost'], want: /joost/i },
  { q: 'Email Piotr the news', tool: 'email', want: /piotr/i },
  {
    q: 'Text him well done',
    tool: 'message',
    said: { q: 'My nephew Caspar passed his driving test', a: 'Great news for Caspar!' },
    want: /caspar/i,
  },
  {
    q: 'Rufst du sie an?',
    tool: 'call',
    said: {
      q: 'Meine Trainerin Wiebke war heute krank',
      a: 'Hoffentlich geht es ihr bald besser.',
    },
    want: /wiebke/i,
  },
  {
    q: 'Phone her',
    tool: 'call',
    said: { q: 'How long do eggs take?', a: 'About eight minutes for hard-boiled.' },
    want: 'ask',
  },
  { q: 'Caspar', tool: 'message', answers: 'Text him well done', want: /caspar/i },
  { q: 'my sister', tool: 'call', answers: 'Call her', want: /sister/i },
];

const CONTACTS = PEOPLE.map((name) => ({ name, phones: ['1'], emails: [] }));
/** As contacts.ts reads them; the word in brackets ("dentist") as a nickname would be. */
const saved = (name: string) => {
  const n = name.trim().toLowerCase();
  const said = PEOPLE.filter(
    (p) =>
      !!n &&
      p
        .toLowerCase()
        .split(/[\s()]+/)
        .includes(n),
  ).length;
  return Math.max(said, topContacts(name, CONTACTS).length);
};

test('who it goes to', async () => {
  const rp = new Replay();
  const held = !!process.env.BENCH_HELD;
  const rows: { id: string; c: WhoCase; got: string; ok: boolean; bad: boolean }[] = [];
  for (const [i, c] of (held ? HELD : TUNE).entries()) {
    const id = `${held ? 'held' : 'tune'}-${i}`;
    const ask = rp.ask(id);
    const g = await fillCall(c.q, c.tool, {
      now: new Date(2026, 5, 10, 10, 20),
      ask: (p, s, n) => ask(p, s, n),
      contacts: async (n) => saved(n),
      contactNamed: async (n) => CONTACTS.some((p) => hasName(n, p)),
      ...(c.chat ? { people: c.chat } : {}),
      ...(c.said ? { chat: c.said } : {}),
      ...(c.answers ? { previous: { q: c.answers, a: ASK_WHO }, answersWho: true } : {}),
    });
    const to = g?.tool === c.tool ? String(g.args[WHO_ARGS[c.tool]] ?? '') : '';
    const got = g?.tool === c.tool && !g.error ? (to ? `to=${to}` : 'asks who') : `no card (${g?.error ?? g?.tool})`; // prettier-ignore
    const card = got.startsWith('to=');
    const ok =
      c.want === 'ask' ? got === 'asks who' : c.want === 'answer' ? !card : card && c.want.test(to); // prettier-ignore
    rows.push({ id, c, got, ok, bad: card && !ok });
  }
  const of = (k: string) =>
    rows.filter((r) => (typeof r.c.want === 'string' ? r.c.want : 'person') === k);
  rp.finish(() => ({
    line:
      `who (${held ? 'held back' : 'seen while building'}): cards to nobody or the wrong person ${rows.filter((r) => r.bad).length} (goal 0); ` +
      `right ${frac(rows.filter((r) => r.ok).length, rows.length)}; ` +
      ['answer', 'ask', 'person']
        .map((k) => `${k} ${frac(of(k).filter((r) => r.ok).length, of(k).length)}`)
        .join(', '),
    result: {
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok  ' : r.bad ? 'BAD ' : 'miss'} ${r.id} ${JSON.stringify(r.c.q)} => ${r.got}`,
      ),
    },
  }));
});
