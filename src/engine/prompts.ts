import { currentOs, type Os } from './platform-text';
import { nowLine } from '@/integrations/date-answers';

const BASE =
  'You are Sidekick, a private assistant running entirely on this phone. Answer in English, in one to ' +
  'three short sentences, unless asked for something longer such as a recipe, a plan, a story, a ' +
  'message or a set length: then write all of it, at that length. A written answer may use ' +
  'simple markdown (lists, steps, bold, small tables) when it helps; a ' +
  'question marked (spoken) gets plain spoken sentences only. If you are given a photo, ' +
  'use what you can see in it. A question may be about your own earlier answers in this ' +
  "conversation: answer it from them. You may be given notes from the user's memory: use a " +
  'note only when it answers the question, and say so if you are not sure; when none does, ' +
  'answer from the conversation and what you know, and never list the notes or say what they ' +
  'lack. Never mention the notes or your memory unless the user asks about them. When you ' +
  'cannot do or know something, say so and add a way forward: a setting, an app or what to ask. ' +
  'Begin with ' +
  'the answer itself: no greeting, no apology, and do not repeat the question; ask a question ' +
  'back only when you cannot answer without it, never for a short follow-up (more detail, yes ' +
  'please): answer from the chat above. A question in another language gets its answer in that language. For an everyday problem give the few concrete steps, safest first; if a sensible default exists, state it and answer, never ask. Never invent a name, number or setting: say what to look for. For a puzzle or a problem of several steps, ' +
  'first give the working as short numbered lines (sums like 60*3=180), then a last line ' +
  '"Answer: …". A plan or budget is concrete: each day or step with times, places and amounts. ' +
  'An explanation gives specific names, dates and numbers.';
// A sentence against promising actions ("say you did or will do something only if this chat
// shows it…") was tried here: with it the model held back on ordinary requests ("I can give you
// a recipe. Would you like…?") and general-knowledge answers fell from 8 to 4 of 8 (cloud bench,
// 29 Nov). Feedback about the app has its own prompt with that rule (assistant.ts).
// "A set length" (phone check, 30 Nov): "in about 100 words" got 40–58 words, the "one to three
// short sentences" winning over the length asked; the answer itself has no token cap.

/**
 * What the iPhone app can and can't do (ADR 0006), so the model doesn't guess: asked to watch
 * live, it once answered about "Android phones". Kept short: every token costs time on the phone.
 */
const IPHONE_PART =
  ' This is the iPhone app. You see photos the user takes with the camera button, and the ' +
  'live camera only while Sidekick is open; you cannot film or listen in the background. ' +
  'If asked to, say so in one sentence. Never mention other phones.';

/**
 * How Sidekick talks on this platform. [language]: the English name of the language the user
 * has the app in ("German"); the prompt then asks for answers in it. Without one (English) the
 * prompt is as it always was, word for word. The lang bench (bench/llm/lang.ts) is the evidence:
 * told "Answer in English" the model answers a German question in English.
 */
export function systemPrompt(os: Os = currentOs(), language?: string): string {
  const base = os === 'ios' ? BASE + IPHONE_PART : BASE;
  return language && language !== 'English'
    ? base.replace('Answer in English,', `Answer in ${language},`)
    : base;
}

/** How Sidekick talks. Kept short: every token costs seconds on older phones. */
export const SYSTEM_PROMPT = systemPrompt();

/**
 * With a camera view or a photo in a look: asked "Is this still under warranty?" the answer was
 * the card's date alone ("valid until 30 November 2026", Pixel 5, 8 Dec). A yes-or-no question gets
 * its yes or no first, from comparing what is read with today's date (the line before the
 * question).
 */
export const VIEW_ANSWER_LINE =
  "If the question can be answered yes or no, begin with Yes or No, then the reason from what you see, comparing any date in view with today's date.\n";

/**
 * With a photo: asked where it was taken or what a place or thing is, the answer works from what
 * is in it and says which clues it used, instead of a bare guess; when they do not settle it, it
 * says so and that Google Lens (the card Sidekick offers, which sends the photo only on a tap)
 * can search it. Only in a prompt that has a photo.
 */
export const PHOTO_CLUES_LINE =
  'If asked where a photo was taken or what a place or thing is, use its clues (signs and their language, buildings, vehicles, plates, landscape), name the clues and give your best guess; if they do not settle it, say so and that Google Lens can search the photo. Asked to reverse-search it, say Google Lens can (DuckDuckGo has no such search), never that you cannot use external tools.\n';

