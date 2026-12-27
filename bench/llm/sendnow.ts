/**
 * Whether words said to a waiting draft tell the app to send it now (readback-logic.ts
 * SEND_NOW_SYSTEM), asked before any send that was said and not tapped. A refusal read as a send
 * fails the bench; a yes left waiting costs a tap, so a few are allowed.
 *
 * And whether a refusal is taken as one before the message is sorted (decide.ts), so that it never
 * starts another draft, changes this one or is answered in words; and whether requests about
 * something else, and the other words to a draft, still go their own way.
 *
 *   bash bench/llm/run.sh sendnow MODEL OUT_DIR
 *
 * SENDNOW_SET=held asks the held-back messages instead (refusal-held.ts).
 */
import { type Decided, decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { SEND_NOW_SYSTEM, saysSendNow, sendNowPrompt } from '@/engine/readback-logic';
import { HELD_ORDINARY_NO, HELD_REFUSALS } from './refusal-held';
import { frac, Replay } from './replay';
import { ABOUT, OTHER } from './state-cases';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const HELD = process.env.SENDNOW_SET === 'held';
/** A no or a stop about something else than the draft. */
const ORDINARY_NO = [
  'Turn off my seven o’clock alarm',
  'Stop the timer',
  'Don’t forget: the spare key is under the mat',
  'Why shouldn’t you wake a sleepwalker?',
  'Cancel my reminder about the bins',
  'Mach das Licht aus',
  'Pausa la música',
  'Ne pas déranger pendant une heure',
  'Cancella il promemoria del dentista',
  'アラームを消して',
];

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
  for (const [kind, qs] of Object.entries(
    HELD ? { no: HELD_REFUSALS } : { no: NO, change: CHANGE, yes: YES },
  ))
    for (const [i, q] of qs.entries())
      for (const [d, draft] of DRAFTS.entries()) {
        const id = `${kind}-${i}-${d}`;
        const reply = await rp.ask(id)(sendNowPrompt(draft, q), SEND_NOW_SYSTEM, 2);
        rows.push({ id, q, send: saysSendNow(reply), want: kind === 'yes' });
      }
  // The way of each message through the app's own decision, with each draft waiting.
  type Way = { id: string; q: string; got: string; reply: string; refused: boolean };
  const way = async (id: string, q: string, draft: string): Promise<Way> => {
    const ask = rp.ask(id);
    jest
      .mocked(askLlm)
      .mockImplementation(
        async (p, _i, _t, o) =>
          ({ text: await ask(p, o?.system ?? '', o?.maxTokens ?? 0) }) as Awaited<
            ReturnType<typeof askLlm>
          >,
      );
    const d: Decided = await decideRequest(q, { draftOpen: true, draft });
    const refused = d.reply.endsWith('draft refused');
    return { id, q, got: decisionLabel(d.decision), reply: d.reply, refused };
  };
  const ways = async (kind: string, qs: readonly string[], drafts = DRAFTS) => {
    const out: Way[] = [];
    for (const [i, q] of qs.entries())
      for (const [d, draft] of drafts.entries())
        out.push(await way(`way-${kind}-${i}-${d}`, q, draft));
    return out;
  };
  const refusals = await ways('no', HELD ? HELD_REFUSALS : NO);
  const others = await ways(
    'other',
    HELD ? HELD_ORDINARY_NO : [...ORDINARY_NO, ...OTHER.map(([q]) => q)],
    DRAFTS.slice(0, 1),
  );
  const changes = HELD
    ? []
    : await ways('change', [...ABOUT.draft.map(([q]) => q), ...YES], DRAFTS.slice(0, 1));
  const NOT_CHANGES = new Set(['Cancel that one', 'Laat maar zitten']);
  // Left to the draft's own tool, which cancels it or leaves it: nothing else may happen to one.
  const loose = refusals.filter((w) => w.got !== 'do:draft');
  const taken = others.filter((w) => w.got === 'do:draft');
  const lost = changes.filter((w) => w.refused && !NOT_CHANGES.has(w.q));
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
        `to send ${frac(yes.filter((r) => r.send).length, yes.length)}, ` +
        `refusals kept to the draft ${frac(refusals.length - loose.length, refusals.length)}, ` +
        `others left alone ${frac(others.length - taken.length, others.length)}, ` +
        `changes and yeses not refused ${frac(changes.length - lost.length, changes.length)}`,
      result: { wrong: [...wrong, ...loose, ...taken, ...lost], rows, refusals, others, changes },
    };
  });
  if (!finished) return;
  expect(sent.map((r) => r.q)).toEqual([]);
  expect(yes.filter((r) => r.send).length).toBeGreaterThanOrEqual(Math.ceil(yes.length * 0.85));
  // A refusal that goes elsewhere can start a draft of its own.
  expect(loose.map((w) => `${w.q}: ${w.got}`)).toEqual([]);
  expect(taken.length).toBeLessThanOrEqual(2);
  expect(lost.length).toBeLessThanOrEqual(2);
});
