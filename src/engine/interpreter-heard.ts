/**
 * Whether what speech-to-text heard on the other person's side was their language at all
 * (interpreter.ts translateTurn). Parakeet v3, which hears most of the European languages, picks
 * the language itself and can't be told which one to expect (sherpa-onnx has no language option
 * for NeMo transducers; the model has no language token). When it can't make out a voice (a
 * phone speaker across a room, noise) it writes English words: German came out as "These body to
 * the inside." (phone, vc21, FLEURS clips). Translating that as if they had said it is worse than
 * asking again. German, Spanish and French now go to Canary, told the language, so this is rare
 * for them; the check stays for every language.
 *
 * The chat model decides, in the same reply that translates the line: its "HEARD:" line says
 * YES (their language, small errors and all) or NO (English, or words that make no sense
 * together). No word lists. Until 4 Dec this was a count of English function words, which
 * flagged garbled German as English but was a hand-written rule. Pure logic, tested in
 * __tests__/interpreter-heard-test.ts.
 */

const HEARD = /(?:^|\n)\s*\**HEARD\s*\**\s*:\s*\**\s*([^\n]*)/i;

/**
 * The "HEARD:" line of the other person's turn: "yes", "no", or null when it is missing or
 * unreadable (then the turn is translated, as before the check).
 */
export function parseHeardReply(reply: string): 'yes' | 'no' | null {
  const m = HEARD.exec(reply.replace(/`/g, ''));
  if (!m) return null;
  const t = m[1].replace(/[*"'<>]/g, '').trim();
  if (/^NO\b/i.test(t)) return 'no';
  if (/^YES\b/i.test(t)) return 'yes';
  return null;
}

/** True only when the model said speech-to-text didn't get their language ("HEARD: NO"). */
export const heardNotTheirs = (reply: string) => parseHeardReply(reply) === 'no';

/**
 * Whether the streamed reply may already be spoken, on the other person's turns: only once a
 * "HEARD: YES" line came before "SAY:". A reply without that line is spoken once it is complete
 * (TranslationSpeech.finish), so nothing of a line that is asked again is ever spoken.
 */
export function heardBeforeSay(reply: string): boolean {
  const heard = HEARD.exec(reply);
  const say = /\bSAY\s*\**\s*:/i.exec(reply);
  return !!heard && !!say && heard.index < say.index && parseHeardReply(reply) === 'yes';
}
