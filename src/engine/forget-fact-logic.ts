/**
 * A request to forget one saved fact, found in any language and in any wording.
 *
 * The sorter sent such requests almost anywhere: "forget" a code went to an answer from memory
 * (which could say it was forgotten while the fact stayed), a delete of where the car is parked
 * to the calendar, the map or the location card, others to advice, the help guide or Sidekick's
 * settings (forget bench on main, 22 Dec: the fact asked for was deleted in 19 of 81 runs, 3 of
 * 27 in a fresh chat; phone, 22 Dec: "Forget my locker code", "Forget where I parked"). No one
 * line of the sorter's can catch them: what such a request has in common is not its verb but the
 * thing it names, which is a fact the person told Sidekick to keep.
 *
 * So the anchor is the saved facts themselves, read in code: a request that shares the words of
 * a saved fact ([factsNamed]: words as the request and the fact write them, in any script, no
 * word list) is about that fact. Whether it tells Sidekick to forget it, and is not a question
 * about it, a new value for it or a thing not to forget, is asked of the model once, as a yes or
 * no with the fact beside the message ([FORGET_FACT_SYSTEM]). Only a yes goes to the forget tool
 * (forget-tool.ts), whose card says exactly what would go before anything is removed.
 *
 * The question, on the local model (22 Dec): a bare yes or no about the message alone was right
 * for 16 to 24 of 27 made-up forget requests in nine languages and said yes to 2 to 8 of 28
 * others; with the fact shown and no worked cases, 13 to 25 and 1 to 5. With the worked cases
 * below (made up, none from a bench or a test): 27 of 27, and no yes among 26 questions, new
 * values, reminders, advice and other requests that name a saved fact.
 *
 * Cost: one short pass for a request that shares words with a saved fact; none for any other.
 *
 * Pure; the model call is decide.ts's and forget-tool.ts's. Tested in
 * __tests__/forget-fact-test.ts; bench/llm/forget.ts runs it end to end.
 */

/** Scripts written without spaces between words: read as pairs of characters. */
const DENSE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const DENSE_RUN =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}ー]+|[^\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}ー]+/gu;
const HAN = /\p{Script=Han}/u;
/** A pair of characters that is only grammar in Japanese (two hiragana) names nothing. */
const ONLY_KANA = /^[\p{Script=Hiragana}ー]+$/u;

/** The shortest word that counts (two letters are mostly grammar in every language here). */
const WORD_MIN = 3;
/** One shared word of this many letters names a fact by itself. */
const ONE_WORD = 5;
/**
 * Two or more shared words name a fact when they have this many letters between them and one
 * of them is no three-letter word: "the" and "for" are in many facts and many requests.
 */
const SHARED_LETTERS = 7;
const LONGER_WORD = 4;
/** A fact of this many words or fewer is named by a request that has them all. */
const SHORT_FACT = 2;
/** The same for a script without spaces: a pair of characters counts two, one character one. */
const SHARED_DENSE = 4;
/** A fact within this share of the best one's score is named as well. */
const NEAR_BEST = 0.85;
/** Most facts named at once (the tool asks which among these). */
export const NAMED_MAX = 4;

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLocaleLowerCase();

/** The words of [text]: whole words where words are spaced, pairs of characters where not. */
export function factWords(text: string): string[] {
  const out = new Set<string>();
  for (const run of plain(text).split(/[^\p{L}\p{N}ー]+/u)) {
    for (const part of run.match(DENSE_RUN) ?? []) {
      if (DENSE.test(part)) {
        for (let i = 0; i + 1 < part.length; i++) {
          const pair = part.slice(i, i + 2);
          if (!ONLY_KANA.test(pair)) out.add(pair);
        }
        // A character that is a word by itself ("車").
        for (const ch of part) if (HAN.test(ch)) out.add(ch);
      } else if (part.length >= WORD_MIN && !/^\d+$/.test(part)) out.add(part);
    }
  }
  return [...out];
}

