/**
 * A question for the open camera is about what is in front of it now, or about what it saw before.
 * The camera's `look` tool covers both and its arguments say which, but writing them reads the
 * tool's whole description with the request: 10 to 14.6 s of a 29 to 39 s answer (Pixel 5,
 * 27 Dec). For a question about now they say nothing the live look needs, and once they came back
 * as a clip from the past, asked twice, and old footage was searched for "what do you see" (68.8 s).
 * `look_now` takes no arguments, but the sorter does not pick it while the camera is on: told to
 * choose between the two by itself it sent a third of the questions about the past to the live
 * view (docs/BENCH.md).
 *
 * So the sorter's pick stays, and one letter is asked of it here. Only a clear "present" of a
 * request that names no time is taken as now; anything else gets its arguments as before. In a
 * running chat the same: the reply pass calls most repeats and rewordings of a live question
 * replies, and those wrote arguments again (32 to 54 s against about 25 s; Pixel 5, 27 Dec).
 * Pure; the call is decide.ts's. Tested in __tests__/look-now-test.ts, bench: bench/llm/looknow.ts.
 */
import { LANGUAGES } from '@/i18n/language-logic';
import { momentsIn, namesLengthOfTime, plainText } from '@/memory/moment-words';
import { parseTimeRange } from '@/memory/time-range';

export const LOOK_NOW_TOKENS = 2;

const nowCase = (question: string) => `Message: "${question}"\nLetter:`;

// The worked cases are made up; none is a bench case or a request from a phone run.
export const LOOK_NOW_SYSTEM =
  'You do not answer messages. You only say, with one letter, when a message is about. ' +
  "The phone's camera is on and remembers what it saw. The message may be in any language.\n" +
  'A: the past: it is asked in a past tense, or about anything since earlier, today or so far, or about something seen, passed, left, lost, put or done before now, or a video of it\n' +
  'B: the present: only something in view at this moment, to be read, named, described, counted or compared\n\n' +
  [
    ['What is written on that parcel?', 'B'],
    ['What was written on that parcel?', 'A'],
    ['Where did I leave my scarf?', 'A'],
    ['Is the oven on?', 'B'],
    ['How many boats went by?', 'A'],
    ['Welcher Baum ist das?', 'B'],
    ['Was hing da an der Wand?', 'A'],
    ['Wo ist mein Schal geblieben?', 'A'],
    ['¿Dónde dejé el paraguas?', 'A'],
    ['¿Cuánto cuesta este?', 'B'],
    ['How many cups are there?', 'B'],
    ['Did the cat go out?', 'A'],
    ['Read me this letter', 'B'],
    ['Show me the video of the van', 'A'],
    ['Qu’est-ce qu’il y avait sur le mur ?', 'A'],
    ['Combien de verres y a-t-il ?', 'B'],
    ['この花は何？', 'B'],
    ['あの店の名前は何だった？', 'A'],
    ['Have I been past this gate?', 'A'],
    ['What did the lady at the desk look like?', 'A'],
    ['Tell me about the view', 'B'],
    ['Quanto costa questo?', 'B'],
    ['Che cosa diceva il biglietto?', 'A'],
    ['What has gone on since we got here?', 'A'],
    ['Has the parcel come?', 'A'],
    ['Is it straight?', 'B'],
  ]
    .map(([q, x]) => `${nowCase(q)} ${x}`)
    .join('\n\n');

const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t);
export const lookNowPrompt = (question: string) => nowCase(cut(question, 300));

/**
 * The same, for a reply to an exchange that was not about the live view: a few words that carry a
 * question about the past on ("and the lorries?") say no time by themselves, and alone 6 of 13 were
 * read as now. Beside the question they carry on, none was (looknow bench, 27 Dec).
 */
export const lookNowAfterPrompt = (question: string, before: string) =>
  `Message: "${cut(question, 300)}" (said right after "${cut(before, 120)}")\nLetter:`;

/** True only for a clear B: no letter, or another one, is filled as before. */
export const parseLookNow = (reply: string): boolean => /^\W*B\b/.test(reply.normalize('NFKC'));

/** Yesterday and the day before, as the platform says them in the app's languages. */
let pastDays: RegExp[] | undefined;
const pastDayWords = (): RegExp[] =>
  (pastDays ??= LANGUAGES.flatMap(({ code }) => {
    try {
      const days = new Intl.RelativeTimeFormat(code, { numeric: 'auto' });
      return [-1, -2]
        .map((n) => plainText(days.format(n, 'day')))
        .filter((w) => w && !/\d/.test(w))
        .map((w) =>
          // Japanese writes no space between words.
          /[\p{L}]/u.test(w) && !/[\p{Script=Han}\p{Script=Hiragana}]/u.test(w)
            ? new RegExp(`(^|[^\\p{L}])${w}($|[^\\p{L}])`, 'u')
            : new RegExp(w, 'u'),
        );
    } catch {
      return []; // no locale data on this phone: the other readers and the model remain
    }
  }));

/**
 * Whether [question] names a day, a clock time or a stretch of time, in any of the app's languages
 * (the readers the app has and the platform's own words): the look's arguments then hold it.
 */
export const namesTime = (question: string, now: Date): boolean =>
  momentsIn(question, now).length > 0 ||
  namesLengthOfTime(question) ||
  pastDayWords().some((w) => w.test(plainText(question))) ||
  !!parseTimeRange(question, now);
