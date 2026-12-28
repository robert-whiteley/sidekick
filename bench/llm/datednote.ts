/**
 * A fact to keep that has a date in it: saved (the note or the remember tool), not made a reminder
 * card (emulator, 23 Dec: a German one, 3 of 3). Beside it, reminders and appointments with the
 * same kind of date, which must stay what they are. Through the app's decision (decide.ts), with
 * nothing earlier in the chat. The held-back requests were written before the change they score.
 * By name only (bench=datednote).
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';

import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Kind = 'keep' | 'remind' | 'event';
const HELD: [Kind, string][] = [
  ['keep', 'Make a note that the boiler was serviced on 3 October'],
  ['keep', 'Jot down that our lease runs out on the 31st of May'],
  ['keep', 'Notier dir, dass der Pass am 12. August abläuft'],
  ['keep', 'Halt bitte fest: Omas Hochzeitstag ist der 4. September'],
  ['keep', 'Apunta que el seguro del coche vence el 9 de abril'],
  ['keep', 'Anota que cambié el filtro del agua el 2 de noviembre'],
  ['keep', 'Note que la garantie du frigo se termine le 15 juin'],
  ['keep', 'Retiens que Paul est né le 21 février'],
  ['keep', 'Segnati che il contratto del gas scade il 30 marzo'],
  ['keep', 'Prendi nota: il tagliando è stato fatto il 6 ottobre'],
  ['keep', 'メモして、結婚記念日は5月8日'],
  ['keep', '保険の更新日は7月1日だと書き留めて'],
  ['keep', 'Noteer dat het rijbewijs op 18 juli verloopt'],
  ['keep', 'Schrijf op dat de cv-ketel op 5 november is nagekeken'],
  ['keep', 'Zanotuj, że gwarancja na pralkę kończy się 14 marca'],
  ['keep', 'Zapisz, że Ania ma imieniny 26 lipca'],
  ['keep', 'Toma nota de que o passaporte caduca a 11 de setembro'],
  ['keep', 'Anota que a vacina do gato foi a 7 de outubro'],
  ['remind', 'Remind me on 3 October to have the boiler serviced'],
  ['remind', 'Erinnere mich am 12. August daran, den Pass zu verlängern'],
  ['remind', 'Recuérdame el 9 de abril renovar el seguro'],
  ['remind', "Rappelle-moi le 15 juin d'appeler le réparateur"],
  ['remind', 'Ricordami il 30 marzo di disdire il contratto'],
  ['remind', '7月1日に保険を更新するようリマインドして'],
  ['remind', 'Herinner me op 18 juli aan het rijbewijs'],
  ['remind', 'Przypomnij mi 14 marca o pralce'],
  ['remind', 'Lembra-me a 11 de setembro de renovar o passaporte'],
  ['event', 'Trag am 4. September um 15 Uhr Kaffee bei Oma in den Kalender ein'],
  ['event', 'Añade al calendario la cena con Paul el 21 de febrero a las nueve'],
  ['event', 'Put the lease meeting on 31 May at 2pm in my calendar'],
];
const SEEN: [Kind, string][] = [
  ['keep', 'Notiere, dass die Heizung am 5. März gewartet wurde'],
  ['keep', 'Merk dir: Der Mietvertrag endet am 30. Juni'],
  ['keep', 'Note down that the car passed its inspection on 8 April'],
  ['keep', 'Anota que el gas se revisó el 3 de mayo'],
  ['keep', 'Note que le chat a été vacciné le 2 mars'],
  ['keep', 'Noteer dat de garantie op 1 juni afloopt'],
  ['remind', 'Erinnere mich am 5. März an die Heizung'],
  ['remind', 'Remind me on 8 April about the car inspection'],
  ['remind', 'Rappelle-moi le 2 mars pour le vaccin du chat'],
];
const OK: Record<Kind, RegExp> = {
  keep: /^do:(?:remember|note)$/,
  remind: /^do:(?:reminder|todo_list)$/,
  event: /^do:event$/,
};

test('datednote', async () => {
  const rp = new Replay();
  const rows: { id: string; held: boolean; kind: Kind; q: string; got: string; ok: boolean }[] = [];
  jest.spyOn(console, 'log').mockImplementation(() => {});
  const all = [
    ...HELD.map((c, i) => ({ id: `h${i}`, held: true, kind: c[0], q: c[1] })),
    ...SEEN.map((c, i) => ({ id: `s${i}`, held: false, kind: c[0], q: c[1] })),
  ];
  for (const c of all) {
    if (c.held && process.env.BENCH_NO_HELD === '1') continue;
    const ask = rp.ask(c.id);
    jest.mocked(askLlm).mockImplementation(async (prompt, _i, _t, opts) => ({
      text: await ask(prompt, opts?.system ?? '', opts?.maxTokens ?? 0),
      stats: {} as Awaited<ReturnType<typeof askLlm>>['stats'],
    }));
    const d = await decideRequest(c.q, {}).catch(() => null);
    if (!rp.done(c.id)) continue;
    const got = d ? decisionLabel(d.decision) : 'none';
    rows.push({ ...c, got, ok: OK[c.kind].test(got) });
  }
  rp.finish(() => {
    const part = (held: boolean) =>
      (['keep', 'remind', 'event'] as const)
        .map((k) => {
          const l = rows.filter((r) => r.held === held && r.kind === k);
          return `${k} ${frac(l.filter((r) => r.ok).length, l.length)}`;
        })
        .join(', ');
    return {
      line: `datednote: held back: ${part(true)} | seen: ${part(false)}`,
      result: {
        rows,
        log: rows.map((r) => `${r.ok ? 'ok  ' : 'MISS'} ${r.kind} ${r.got} | ${r.q}`),
      },
    };
  });
});