const dense = (w: string) => DENSE.test(w);

/**
 * One word in two forms ("code" and "codes", "garé" and "garée"): the same, or the same start
 * for four letters and more and most of the longer word.
 */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  if (dense(a) || dense(b)) return false;
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n >= 4 && n >= 0.6 * Math.max(a.length, b.length);
}

export type NamedFact = { index: number; score: number };

/**
 * The saved facts the request names, best first: those that share words with it. A word that
 * most of the saved facts have (with four or more of them) tells none of them from the others:
 * a fact that shares only such words is not named. One shared word
 * of five letters, or two or more with seven letters between them (one of four at least), or
 * every word of a short fact, is enough; in a script without spaces, shared pairs and
 * characters of four between them. Facts scoring well under the best are left out, and at most
 * [NAMED_MAX] are returned.
 */
export function factsNamed(request: string, facts: string[]): NamedFact[] {
  const said = factWords(request);
  if (!said.length || !facts.length) return [];
  const words = facts.map(factWords);
  const inFact = (list: string[], w: string) => list.some((x) => sameWord(w, x));
  const inSaid = (w: string) => said.some((x) => sameWord(w, x));
  const common = (w: string) =>
    facts.length >= 4 && words.filter((list) => inFact(list, w)).length * 2 > facts.length;
  const scored = words
    .map((list, index) => {
      const shared = said.filter((w) => inFact(list, w));
      const count = (ws: string[]) => ws.reduce((n, w) => n + w.length, 0);
      const named =
        shared.some((w) => !dense(w) && w.length >= ONE_WORD) ||
        (shared.length >= 2 &&
          ((count(shared) >= SHARED_LETTERS && shared.some((w) => w.length >= LONGER_WORD)) ||
            count(shared.filter(dense)) >= SHARED_DENSE)) ||
        // A short fact said whole ("My PIN is 1234": its one word).
        (shared.length > 0 && list.length <= SHORT_FACT && list.every((w) => inSaid(w)));
      // Its score is in the words that tell it from the other facts.
      return { index, score: named ? count(shared.filter((w) => !common(w))) : 0 };
    })
    .filter((f) => f.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  const best = scored[0]?.score ?? 0;
  return scored.filter((f) => f.score >= NEAR_BEST * best).slice(0, NAMED_MAX);
}

const QUESTION = 'Does the message tell the assistant to forget that note? yes or no:';

const forgetCase = (note: string, message: string) =>
  `Note: ${JSON.stringify(note)}\nMessage: ${JSON.stringify(message)}\n${QUESTION}`;

/** Worked cases, made up: a forget in several wordings, and what only names the note. */
const WORKED: [string, string, 'yes' | 'no'][] = [
  ['My passport number is X1234567', 'Forget my passport number', 'yes'],
  ['The bins go out on Tuesdays', 'When do the bins go out?', 'no'],
  ["I left the ladder at Omar's", 'Delete where I left the ladder', 'yes'],
  ['My PIN for the alarm is 9090', 'I forgot the alarm PIN, what was it?', 'no'],
  ['Der Zug fährt um 7:40', 'Das mit dem Zug musst du nicht mehr behalten', 'yes'],
  ["The dog's vet is Dr. Imani", 'The vet is now Dr. Osei', 'no'],
  ['Mi talla de anillo es la 14', 'Borra mi talla de anillo', 'yes'],
  ['Aunt Rosa lives at 12 Mill Lane', 'Clear everything you know about me', 'no'],
  ['鍵は玄関の棚にある', '鍵の場所はもう覚えてなくていいよ', 'yes'],
  ['The gate code is 4410', 'Tell me the gate code when I get there', 'no'],
  ['Yoga is on Mondays at 6', 'Cancel yoga this Monday', 'no'],
  ['Yoga is on Mondays at 6', 'I quit yoga, forget when it is', 'yes'],
  [
    'Nonna compie gli anni il 3 marzo',
    'Togli dal calendario la cena per il compleanno di nonna',
    'no',
  ],
  ['The plumber is called Tariq', 'Delete the reminder to pay the plumber', 'no'],
  ['The plumber is called Tariq', 'Oh forget it, I will ask about the plumber later', 'no'],
  ['歯医者は木曜の午後', '木曜の歯医者の予約をキャンセルして', 'no'],
  ['The car is in bay 12', 'The car is in bay 30 now', 'no'],
  ['The tent is in the loft at Dad’s', 'Stop keeping where the tent is', 'yes'],
  ['Oom Kees is jarig op 2 mei', 'Haal het etentje voor oom Kees uit mijn agenda', 'no'],
];

export const FORGET_FACT_SYSTEM =
  'You read one message sent to a phone assistant and a note the assistant keeps for that ' +
  'person. You do not answer the message. You say whether the message tells the assistant to ' +
  'forget that note: to delete it, drop it or stop keeping it. A question about what the note ' +
  'says, a new value for it, a wish not to forget something, advice about being forgetful, ' +
  'a request to delete everything, and a request to cancel or delete something else that ' +
  'only shares its subject (a calendar event, a reminder, an alarm, a list item, a contact, a ' +
  'message) are not. Reply with yes or no.\n\n' +
  WORKED.map(([note, message, said]) => `${forgetCase(note, message)} ${said}`).join('\n\n');

export const FORGET_FACT_TOKENS = 3;

export const forgetFactPrompt = (request: string, fact: string) =>
  forgetCase(fact.slice(0, 200), request.slice(0, 300));

/** True for a yes, false for a no, null when the reply is neither. */
export function parseForgetFact(reply: string): boolean | null {
  const m = /^[\s"'`*([]*(yes|no)(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? m[1].toLowerCase() === 'yes' : null;
}

/**
 * Asked only when the forget question said yes for a request the sorter gave to the calendar's
 * delete: whether the request is about an entry in the calendar. With a person's birthday saved,
 * "take the birthday party off the calendar" got the fact's forget card (forget bench, 22 Dec);
 * a yes here leaves it with the calendar. On the bench's requests and the probes written to
 * break it: every calendar request yes (22), 1 of 56 forget requests yes (a birthday to forget).
 */
const ENTRY_WORKED: [string, 'yes' | 'no'][] = [
  ['Cancel the hairdresser on Friday', 'yes'],
  ['Forget my bike lock code', 'no'],
  ['Supprime le concert de samedi de mon agenda', 'yes'],
  ['Efface ce que je t’ai dit sur mon allergie', 'no'],
  ['Delete where I left the ladder', 'no'],
  ['Verwijder de afspraak bij de tandarts', 'yes'],
  ['駐車した場所はもう忘れて', 'no'],
  ['会議の予定を消して', 'yes'],
  ['Borra dónde dejé las llaves', 'no'],
  ['Quita la cena con Marta del calendario', 'yes'],
  ['Lösch meine Kundennummer', 'no'],
  ['Usuń wizytę u lekarza w środę', 'yes'],
  ['Apaga o que te disse sobre a minha morada', 'no'],
  ['Take the PIN for the alarm out of what you keep', 'no'],
];

const entryCase = (message: string) =>
  `Message: ${JSON.stringify(message)}\nIs it about an entry in the calendar? yes or no:`;

export const CALENDAR_ENTRY_SYSTEM =
  'You read one message sent to a phone assistant. You do not answer it. You say whether it is ' +
  'about an entry in the calendar: an appointment, meeting, party, dinner, class, trip or other ' +
  'event to cancel, delete, move or take off the calendar. A fact, code, number, password, size ' +
  'or place the assistant was told to keep is not a calendar entry. Reply with yes or no.\n\n' +
  ENTRY_WORKED.map(([message, said]) => `${entryCase(message)} ${said}`).join('\n\n');

export const calendarEntryPrompt = (request: string) => entryCase(request.slice(0, 300));
