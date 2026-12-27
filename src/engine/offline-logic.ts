/**
 * "Stop looking things up online", in any language: Sidekick's own setting (online_lookup), and
 * never itself a reason to go online. The sorter took such requests for the lookup or the
 * research they name ("turn online lookups off", in Dutch, went to a search engine: emulator, 23
 * Dec; 3 of 10 in a probe, 4 more were answered in words or set another switch).
 *
 * Asked only of a request that has a word for online search as the app itself writes it in any of
 * its languages (mayBeOffline), one letter from the request alone: stop from now on, start again,
 * or something to look up. Stop and start are the whole settings call; a search stays a search.
 *
 * Pure but for the model call it is given; tested in __tests__/offline-logic-test.ts.
 */
import { namesInEveryLanguage } from '@/i18n/names';

/** The app's own words for it, from its language files. */
const OWN_WORDS = ['Online lookup', 'Search the web', 'Offline · no internet', 'Look it up online'];

const plain = (t: string) =>
  t.normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase();

const wordsOf = (t: string) =>
  plain(t).match(/[\p{Script=Katakana}ー]{3,}|\p{Script=Han}{2,}|\p{Script=Latin}{3,}/gu) ?? [];

let known: Set<string> | null = null;
const vocabulary = () =>
  (known ??= new Set(
    OWN_WORDS.flatMap(namesInEveryLanguage)
      .flatMap(wordsOf)
      .filter((w) => !/^\p{Script=Latin}{3}$/u.test(w) || w === 'web'),
  ));

/** Whether [question] has one of those words, or a form of one ("lookups"). */
export function mayBeOffline(question: string): boolean {
  const own = [...vocabulary()];
  return wordsOf(question).some((w) =>
    own.some(
      (o) =>
        o === w ||
        ((w.length > 3 || !/\p{Script=Latin}/u.test(w)) &&
          o.length > 3 &&
          (w.startsWith(o) || o.includes(w))),
    ),
  );
}

const offlineCase = (request: string) => `Request: ${JSON.stringify(request)}\nLetter:`;

/** Made up; none is a bench line. */
const CASES: [string, string][] = [
  ['From now on answer without the web', 'A'],
  ['Schlag mir online den Preis von Kupfer nach', 'C'],
  ['Plus de recherches sur le web, merci', 'A'],
  ['You can use the internet again', 'B'],
  ['Find a recipe for flatbread online', 'C'],
  ['Schalt die Websuche ab', 'A'],
  ['Mira en la red cuánto mide el Teide', 'C'],
  ['Vanaf nu mag je weer op internet zoeken', 'B'],
  ['Non usare più la rete per rispondere', 'A'],
  ['Why is my internet so slow?', 'D'],
  ['Wyszukaj w sieci, kto wygrał mecz', 'C'],
  ['ネットを使わずに答えるようにして', 'A'],
  ['Turn off my wifi', 'D'],
  ['ネットで映画の時間を調べて', 'C'],
  ['Hör auf, dir Orte zu merken', 'D'],
  ['No more vibrating when you reply', 'D'],
];

export const OFFLINE_SYSTEM =
  'You read what a request to a phone assistant wants of its online search, in any language. One letter.\n' +
  'A: the assistant is to stop searching or going online from now on, or the online search is to be off\n' +
  'B: the assistant is to search online again from now on, or the online search is to be on\n' +
  'C: something is to be looked up or found now\n' +
  'D: anything else: the phone’s own internet connection, a question, a page, or how the assistant shows, says or keeps things\n\n' +
  CASES.map(([q, letter]) => `${offlineCase(q)} ${letter}`).join('\n\n');

export const OFFLINE_TOKENS = 2;

export const offlinePrompt = (question: string) => offlineCase(question.slice(0, 300));

export type OfflineDo = 'off' | 'on';

/** Off, on, or null for a search, anything else or no clear letter. */
export function parseOffline(reply: string): OfflineDo | null {
  const m = /^[\s"'`*([]*([ABCD])(?![a-z])/i.exec(reply.normalize('NFKC'));
  const letter = m?.[1].toUpperCase();
  return letter === 'A' ? 'off' : letter === 'B' ? 'on' : null;
}

export const offlineArgs = (to: OfflineDo): Record<string, unknown> => ({
  do: to,
  setting: 'online_lookup',
});

/** The picks such a request strays to: a search, words, and the tools that stop or change things. */
const STRAYS: ReadonlySet<string> = new Set([
  'research',
  'help',
  'stop_research',
  'stop_watching',
  'app_setting',
  'phone_setting',
  'convert',
  'feedback',
]);

export const straysOffline = (d: { kind: string; tool?: string }): boolean =>
  d.kind === 'lookup' || d.kind === 'answer' || (d.kind === 'do' && STRAYS.has(d.tool ?? ''));