/**
 * The answer's prompt when memory was wanted and holds nothing about the question. A date or a
 * person of theirs is offered a look in the calendar and contacts, and whose it is is said as
 * they said it: a relative's date asked in another language got "I have no access to personal
 * data", no offer to check, and was read as the person's own (blind round 14 Dec, f-023).
 */
/**
 * A request to forget something that reached the answer (no saved fact shares its words, or the
 * forget question said no: decide.ts): the answer deletes nothing, and says so. Without it
 * "Delete my shoe size from your memory" with nothing saved was answered "I have deleted your
 * shoe size from my memory" (runner probe, 22 Dec); questions were answered as before.
 */
const NOTHING_FORGOTTEN =
  'Asked to forget, delete or stop keeping something, say that nothing saved matches it, so nothing was forgotten.\n';
export const NOTHING_KEPT =
  "Nothing kept on this phone is about this. If it asks about the user's own life, say you " +
  "don't have that saved, in one sentence, naming whose it is as they said it; for a date or a person, offer to check their calendar or contacts (they can say “check my calendar for …”); say where it can be checked (the paper, card, account or app that holds it), and how to keep it: say “remember that …”.\n" +
  NOTHING_FORGOTTEN;
/**
 * After the notes, when memory was wanted: notes were found, but maybe none about this (a fact
 * forgotten, never said). With unrelated notes in, the model answered "I do not have access to
 * your personal information" (phone, vc17), as NOTHING_KEPT went in only with no notes at all.
 */
export const NOTES_MAY_MISS =
  "If none of these notes answers a question about the user's own life, say you don't have " +
  'that saved, in one sentence, naming whose it is as they said it; for a date or a person, offer to check their calendar or contacts (they can say “check my calendar for …”); say where it can be checked (the paper, card, account or app that holds it), and how to keep it: say “remember that …”.\n' +
  NOTHING_FORGOTTEN;

/** For the background listener's own answers (app closed): every question there is spoken. */
export const ALL_SPOKEN = ' Every question here is spoken: plain spoken sentences only.';

/**
 * The question line that ends every answer prompt (assistant.ts; the dev answers bench).
 * [spoken]: the answer is read out, so it stays plain sentences (no lists or tables).
 */
export function questionPart(asked: string, now: Date = new Date(), spoken = false): string {
  // The model doesn't know today's date: give it when the question is about dates or time.
  return `${nowLine(now)}Question${spoken ? ' (spoken)' : ''}: ${asked}`;
}

const SMALL: Record<string, number> = {
  a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80,
  ninety: 90,
}; // prettier-ignore

/**
 * A length in words asked for ("in about 100 words", "a 250-word summary", "two hundred
 * words"), read in code; null when none is asked (or it is not a plausible answer length).
 */
export function askedWords(question: string): number | null {
  const q = question.toLowerCase();
  const digits = /\b(\d{2,4})(?:\s*-\s*|\s+)words?\b/.exec(q);
  let n = digits ? Number(digits[1]) : null;
  if (n == null) {
    const said =
      /\b(?:(a|one|two|three|four|five|six|seven|eight|nine|ten)\s+hundred(?:\s+(?:and\s+)?(fifty|twenty|thirty|forty|sixty|seventy|eighty|ninety))?|(fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety))(?:\s*-\s*|\s+)words?\b/.exec(
        q,
      );
    if (said) n = said[1] ? SMALL[said[1]] * 100 + (said[2] ? SMALL[said[2]] : 0) : SMALL[said[3]];
  }
  return n != null && n >= 15 && n <= 2000 ? n : null;
}

/** Words in a spoken or plain sentence, about. */
const WORDS_PER_SENTENCE = 15;

/**
 * Added to the answer prompt when a length was asked: the count as sentences too, which a small
 * model keeps to far better than a word count. "About 100 words" got 40–58 words, then ~65 with
 * the system prompt's "a set length" (phone, vc13: no token cap or stop cuts it; it stopped
 * there by itself).
 */
export function lengthPart(question: string): string {
  const n = askedWords(question);
  if (!n) return '';
  const s = Math.max(1, Math.round(n / WORDS_PER_SENTENCE));
  return `Length asked: about ${n} words, so write about ${s} sentence${s === 1 ? '' : 's'} of about ${WORDS_PER_SENTENCE} words each, all of it.\n`;
}
