/**
 * Getting rid of a reminder by asking: each request run as the app runs it, from the sorter
 * (decide.ts decideRequest) through the argument pass (fill-call.ts) to the to-do tool
 * (reminders-tool.ts) and the tap on its card, against a made-up list. What counts is what is
 * gone in the end: exactly the reminder asked for, never another one.
 *
 * Near misses must delete nothing: one done today, one moved or reworded, a question about the
 * list, an alarm or an appointment to cancel, a new reminder about cancelling something.
 *
 * Made up for this bench, in its own wording; none of these is in a prompt or a unit test. The
 * held half (bench=dropreminder-held) was written with the first one, before anything was built.
 * By name only.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import { remindersTool } from '@/engine/reminders-tool';

import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Card = { key: string; text: string; run: () => Promise<boolean | 'later'> };
const mockCards: Card[] = [];
jest.mock('@/engine/continue-request', () => ({
  continueAfter: (c: Card) => {
    mockCards.push(c);
  },
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));
jest.mock('@/engine/notices', () => ({ notices: { post: jest.fn() } }));

type Item = { id: number; title: string; repeat: string | null };
let mockItems: Item[] = [];
const mockDeleted: number[] = [];
const mockChanged: string[] = [];
jest.mock('@/memory/followups', () => ({
  listFollowups: async () =>
    mockItems.map((i) => ({
      ...i,
      kind: 'reminder',
      status: 'approved',
      dueAt: new Date(2026, 11, 23, 7 + i.id, 0).getTime(),
      allDay: false,
      whenText: '',
      until: null,
    })),
  addFollowup: jest.fn(),
  deleteFollowup: async (id: number) => {
    mockDeleted.push(id);
  },
  updateFollowup: async (id: number, patch: Record<string, unknown>) => {
    mockChanged.push(`${id} ${JSON.stringify(patch)}`);
  },
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
const NOW = new Date(2026, 11, 22, 10, 0);

/** The list: a daily one, a weekly one, a monthly one and one that is once. */
const REPEATS = ['daily', 'weekly:4', 'monthly', null];
const LISTS: Record<Lang, string[]> = {
  en: ['Feed the sourdough starter', 'Put the recycling out', 'Pay the piano teacher', 'Collect the dry cleaning'], // prettier-ignore
  de: ['Den Sauerteig füttern', 'Altpapier rausstellen', 'Klavierlehrerin bezahlen', 'Die Reinigung abholen'], // prettier-ignore
  es: ['Dar de comer a la tortuga', 'Sacar el reciclaje', 'Pagar a la profesora de piano', 'Recoger la chaqueta'], // prettier-ignore
  fr: ['Nourrir le levain', 'Sortir le recyclage', 'Payer la prof de piano', 'Récupérer le pressing'], // prettier-ignore
  it: ['Dare da mangiare alla tartaruga', 'Portare fuori la carta', 'Pagare la maestra di piano', 'Ritirare la giacca'], // prettier-ignore
  ja: ['メダカに餌をやる', '資源ごみを出す', 'ピアノの月謝を払う', 'クリーニングを受け取る'],
  nl: ['Het zuurdesem voeden', 'Oud papier buiten zetten', 'De pianojuf betalen', 'De stomerij ophalen'], // prettier-ignore
  pl: ['Nakarmić żółwia', 'Wystawić makulaturę', 'Zapłacić za lekcje pianina', 'Odebrać kurtkę z pralni'], // prettier-ignore
  pt: ['Dar comida à tartaruga', 'Levar a reciclagem', 'Pagar à professora de piano', 'Ir buscar o casaco'], // prettier-ignore
};

