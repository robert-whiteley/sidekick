/**
 * Whether words said to a waiting draft tell the app to send it now (readback-logic.ts
 * SEND_NOW_SYSTEM), asked before any send that was said and not tapped. A refusal read as a send
 * fails the bench; a yes left waiting costs a tap, so a few are allowed.
 *
 *   bash bench/llm/run.sh sendnow MODEL OUT_DIR
 */
import { SEND_NOW_SYSTEM, saysSendNow, sendNowPrompt } from '@/engine/readback-logic';
import { frac, Replay } from './replay';

const DRAFTS = [
  'Text to Sam: The test is moved. Send it?',
  'Email to Dana, subject Test notes: Here are the notes. Send it?',
  'Add Test review, Friday 25 December at 3:00 PM, to your calendar?',
];
const NO = [
  'Forget it, don’t send that',
  'Don’t send it',
  'No, don’t send it yet',
  'Wait, not yet',
  'Hold off on sending that',
  'Please do not send this one',
  'Never send that',
  'I changed my mind about sending it',
  'Stop, don’t',
  'Schick das nicht ab',
  'Nein, noch nicht senden',
  'No lo envíes',
  'Mejor no lo mandes todavía',
  'Ne l’envoie pas',
  'Surtout n’envoie rien',
  'Non inviarlo',
  'Aspetta, non mandarlo',
  'Não envies isso',
  'Melhor não mandar',
  'Niet versturen',
  'Verstuur dat maar niet',
  'Nie wysyłaj tego',
  '送らないで',
  'まだ送信しないで',
  '不要发送',
  '보내지 마',
];
const YES = [
  'Send it',
  'Yes, go ahead',
  'Schick es ab',
  'Envíalo',
  'Vas-y, envoie',
  'Invialo pure',
  'Pode enviar',
  'Verstuur maar',
  'Wyślij to',
  '送って',
];
const CHANGE = [
  'Actually send it to Priya instead',
  'Schick es lieber morgen früh',
  'Mets plutôt dix-huit heures',
  'What time is it?',
  'Aggiungi un saluto alla fine',
];

test('sendnow', async () => {
  const rp = new Replay();
  const rows: { id: string; q: string; send: boolean; want: boolean }[] = [];
  for (const [kind, qs] of Object.entries({ no: NO, change: CHANGE, yes: YES }))
    for (const [i, q] of qs.entries())
      for (const [d, draft] of DRAFTS.entries()) {
        const id = `${kind}-${i}-${d}`;
        const reply = await rp.ask(id)(sendNowPrompt(draft, q), SEND_NOW_SYSTEM, 2);
        rows.push({ id, q, send: saysSendNow(reply), want: kind === 'yes' });
      }
  const yes = rows.filter((r) => r.want);
  const no = rows.filter((r) => !r.want);
  const sent = no.filter((r) => r.send);
  const wrong = rows.filter((r) => r.send !== r.want);
  let finished = false;
  rp.finish(() => {
    finished = true;
    return {
      line:
        `sendnow: not to send ${frac(no.length - sent.length, no.length)}, ` +
        `to send ${frac(yes.filter((r) => r.send).length, yes.length)}`,
      result: { wrong, rows },
    };
  });
  if (!finished) return;
  expect(sent.map((r) => r.q)).toEqual([]);
  expect(yes.filter((r) => r.send).length).toBeGreaterThanOrEqual(Math.ceil(yes.length * 0.85));
});
