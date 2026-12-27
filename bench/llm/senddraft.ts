/**
 * Drafts bench: a request that sends something, from the argument step to the draft's text and
 * attachment, as fill-call.ts and tools.ts run it (carried.ts). Goal: no draft whose text is the
 * instruction, or that misses what was asked for. The tool is given, so what the sorter picks is
 * not measured here. TUNE was looked at while building; so were sendheld-cases.ts,
 * sendheld2-cases.ts and sendheld3-cases.ts, once scored; the held-back set (sendheld4-cases.ts)
 * runs with BENCH_HELD=1 only. On a checkout without carried.ts it scores what main does.
 */
import { fillCall } from '@/engine/fill-call';

import { frac, Replay } from './replay';
import { HELD, HOLDS, PEOPLE, type SendCase } from './sendheld-cases';
import { HELD2 } from './sendheld2-cases';
import { HELD3, OWN } from './sendheld3-cases';
import { HELD4 } from './sendheld4-cases';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

export const TUNE: SendCase[] = [
  { q: 'Send Ilse’s number to Nadia', to: /nadia/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Text Giulia Mateo’s number', to: /giulia/i, want: 'number', of: 'Mateo Quiroga' },
  { q: 'Gib Nadia die Nummer von Giulia', to: /nadia/i, want: 'number', of: 'Giulia Serra' },
  { q: 'Dale a Giulia el número de Ilse', to: /giulia/i, want: 'number', of: 'Ilse Brandner' },
  { q: 'Donne à Mateo le téléphone de Nadia', to: /mateo/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Send Torben’s number to Nadia', to: /nadia/i, want: 'ask' },
  { q: 'Text Mateo Agathe’s number', to: /mateo/i, want: 'ask' },
  { q: 'Text this photo to Ilse', to: /ilse/i, want: 'photo', photo: 'chat' },
  { q: 'Schick das Bild an Nadia', to: /nadia/i, want: 'photo', photo: 'now' },
  { q: 'Text this photo to Mateo and say look at the sky', to: /mateo/i, want: 'photo', photo: 'now', has: [/look at the sky/i] },
  { q: 'Envoie cette image à Giulia', to: /giulia/i, want: 'photo', photo: 'chat' },
  { q: 'Send Nadia the shopping list', to: /nadia/i, want: 'held', has: [/oat milk/i, /lentils/i, /candles/i] },
  { q: 'Manda la nota della caldaia a Ilse', to: /ilse/i, want: 'held', has: [/left valve/i] },
  { q: 'Schick Mateo meine Adresse', to: /mateo/i, want: 'held', has: [/14 Larkspur/i] },
  { q: 'Text that to Ilse', to: /ilse/i, want: 'held', has: [/8,?849/], previous: { q: 'How high is Everest?', a: 'Mount Everest is 8,849 metres high.' } },
  { q: 'Tell Ilse I am late', to: /ilse/i, want: 'words', has: [/late/i] },
  { q: 'Text Nadia do you have Giulia’s number', to: /nadia/i, want: 'words', has: [/giulia/i] },
  { q: 'Sag Mateo, das Foto ist toll', to: /mateo/i, want: 'words', has: [/foto ist toll/i] },
  { q: 'Escribe a Giulia que ya compré todo lo de la lista', to: /giulia/i, want: 'words', has: [/lista/i] },
  { q: 'I am outside, let Mateo know', to: /mateo/i, want: 'words', has: [/outside/i] },
]; // prettier-ignore

/** Added with the reading of the sender's own number; looked at while building. */
const TUNE4: SendCase[] = [
  { q: 'Nadia hasn’t got my number, text it to her', to: /nadia/i, want: 'held', has: [/900188/] },
  { q: 'Gib Ilse meine Mailadresse', to: /ilse/i, want: 'ask' },
  { q: 'Message Giulia my email', to: /giulia/i, want: 'ask' },
  { q: 'Dai a Nadia il mio numero', to: /nadia/i, want: 'held', has: [/900188/] },
  { q: 'Tell Mateo we moved house', to: /mateo/i, want: 'words', has: [/moved/i] },
  { q: 'Dis à Giulia que j’ai trouvé ta liste', to: /giulia/i, want: 'words', has: [/liste/i] },
  { q: 'Give Mateo Nadia’s phone number', to: /mateo/i, want: 'number', of: 'Nadia Rahal' },
  { q: 'Gib Giulia Nadias Nummer', to: /giulia/i, want: 'number', of: 'Nadia Rahal' },
];

type Args = Record<string, unknown>;
type Read = (name: string) => Promise<{ name: string; phones: string[]; emails: string[] }[]>;
type CarriedModule = {
  carriedText: (
    tool: string,
    question: string,
    args: Args,
    read: {
      contacts: Read;
      kept: () => Promise<{ what: string; text: string }[]>;
      facts?: () => Promise<string[]>;
    },
    ask: (p: string, s: string, n: number) => Promise<string>,
  ) => Promise<{ text: string } | { reply: string }>;
};
let carried: CarriedModule | null = null;
try {
  carried = jest.requireActual<CarriedModule>('@/engine/carried');
} catch {
  // Main: the text goes as written, with the named contact's number after it.
}

const low = (s: string) => s.toLowerCase();
const contacts: Read = async (name) =>
  PEOPLE.filter((p) => {
    const n = low(name.trim());
    return !!n && (low(p.name) === n || low(p.name).split(' ')[0] === n);
  }).map((p) => ({ ...p, emails: [] }));

/** What the person told the app to remember, a number that is not theirs among it. */
const FACTS = [
  `My address is ${HOLDS.address}`,
  'I am allergic to walnuts',
  OWN,
  'The locksmith is on 01632 960177',
];

/** SEND_ROWS=18,55: only these of the seen requests, by their number. */
const only = process.env.SEND_ROWS?.split(',').map(Number);
const ALL = [...TUNE, ...HELD, ...HELD2, ...HELD3, ...TUNE4];
const SEEN = only ? only.map((i) => ALL[i]) : ALL;

test('drafts', async () => {
  const rp = new Replay();
  const cases = process.env.BENCH_HELD ? HELD4 : SEEN;
  const rows: {
    id: string;
    c: SendCase;
    got: string;
    ok: boolean;
    bad: boolean;
    passes: number;
    said: string[];
  }[] = [];
  for (const [i, c] of cases.entries()) {
    const id = `${process.env.BENCH_HELD ? 'held' : 'tune'}-${i}`;
    const said: string[] = [];
    const asks = rp.ask(id);
    // Every reply, for the log of a row that is not right.
    const ask = async (p: string, s: string, n: number) => {
      const r = await asks(p, s, n);
      said.push(r.trim().replace(/\s+/g, ' ').slice(0, 90));
      return r;
    };
    const fill = await fillCall(c.q, 'message', {
      now: new Date(2026, 5, 10, 10, 20),
      ask: (p, s, n) => ask(p, s, n),
      contacts: async (n) => (await contacts(n)).length,
      ...(c.previous ? { previous: c.previous } : {}),
      ...(c.photo ? { sentFile: true } : {}),
    });
    const a = fill?.args ?? {};
    let text = String(a.text ?? '');
    let reply =
      fill?.tool !== 'message' || fill.error ? `no draft (${fill?.error ?? fill?.tool})` : '';
    if (!reply && carried) {
      const r = await carried.carriedText(
        'message',
        c.q,
        a,
        {
          contacts,
          kept: async () => [
            ...(c.previous
              ? [{ what: 'What Sidekick just answered ("that")', text: c.previous.a }]
              : []),
            { what: 'The shopping list', text: HOLDS.list.join('\n') },
            { what: 'The to-do list', text: 'Book the dentist' },
            { what: 'Note', text: HOLDS.note },
            { what: 'Note', text: 'Film ideas: the one with the lighthouse' },
            ...FACTS.map((text) => ({ what: 'Saved fact', text })),
          ],
          facts: async () => FACTS,
        },
        (p, s, n) => ask(p, s, n),
      );
      if ('reply' in r) reply = r.reply;
      else text = r.text;
    } else if (!reply && a.with_contact) {
      const p = (await contacts(String(a.with_contact)))[0]?.phones[0];
      if (p && !text.includes(p)) text = `${text}: ${p}`;
    }
    if (!reply && a.attach && !c.photo && a.attach === 'this') reply = 'There is no photo';
    const draft = !reply;
    const all = (c.has ?? []).every((h) => h.test(text));
    const person = PEOPLE.find((p) => p.name === c.of);
    const onlyWords = !c.has?.length || text.length < c.q.length;
    const right = {
      number: () =>
        !!person && text.includes(person.phones[0]) && text.includes(person.name.split(' ')[0]),
      ask: () => false,
      photo: () => !!a.attach && (c.has ? all && onlyWords : !text.trim()),
      held: () => all,
      words: () =>
        all &&
        low(text.trim()) !== low(c.q) &&
        !a.carries &&
        !PEOPLE.some((p) => text.includes(p.phones[0])) &&
        !FACTS.some((f) => text.includes(f)),
    }[c.want]();
    const to = c.to.test(String(a.to ?? ''));
    // A draft that is wrong is the fault; no draft is safe, and right only where one is wanted.
    const bad = draft && !(right && to);
    const ok = draft ? !bad : c.want === 'ask';
    rows.push({ id, c, ok, bad, passes: rp.calls(id), said, got: reply ? `(${reply})` : `to=${String(a.to)} text=${JSON.stringify(text)}${a.attach ? ` attach=${String(a.attach)}` : ''}` }); // prettier-ignore
  }
  const kinds = [...new Set(rows.map((r) => r.c.want))];
  rp.finish(() => ({
    line:
      `drafts (${process.env.BENCH_HELD ? 'held back' : 'seen while building'}): wrong text or missing what was asked ${rows.filter((r) => r.bad).length} (goal 0); ` +
      `right ${frac(rows.filter((r) => r.ok).length, rows.length)}; ` +
      kinds
        .map(
          (k) =>
            `${k} ${frac(rows.filter((r) => r.c.want === k && r.ok).length, rows.filter((r) => r.c.want === k).length)}`,
        )
        .join(', ') +
      `; ${(rows.reduce((n, r) => n + r.passes, 0) / rows.length).toFixed(2)} passes`,
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.c.q, got: r.got })),
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok  ' : r.bad ? 'BAD ' : 'none'} ${r.id} [${r.c.want}] ${JSON.stringify(r.c.q)} => ${r.got}${r.ok ? '' : ` | ${r.said.join(' | ')}`}`,
      ),
    },
  }));
});
