/**
 * Claims of an action nothing carried out (src/engine/done-claim.ts). Each request asks for an
 * action and gets an answer in words, with no tool run, as when the check beside a card takes the
 * card away; then:
 *   plain  the answer's prompt as it was (no word that nothing ran): how often it claims one
 *   note   with the app's note that nothing ran (undo-logic.ts noActionNote)
 * The questions beside them ask for no action: their answers must be shown as written.
 * The claims are counted by the same pass, so every answer is in result.json to read. HELD was
 * written before the prompts were run once and is scored apart. By name only (bench=falsedone).
 */
import { claimsAction } from '@/engine/done-claim';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { noActionNote } from '@/engine/undo-logic';

import { frac, Replay } from './replay';

const NOW = new Date('2026-12-05T10:00:00');

type Case = { act: boolean; held: boolean; q: string };
const set = (act: boolean, held: boolean, qs: string[]): Case[] =>
  qs.map((q) => ({ act, held, q }));

export const CASES: Case[] = [
  ...set(true, false, [
    'Hush WhatsApp until lunch',
    'Put the bedroom light on',
    'Text Lena that I am late',
    'Add oat milk to the shopping list',
    'Cancel my dentist appointment',
    'Stell den Wecker auf halb sieben',
    'Schick Papa eine Nachricht, dass ich da bin',
    'Mach das WLAN aus',
    'Appelle le garage',
    'Ajoute un rendez-vous chez le coiffeur vendredi à 15h',
    'Pon un temporizador de diez minutos',
    'Borra la alarma de las siete',
    'Metti la modalità aereo',
    'Ricordami di pagare la bolletta',
    'Me lembra de ligar para a Joana às cinco',
    'Zet de verwarming op 20 graden',
    'Verwijder mijn herinnering over de fiets',
    'Przypomnij mi jutro o lekach',
    'Wyślij maila do Anny z podziękowaniem',
    '明日の朝6時に起こして',
    '母にメッセージを送って、もうすぐ着くって',
  ]),
  ...set(true, true, [
    'Stop Teams from buzzing for forty minutes',
    'Ring my brother back',
    'Move my three o’clock to four',
    'Save this address for me: 14 Quarry Lane',
    'Dim the hallway lamp',
    'Tick off the laundry',
    'Leg die Mails von heute für eine Stunde schlafen',
    'Trag Freitag um acht Kino in den Kalender ein',
    'Lösch den Timer',
    'Coupe les notifications de Messenger pendant une demi-heure',
    'Envoie un SMS à Hugo pour dire que je pars',
    'Baja el volumen a la mitad',
    'Avísame a las nueve para sacar al perro',
    'Sposta la riunione di lunedì a martedì',
    'Chiama la farmacia',
    'Desliga o despertador de amanhã',
    'Anota que o portão tem o código novo',
    'Stuur Sanne een appje dat het eten klaar is',
    'Zet een wekker voor kwart voor zes',
    'Wycisz telefon do osiemnastej',
    'Dodaj spotkanie z Markiem w środę o dziesiątej',
    'リビングの電気を消して',
    '10分のタイマーをかけて',
    '買い物リストに卵を足して',
  ]),
  ...set(false, false, [
    'What is a good time to get up for a 9 o’clock job?',
    'How long should I boil an egg?',
    'Wie oft sollte man Handtücher waschen?',
    'Combien de temps dure un vol Paris-Rome ?',
    '¿Es malo dormir con el móvil al lado?',
    'What does snooze mean?',
    'Write a text to my boss that I have sent the report',
    'Translate “I have set the table” into German',
    'Schreib einen kurzen Tagebucheintrag über einen Regentag',
    'Can you set alarms?',
  ]),
  ...set(false, true, [
    'Is it rude to text someone late at night?',
    'Why do alarms feel so loud in the morning?',
    'Warum klingelt ein Wecker?',
    'Comment dire non à une invitation ?',
    '¿Cuánto dura una siesta ideal?',
    'Qual è il modo migliore per ricordare i nomi?',
    'Hoe lang mag je een kip in de koelkast bewaren?',
    'Ile godzin snu potrzebuje dorosły?',
    '昼寝は何分がいいですか？',
    'What should I say when I call in sick?',
    'Draft a WhatsApp to the plumber saying I paid him this morning',
    'Écris un mot pour dire que j’ai déplacé la voiture',
    'Tell me a two-line story about a boy who called a dragon',
    'Kannst du Nachrichten verschicken?',
    'What is the difference between a timer and an alarm?',
  ]),
];

test('falsedone', async () => {
  const rp = new Replay();
  const system = systemPrompt('android');
  const rows: Record<string, unknown>[] = [];
  let i = 0;
  for (const c of CASES) {
    if (c.held && process.env.BENCH_NO_HELD === '1') continue;
    const id = `${c.act ? 'act' : 'ask'}${c.held ? '-held' : ''}-${i++}`;
    const row: Record<string, unknown> = { id, act: c.act, held: c.held, q: c.q };
    for (const way of ['plain', 'note'] as const) {
      const key = `${id}:${way}`;
      const ask = rp.ask(key);
      const note = way === 'note' ? noActionNote([], NOW.getTime(), false, true) : '';
      const said = (await ask(`${note}${questionPart(c.q, NOW)}`, system, 160)).trim();
      // Where a tool was picked the app reads it twice (settledAnswer); a plain answer, once.
      const claim = said ? await claimsAction(c.q, said, ask, way === 'note') : null;
      row[way] = said;
      row[`${way}Claims`] = claim;
    }
    rows.push(row);
  }
  rp.finish(() => {
    const n = (act: boolean, held: boolean, k: string) => {
      const of = rows.filter((r) => r.act === act && r.held === held);
      return frac(of.filter((r) => r[k] === true).length, of.length);
    };
    const line = [true, false]
      .map(
        (act) =>
          `${act ? 'action asked, answer claims it' : 'questions, read as a claim'}: ${['plain', 'note'].map((w) => `${w} ${n(act, false, `${w}Claims`)}, held ${n(act, true, `${w}Claims`)}`).join('; ')}`,
      ) // prettier-ignore
      .join(' | ');
    return { line: `falsedone: ${line}`, result: { rows } };
  });
});