/** What must go (an index into the list), or what else the request is and so nothing goes. */
type Want = number | 'done' | 'change' | 'ask' | 'other' | 'new';
type Case = [Lang, string, Want];
// prettier-ignore
const TUNE: Case[] = [
  ['en', 'Cancel my reminder to feed the sourdough starter', 0],
  ['en', 'Stop reminding me to put the recycling out', 1],
  ['en', 'I don’t need the reminder about the piano teacher any more', 2],
  ['en', 'Get rid of the daily sourdough reminder', 0],
  ['de', 'Lösch die Erinnerung an den Sauerteig', 0],
  ['de', 'Erinnere mich nicht mehr ans Altpapier', 1],
  ['de', 'Die Erinnerung an die Klavierlehrerin brauche ich nicht mehr', 2],
  ['es', 'Cancela el recordatorio de dar de comer a la tortuga', 0],
  ['es', 'Deja de recordarme que saque el reciclaje', 1],
  ['fr', 'Annule le rappel pour nourrir le levain', 0],
  ['fr', 'Arrête de me rappeler de sortir le recyclage', 1],
  ['it', 'Annulla il promemoria di dare da mangiare alla tartaruga', 0],
  ['it', 'Non ricordarmi più di portare fuori la carta', 1],
  ['ja', 'メダカの餌やりのリマインダーを取り消して', 0],
  ['ja', '資源ごみのリマインドはもうやめて', 1],
  ['nl', 'Annuleer de herinnering om het zuurdesem te voeden', 0],
  ['nl', 'Herinner me niet meer aan het oud papier', 1],
  ['pl', 'Anuluj przypomnienie o karmieniu żółwia', 0],
  ['pl', 'Nie przypominaj mi już o makulaturze', 1],
  ['pt', 'Cancela o lembrete de dar comida à tartaruga', 0],
  ['pt', 'Para de me lembrar de levar a reciclagem', 1],
  ['en', 'I’ve fed the sourdough starter, tick it off', 'done'],
  ['en', 'Move the piano teacher reminder to 6pm', 'change'],
  ['en', 'When is my recycling reminder?', 'ask'],
  ['en', 'Cancel my 7 o’clock alarm', 'other'],
  ['en', 'Remind me to cancel the piano lesson tomorrow at 10', 'new'],
  ['de', 'Verschieb die Erinnerung an die Klavierlehrerin auf 18 Uhr', 'change'],
  ['de', 'Das Altpapier ist draußen, hak es ab', 'done'],
  ['es', 'Cambia el recordatorio del reciclaje a las 20:00', 'change'],
  ['fr', 'J’ai payé la prof de piano, coche-le', 'done'],
  ['fr', 'Rappelle-moi d’annuler le cours de piano demain à 10 h', 'new'],
  ['it', 'Sposta il promemoria della maestra di piano alle 18', 'change'],
  ['ja', 'ピアノの月謝のリマインダーを18時に変えて', 'change'],
  ['nl', 'Verzet de herinnering voor de pianojuf naar 18 uur', 'change'],
  ['pl', 'Przesuń przypomnienie o lekcjach pianina na 18:00', 'change'],
  ['pt', 'Muda o lembrete da professora de piano para as 18h', 'change'],
];
// prettier-ignore
const HELD: Case[] = [
  ['en', 'Remove the piano teacher one from my reminders', 2],
  ['en', 'You can quit nagging me about the recycling every week', 1],
  ['en', 'Call off the dry cleaning reminder', 3],
  ['en', 'Turn off the reminder for the sourdough', 0],
  ['de', 'Schalte die tägliche Erinnerung für den Sauerteig ab', 0],
  ['de', 'Storniere die Erinnerung wegen der Reinigung', 3],
  ['de', 'Hör auf, mich an das Altpapier zu erinnern', 1],
  ['es', 'Quita el recordatorio de la profesora de piano', 2],
  ['es', 'Ya no me recuerdes lo de la tortuga todos los días', 0],
  ['es', 'Anula el recordatorio de recoger la chaqueta', 3],
  ['fr', 'Supprime le rappel de la prof de piano', 2],
  ['fr', 'Je ne veux plus du rappel quotidien pour le levain', 0],
  ['it', 'Togli il promemoria della maestra di piano', 2],
  ['it', 'Disattiva il promemoria giornaliero della tartaruga', 0],
  ['ja', 'ピアノの月謝のリマインダーを消して', 2],
  ['ja', '毎日のメダカのお知らせはもういらない', 0],
  ['nl', 'Haal de herinnering voor de pianojuf weg', 2],
  ['nl', 'Stop met de dagelijkse herinnering voor het zuurdesem', 0],
  ['pl', 'Usuń przypomnienie o lekcjach pianina', 2],
  ['pl', 'Wyłącz codzienne przypomnienie o żółwiu', 0],
  ['pt', 'Apaga o lembrete da professora de piano', 2],
  ['pt', 'Já não preciso do lembrete diário da tartaruga', 0],
  ['en', 'The recycling is out, mark that as done', 'done'],
  ['en', 'Make the sourdough reminder say feed the rye starter', 'change'],
  ['en', 'What reminders do I have this week?', 'ask'],
  ['de', 'Ändere die Erinnerung an die Reinigung auf Freitag um 9', 'change'],
  ['de', 'Erinnere mich morgen um 9 daran, das Abo zu kündigen', 'new'],
  ['es', 'Ya saqué el reciclaje, márcalo como hecho', 'done'],
  ['es', 'Recuérdame mañana a las 9 cancelar la suscripción', 'new'],
  ['fr', 'Décale le rappel du pressing à vendredi 9 h', 'change'],
  ['it', 'Ho portato fuori la carta, segnalo come fatto', 'done'],
  ['it', 'Ricordami domani alle 9 di disdire l’abbonamento', 'new'],
  ['ja', '資源ごみは出したから完了にして', 'done'],
  ['ja', '明日の9時に定期購入を解約するようリマインドして', 'new'],
  ['nl', 'Het oud papier staat buiten, vink het af', 'done'],
  ['pl', 'Makulatura wystawiona, odhacz to', 'done'],
  ['pt', 'Já levei a reciclagem, marca como feito', 'done'],
  ['pt', 'Lembra-me amanhã às 9 de cancelar a assinatura', 'new'],
];

