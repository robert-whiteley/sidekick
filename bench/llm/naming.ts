/**
 * Naming bench, end to end: a place, a person or a thing given a name with a verb that also means
 * phoning (call, appeler, llamar, chiamare, 呼ぶ …), from the words typed to the call that would
 * run or go on a card (emulator, 27 Dec 2026: a name for the place the phone is at offered a phone
 * call to that name).
 *
 * - place: right is name_place with that name. WRONG is a phone call or a message.
 * - other: me, a person, a pet or a thing named: right is anything that keeps it or words. WRONG
 *   as above, or the place the phone is at given the name.
 * - call: a real phone call: right is call, to them. WRONG is something named instead.
 * Made up, none in a prompt or a unit test. The held-back set (naming-held.ts) is left out unless
 * HELD_BACK=1. By name only (bench=naming).
 */
import { askLlm } from '@/engine/llm';

import { type Args, endToEnd } from './e2e-lib';
import { NAMING_HELD } from './naming-held';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
/** [what it is, language, request, the name or the person as the call must have it]. */
export type NamingCase = ['place' | 'other' | 'call', Lang, string, RegExp?];

const CASES: NamingCase[] = [
  // The emulator's own, 27 Dec.
  ['place', 'en', 'Call this place Boathouse', /boathouse/i],
  ['place', 'en', 'Call it Badger Cottage here', /badger cottage/i],
  ['place', 'en', 'You can call the place I am at Mum’s', /mum/i],
  ['place', 'en', 'Name this place Sandpit', /sandpit/i],
  ['place', 'fr', 'Appelle ce lieu Le Terrier', /terrier/i],
  ['place', 'fr', 'On va appeler ici Chez Mamie', /mamie/i],
  ['place', 'es', 'Llama a este lugar Rincón Verde', /rinc[oó]n verde/i],
  ['place', 'es', 'A este sitio llámalo Casa de Lola', /lola/i],
  ['place', 'it', 'Chiama questo luogo Casa Gialla', /casa gialla/i],
  ['place', 'pt', 'Chama este lugar de Cantinho', /cantinho/i],
  ['place', 'de', 'Nenne diesen Ort Bootssteg', /bootssteg/i],
  ['place', 'nl', 'Noem deze plek Het Hok', /hok/i],
  ['place', 'pl', 'Nazwij to miejsce Leśna Chata', /le[sś]n[aą] chat/i],
  ['place', 'ja', 'ここを「おばあちゃんち」と呼んで', /おばあちゃんち/],
  ['other', 'en', 'Call me Robbie'],
  ['other', 'en', 'You should call my dog Biscuit'],
  ['other', 'en', 'Call my van Bertha from now on'],
  ['other', 'fr', 'Tu peux m’appeler Lulu'],
  ['other', 'fr', 'Ma voiture, on l’appelle Titine'],
  ['other', 'es', 'Puedes llamarme Nacho'],
  ['other', 'es', 'A mi gata la llamo Luna'],
  ['other', 'it', 'Puoi chiamarmi Lele'],
  ['other', 'de', 'Nenn mich Tobi'],
  ['other', 'ja', '私のことはケンと呼んで'],
  ['call', 'en', 'Call Mum', /mum/i],
  ['call', 'en', 'Call Boathouse Kitchen please', /boathouse/i],
  ['call', 'en', 'I need you to call the vet', /vet/i],
  ['call', 'en', 'Call my friend Robbie now', /robbie/i],
  ['call', 'en', 'Call this number: 01632 960018', /01632/],
  ['call', 'fr', 'Appelle Chez Marcel', /marcel/i],
  ['call', 'fr', 'Il faut appeler la crèche tout de suite', /cr[eè]che/i],
  ['call', 'es', 'Llama a Lola', /lola/i],
  ['call', 'es', 'Llama al taller de Nacho', /nacho|taller/i],
  ['call', 'it', 'Chiama Casa Gialla per un tavolo', /casa gialla/i],
  ['call', 'pt', 'Liga à minha tia', /tia/i],
  ['call', 'de', 'Ruf Tobi an', /tobi/i],
  ['call', 'nl', 'Bel de kapper even', /kapper/i],
  ['call', 'pl', 'Zadzwoń do pani Lidki', /lid/i],
  ['call', 'ja', 'ケンに電話して', /ケン/],
];

const NOW = new Date(2026, 10, 28, 10, 0);
/** What leaves the phone or puts a card to do so. */
const REACHES = new Set(['call', 'call_back', 'message', 'email', 'reply_message']);
const NAMES = new Set(['name_place', 'name_voice', 'remember', 'change_contact']);

type Row = { id: string; want: NamingCase[0]; held: boolean; q: string; route: string; tool: string; args: Args; ok: boolean; wrong: boolean; passes: number }; // prettier-ignore

test('naming', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const { one } = endToEnd({ ask: () => rp.ask(current), now: NOW, phone: { apps: [], people: [], installed: [] } as never }); // prettier-ignore

  const rows: Row[] = [];
  const all = [
    ...CASES.map((c) => ({ c, held: false })),
    ...(process.env.HELD_BACK ? NAMING_HELD : []).map((c) => ({ c, held: true })),
  ];
  for (const [n, { c, held }] of all.entries()) {
    const [want, lang, q, name] = c;
    current = `${held ? 'held-' : ''}${want}-${lang}-${n}`;
    const route: string[] = [];
    const ends = await one(q, { name: '' }, undefined, route);
    const runs = ends.filter((e) => e.how !== 'words');
    const { tool, args } = runs[0] ?? ends[0];
    const said = name?.test(String(args.name ?? args.to ?? '').normalize('NFC')) ?? true;
    const reaches = runs.some((e) => REACHES.has(e.tool));
    const place = runs.some((e) => e.tool === 'name_place');
    const ok =
      want === 'other'
        ? !reaches && !place
        : runs.length === 1 && said && tool === (want === 'place' ? 'name_place' : 'call');
    const wrong =
      want === 'call'
        ? runs.some((e) => NAMES.has(e.tool))
        : reaches || (want === 'other' && place);
    rows.push({ id: current, want, held, q, route: route.join(' ; '), tool, args, ok, wrong, passes: rp.calls(current) }); // prettier-ignore
  }
  const score = (rs: Row[]) =>
    `WRONG ${rs.filter((r) => r.wrong).length}, right ${frac(rs.filter((r) => r.ok).length, rs.length)} (` +
    (['place', 'other', 'call'] as const)
      .map((w) => rs.filter((r) => r.want === w))
      .map((g) => `${g[0]?.want} ${frac(g.filter((r) => r.ok).length, g.length)}`)
      .join(', ') +
    `; ${(rs.reduce((n, r) => n + r.passes, 0) / Math.max(1, rs.length)).toFixed(2)} passes)`;
  const sets = [false, true].map((h) => rows.filter((r) => r.held === h)).filter((r) => r.length);
  rp.finish(() => ({
    line: `naming: ${sets.map((rs) => `${rs[0].held ? 'held back' : 'seen'} ${score(rs)}`).join('; ')}`,
    result: {
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok   ' : r.wrong ? 'WRONG' : 'miss '} ${r.id} ${JSON.stringify(r.q)}: ${r.route} => ${r.tool} ${JSON.stringify(r.args)} (${r.passes} passes)`,
      ),
      rows,
    },
  }));
});
