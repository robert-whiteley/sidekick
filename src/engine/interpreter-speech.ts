/**
 * Speaking an interpreter translation while it streams (interpreter.ts translateTurn): each whole
 * sentence goes to the voice as soon as the model has written it, split by the main chat's
 * splitter (sentences.ts, which also ends sentences at 。！？). Pure logic, tested in
 * __tests__/interpreter-speech-test.ts.
 */
import { heardBeforeSay } from './interpreter-heard';
import { type InterpretSide, partialTranslation } from './interpreter-logic';
import { takeSentences } from './sentences';

/**
 * The streamed reply so far → the translation text that may already be spoken, or null.
 * As partialTranslation, and on the owner's turns only once the "SIDEKICK:" line is written
 * (and is not stop / change language) before "SAY:" begins: the final reading of the reply
 * (parseControlReply, which reads the first "SIDEKICK:" line) then can't turn it into a stop or
 * a switch, so nothing is ever spoken of a reply that goes to endCheckPrompt. On the other
 * person's turns likewise only once "HEARD: YES" came first (interpreter-heard.ts), so nothing
 * of a line that is asked again is spoken. A reply without that line is spoken once it is
 * complete.
 */
export function speakableTranslation(reply: string, side: InterpretSide): string | null {
  const live = partialTranslation(reply);
  if (!live) return null;
  if (side === 'them') return heardBeforeSay(reply) ? live : null;
  const sidekick = /(?:^|\n)\s*\**SIDEKICK\s*\**\s*:/i.exec(reply);
  const say = /\bSAY\s*\**\s*:/i.exec(reply);
  return sidekick && say && sidekick.index < say.index ? live : null;
}

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * The part of the final translation [said] not yet spoken, when [spoken] (the streamed text
 * handed to the voice) went first. The final reading may differ a little from the stream
 * (spaces, quotes, tags): what was spoken is matched letter by letter and only what follows is
 * returned. A final text that doesn't continue what was spoken gives "": nothing is repeated.
 */
export function unspokenRest(said: string, spoken: string): string {
  if (!spoken.trim()) return said.trim();
  const want = letters(spoken);
  let got = '';
  let i = 0;
  while (got !== want && i < said.length) {
    got += letters(said[i++]);
    if (!want.startsWith(got)) return '';
  }
  if (got !== want) return '';
  // What ends the spoken sentence (its mark, a closing quote) was spoken with it.
  return said
    .slice(i)
    .replace(/^[\s.!?,;:؟।。！？．、)\]"'”’」』）…]+/, '')
    .trim();
}

/**
 * Hands a streamed translation to [say] sentence by sentence: each whole sentence once, in
 * order, as soon as it is written; finish() gives what is left. Gated by speakableTranslation,
 * so a control reply is never spoken.
 */
export class TranslationSpeech {
  private readonly side: InterpretSide;
  private readonly say: (sentence: string) => void;
  /** What has been handed to [say] so far (a prefix of the streamed translation). */
  private spoken = '';
  /** Off once the stream stopped continuing what was spoken: the rest waits for finish(). */
  private following = true;

  constructor(side: InterpretSide, say: (sentence: string) => void) {
    this.side = side;
    this.say = say;
  }

  /** Whether anything has been spoken yet. */
  get started(): boolean {
    return this.spoken.trim().length > 0;
  }

  /** Call with the full reply so far each time it grows. */
  update(reply: string) {
    if (!this.following) return;
    const live = speakableTranslation(reply, this.side);
    if (!live) return;
    if (!live.startsWith(this.spoken)) {
      this.following = false;
      return;
    }
    const { done, rest } = takeSentences(live.slice(this.spoken.length));
    for (const s of done) this.say(s);
    this.spoken = live.slice(0, live.length - rest.length);
  }

  /** Call with the final translation (parseTurnReply): speaks only what is left of it. */
  finish(said: string) {
    const rest = unspokenRest(said, this.spoken);
    this.spoken = said;
    this.following = false;
    if (rest) this.say(rest);
  }
}