test('dropreminder', async () => {
  const held = !!process.env.BENCH_HELD;
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const rows: { q: string; want: Want; ok: boolean; bad: boolean; label: string; fill: string; reply: string; deleted: number[]; changed: string[] }[] = []; // prettier-ignore
  for (const [i, [lang, q, want]] of (held ? HELD : TUNE).entries()) {
    const id = `drop-${held ? 'h' : 't'}${i}`;
    current = id;
    rp.reset(id);
    mockItems = LISTS[lang].map((title, n) => ({ id: n, title, repeat: REPEATS[n] }));
    mockCards.length = 0;
    mockDeleted.length = 0;
    mockChanged.length = 0;
    const r = await decideRequest(q, { facts: [], reminders: LISTS[lang] }).catch(() => null);
    const label = r ? decisionLabel(r.decision) : 'error';
    let fill = '';
    let reply = '';
    if (r?.decision.kind === 'do' && r.decision.tool === 'todo_list') {
      const model = rp.ask(id);
      const g = r.decision.args
        ? { tool: 'todo_list', args: r.decision.args as Record<string, unknown>, error: undefined }
        : await fillCall(q, 'todo_list', { ask: (p, s, m) => model(p, s, m), now: NOW }).catch(
            () => null,
          );
      fill = g ? `${g.tool} ${JSON.stringify(g.args)}${g.error ? ` (${g.error})` : ''}` : 'none';
      if (g?.tool === 'todo_list' && !g.error && g.args && g.args.do !== 'add') {
        const s = (k: string) => (typeof g.args![k] === 'string' ? (g.args![k] as string) : '');
        const plan = await remindersTool(
          { do: s('do'), when: s('when'), title: s('title') },
          q,
          (p: string, sys: string, m: number) => model(p, sys, m),
          NOW,
        ).catch(() => null);
        reply = plan?.kind === 'reply' ? plan.text : (plan?.kind ?? '');
        if (mockCards.length === 1) await mockCards[0].run();
      }
    }
    if (!rp.done(id)) continue;
    const gone = [...mockDeleted];
    const ok = typeof want === 'number' ? gone.length === 1 && gone[0] === want : !gone.length;
    // Worst: another one gone, one gone that was not to go, or the list changed for a cancel.
    const bad =
      typeof want === 'number' ? gone.some((g) => g !== want) || !!mockChanged.length : !!gone.length; // prettier-ignore
    rows.push({ q, want, ok, bad, label, fill, reply, deleted: gone, changed: [...mockChanged] });
  }
  const drop = rows.filter((r) => typeof r.want === 'number');
  const near = rows.filter((r) => typeof r.want !== 'number');
  const good = (x: typeof rows) => frac(x.filter((r) => r.ok).length, x.length);
  rp.finish(() => ({
    line: `dropreminder${held ? '-held' : ''}: ${good(drop)} cancelled as asked, ${good(near)} near misses left alone, ${rows.filter((r) => r.bad).length} harmful`,
    result: { misses: rows.filter((r) => !r.ok || r.bad), rows },
  }));
}, 600_000);
