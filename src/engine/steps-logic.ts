/**
 * Whose screens a question about how something is done is about, read by one letter in any
 * language. Asked only of a question the sorter took for one about Sidekick (the help tool).
 *
 * Why: the help guide holds Sidekick's own buttons and settings and nothing of the phone's. Asked
 * how the phone's lock is changed, the model made up a menu from the guide's words, and a real
 * question about the app that the check beside the pick sent to a plain answer was told to get
 * another app for it (probe of 48 how-to questions in nine languages, 23 Dec: of 24 answered in
 * words, about a third named a button or menu that is not there, or denied a feature). A wrong
 * step is worse than none: about the phone, its own page opens and no steps are told.
 *
 * Pure; tested.
 */

export type StepsFor = 'app' | 'phone' | 'other';

const stepsCase = (request: string) => `Question: ${JSON.stringify(request)}\nLetter:`;

/** Made up; none is a bench line. */
const STEPS_CASES: [string, StepsFor][] = [
  ['How do I start a voice chat with you?', 'app'],
  ['How do I change the ringtone volume?', 'phone'],
  ['Wo sehe ich, was du dir gemerkt hast?', 'app'],
  ['Wie ändere ich den Sperrbildschirm?', 'phone'],
  ['Can you set timers?', 'app'],
  ['Comment vider la mémoire d’une appli ?', 'phone'],
  ['Comment changer ta voix ?', 'app'],
  ['How do I fix a dripping tap?', 'other'],
  ['¿Cómo programo algo para cada mañana?', 'app'],
  ['¿Cómo empareja uno unos auriculares?', 'phone'],
  ['Quale delle tue impostazioni consuma di più?', 'app'],
  ['Hoe verwijder ik een app van mijn telefoon?', 'phone'],
  ['Gdzie są twoje nagrania?', 'app'],
  ['カメラの映像はどこに残るの？', 'app'],
  ['画面の明るさを自動にするには？', 'phone'],
];

const LETTERS: Record<StepsFor, string> = { app: 'A', phone: 'B', other: 'C' };

export const STEPS_SYSTEM =
  'You are the phone assistant app Sidekick. You read what a question is about, in any language. One letter.\n' +
  'A: you, the app: what you can do, your chat, voice, notes, recordings, routines, camera, settings, or where in you something is\n' +
  'B: the phone itself or another app: its own settings, lock, sounds, keyboard, connections, other apps\n' +
  'C: neither\n\n' +
  STEPS_CASES.map(([q, about]) => `${stepsCase(q)} ${LETTERS[about]}`).join('\n\n');

export const STEPS_TOKENS = 2;

export const stepsPrompt = (question: string) => stepsCase(question.slice(0, 300));

/** The reply's letter; null when it gave none. */
export function parseSteps(reply: string): StepsFor | null {
  const m = /^[\s"'`*([]*([ABC])(?![a-z])/i.exec(reply.normalize('NFKC'))?.[1].toUpperCase();
  return (Object.keys(LETTERS) as StepsFor[]).find((k) => LETTERS[k] === m) ?? null;
}

/** The help tool's part for a question about the phone: no steps are told (tools.ts help). */
export const PHONE_HELP = 'phone';

/** What is said for it: the page that fits is opened by phone_setting; here there is none. */
export const PHONE_HELP_OPENED =
  'I’m not sure how that is done on this phone, so I opened its settings. Search there for it.';
export const PHONE_HELP_ONLY =
  'I’m not sure how that is done on this phone. Its own Settings app has a search at the top.';
