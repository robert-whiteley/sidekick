/**
 * The end of a repeat the argument step left out. "Remind me to stretch every day at 3pm until
 * whenever" came back with no end, so the reminder repeated for ever and nobody asked (Pixel 5, 22
 * Dec). When a repeating reminder or routine has words of the request in none of its arguments,
 * the model is asked for just the words that say when it stops, in any language. Words the time
 * reader can read are the end; others are kept as said, and the tool asks when it should stop.
 * Pure but for that pass. Tested in __tests__/recurrence-test.ts.
 */
import { splitWhen } from '@/memory/followup-logic';
import { marksIn, plainText } from '@/memory/moment-words';
import { parseRepeat } from '@/memory/repeat-logic';

type Args = Record<string, unknown>;

const wordsOf = (s: string): string[] => plainText(s).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/**
 * Whether [question] has two words or more in a row, after the first word an argument holds, that
 * no argument holds. A script written without spaces cannot be split so: always looked at.
 */
export function wordsLeftOut(question: string, args: Args): boolean {
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(question))
    return true;
  const used = new Set(
    [
      ...Object.values(args).map(String),
      parseRepeat(question)?.words ?? '',
      splitWhen(question).whenText,
    ].flatMap(wordsOf),
  );
  let started = false;
  let run = 0;
  for (const w of wordsOf(question)) {
    if (used.has(w)) {
      started = true;
      run = 0;
    } else if (started && ++run >= 2) return true;
  }
  return false;
}

export const repeatEndPrompt = (request: string) => `Request: ${JSON.stringify(request)}\nStops:`;

export const REPEAT_END_SYSTEM =
  'Something is to repeat. Copy the words of the request that say when the repeating stops, also when they are vague. If the request does not say that it stops, write none.\n\n' +
  [
    ['Remind me to feed the cat every evening at 6', 'none'],
    ['Water the ferns each Monday until the end of term', 'until the end of term'],
    ['Erinnere mich jeden Abend ans Dehnen, bis ich fertig bin', 'bis ich fertig bin'],
    ['Every hour from 9 tell me to stand up', 'none'],
    ['Read me the news daily till I get bored', 'till I get bored'],
    ['Recuérdame cada lunes sacar la basura, que siempre se me olvida', 'none'],
    ['Rappelle-moi chaque jour de marcher jusqu’à nouvel ordre', 'jusqu’à nouvel ordre'],
    ['Remind me every week to check the oil before I drive', 'none'],
    ['Me lembra todo sábado às 11h de lavar o carro', 'none'],
    ['Ricordami ogni giorno alle 10 di leggere, per un mese', 'per un mese'],
    ['Herinner me elke woensdag om 14 uur aan de was', 'none'],
  ]
    .map(([q, x]) => `${repeatEndPrompt(q)} ${x}`)
    .join('\n\n');

export const REPEAT_END_TOKENS = 20;

/** The pass's reply as words of the request, or null: none, or words the request does not have. */
export function parseRepeatEnd(reply: string, question: string): string | null {
  const said = reply
    .trim()
    .split('\n')[0]
    .replace(/^["“'‘]+|["”'’.!]+$/gu, '')
    .trim();
  if (!said || /^none$/i.test(said)) return null;
  // The start's own clock time is no end (the pass copied "toda segunda às 15h").
  if (marksIn(said).some((m) => m.kind === 'clock')) return null;
  // Nor is it in words, in English ("ten in the evening"); an end there has its own word first.
  if (/^(?:at )?(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|half|quarter|noon|midday|midnight)\b(?! (?:days?|weeks?|months?|times?)\b)/i.test(said)) return null; // prettier-ignore
  const at = plainText(question).indexOf(plainText(said));
  return at >= 0 && said.length < question.trim().length ? said : null;
}

/** Whether a call of [tool] repeats (a reminder's repeat, a routine's rule in its when). */
const repeats = (tool: string, args: Args): boolean =>
  tool === 'reminder'
    ? !!args.repeat
    : tool === 'routine' && (args.do ?? 'add') === 'add' && !!parseRepeat(String(args.when ?? ''));

/** Whether [settledEnd] asks for the end of this call. */
export const endLookedFor = (tool: string, question: string, args: Args): boolean =>
  repeats(tool, args) &&
  !String(args.until ?? '').trim() &&
  question.length <= 400 &&
  wordsLeftOut(question, args);

/** [args] with the end the request says, when the call repeats and has none. */
export async function settledEnd(
  tool: string,
  question: string,
  args: Args,
  ask: (prompt: string, system: string, maxTokens: number) => Promise<string>,
): Promise<Args> {
  if (!endLookedFor(tool, question, args)) return args;
  const reply = await ask(repeatEndPrompt(question), REPEAT_END_SYSTEM, REPEAT_END_TOKENS).catch(
    () => '',
  );
  const until = parseRepeatEnd(reply, question);
  return until && !isThing(args, until) ? withEnd(args, until) : args;
}

/** Whether [until] is the whole of what is to be done ("ogni sera chiudere la porta"), so no end. */
export const isThing = (args: Args, until: string): boolean =>
  ['what', 'instruction'].some(
    (k) => wordsOf(String(args[k] ?? '')).length > 0 && !wordsOf(String(withEnd(args, until)[k])).length, // prettier-ignore
  );

/** [args] with the end [until], its words taken out of what is to be done. */
export function withEnd(args: Args, until: string): Args {
  const out: Args = { ...args, until };
  for (const k of ['what', 'instruction', 'when']) {
    const v = out[k];
    if (typeof v !== 'string') continue;
    const i = v.toLowerCase().indexOf(until.toLowerCase());
    if (i >= 0)
      out[k] = `${v.slice(0, i)} ${v.slice(i + until.length)}`.replace(/\s+/g, ' ').trim();
  }
  return out;
}
