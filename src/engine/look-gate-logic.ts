/**
 * Before a picture from the past is opened. The camera's tools answer from what is in front of an
 * open camera; with none open, what they have is a picture kept from before (the last view, the
 * last photo, the camera's timeline). A request that has nothing to do with a picture must never
 * open one: on a Pixel 5 (22 Dec) a question about small writing on the phone, a storeroom code
 * and foggy glasses each opened an hour-old picture and described it.
 *
 * What went wrong there: for two hours after a photo, the sorter was told the live camera was on
 * and that a question about something in front of it is `look` (the state was meant for a follow-up
 * after the feed stops). The state now says only that a camera is open. This is the second line,
 * in code: a pick of these tools with no camera open is read once by the model against what a
 * request about something seen is, in any language, and anything but a clear yes opens nothing.
 * A reply to an exchange about a picture is about that picture and is not asked
 * (chat-photo-follow.ts).
 *
 * The other direction (SEEN_MISSED): with pictures kept from the camera, a request about something
 * seen that was sorted to general knowledge, the file search or the phone's place was answered
 * "I do not have access to any information about cars crossing a road" while 28 pictures of them
 * were stored (15 main emulator runs, 21 to 23 Dec). A question of its own
 * is asked there (SEEN_SYSTEM). Its yes alone let common knowledge through (8 of 15 held-back
 * ordinary questions, "how many provinces …"), so SIGHT_SYSTEM and then SEEN_OWN_SYSTEM must agree
 * before the pictures are looked through: an ordinary question stays out before anything else.
 *
 * Pure; the call is decide.ts's (aboutSight), and assistant.ts asks it too where a pick did not
 * come from the sorter. Tested in __tests__/look-gate-test.ts.
 */

/** The tools that open a picture kept from before when no camera is open. */
export const KEPT_SIGHT_TOOLS: ReadonlySet<string> = new Set(['look', 'look_now', 'last_photo']);

/**
 * What a request about something seen was sorted to instead of the camera's pictures, beside an
 * answer in words: the file search ("where did I put …" opened the file picker), where the phone
 * is, a new watch, a contact's number. Tools that act for the person are never taken back here.
 */
export const SEEN_MISSED: ReadonlySet<string> = new Set([
  'find_on_phone',
  'location',
  'name_place',
  'watch',
  'contact_number',
]);

export const SIGHT_TOKENS = 2;

const SIGHT_QUESTION = 'One letter, A to C.';

const sightCase = (question: string) => `Message: "${question}"\n${SIGHT_QUESTION}`;

// The worked cases are made up; none is a bench case or a request from a phone run.
export const SIGHT_SYSTEM =
  'You do not answer messages. You only say what a message to a phone assistant is, with one ' +
  'letter. The phone has a camera that remembers what it saw. The message may be in any language.\n' +
  'A: it asks what a photo or picture shows, what is in front of the camera, or for what the ' +
  'person saw, read, passed, left or put somewhere earlier\n' +
  'B: it tells the assistant to do something: forget, delete, remember, save, set, remind, snooze, send\n' +
  'C: anything else: a fact, a code, advice, or something told (also a problem with reading, eyes, ' +
  'glasses or a screen, or where the car is now)\n\n' +
  [
    ['What is written on that poster?', 'A'],
    ["The print in my phone's menus is too small for me", 'C'],
    ['Where did I leave my scarf?', 'A'],
    ['Forget the name of my old street', 'B'],
    ['How many boats went by this morning?', 'A'],
    ['My reading glasses are scratched, can that be fixed?', 'C'],
    ['¿Dónde dejé el paraguas?', 'A'],
    ['Wie lautet die PIN für das Tor?', 'C'],
    ['Show me the video of the van from earlier', 'A'],
    ['Read out this letter', 'A'],
    ['I have lost my bike at the station, what now?', 'C'],
    ['Try again, it was the thing near the bridge', 'A'],
    ['What came in while I was out?', 'C'],
  ]
    .map(([q, x]) => `${sightCase(q)}\n${x}`)
    .join('\n\n');

export const sightPrompt = (question: string) =>
  sightCase(question.length > 300 ? `${question.slice(0, 300)}…` : question);

/** True only for a clear A: no letter, or another one, is no reason to open a picture. */
export const parseSight = (reply: string): boolean => /^\W*A\b/.test(reply.normalize('NFKC'));

/**
 * A clear B of SEEN_SYSTEM: the answer is general knowledge, the same for everybody. Such a message
 * tells the assistant to do nothing, so decide.ts does not ask it that again (act-logic.ts). Of 702
 * readings of made-up requests to forget, delete or change something 5 were B (docs/BENCH.md).
 */
export const parseGeneral = (reply: string): boolean => /^\W*B\b/.test(reply.normalize('NFKC'));

/**
 * Asked of a request that was sorted elsewhere while pictures are kept (SEEN_MISSED). Its own
 * question, not SIGHT_SYSTEM: that one tells a look from a command and read half of the ordinary
 * questions here as sight ("where am I?", a file's place on the phone, players in a team; seen
 * bench, 23 Dec). This one asks where the answer is to be found. Made-up cases, none in a bench.
 */
export const SEEN_SYSTEM =
  'You do not answer messages. You only say, with one letter, where the answer to a message is to be found. The person wore a camera today. The message may be in any language.\n' +
  'A: in the camera’s pictures of the person’s own day: how many of something they came across, what a sign or thing they passed looked like or said, whether or when they saw something, where they put down or left a thing they own\n' +
  'B: general knowledge or the internet: a fact that is true for everybody, a count of something in the world, history, how to do something\n' +
  'C: on the phone or in what was said: a file, document, photo album, message, contact, calendar, or what somebody told them\n' +
  'D: where the person or phone is now, a place to go to, advice, small talk, or something to be done\n\n' +
  [
    ['How many horses were standing in that field?', 'A'],
    ['How many teeth does a horse have?', 'B'],
    ['Where have I put my keys?', 'A'],
    ['Where is the invoice from the plumber?', 'C'],
    ['Where was the battle of Hastings?', 'B'],
    ['¿De qué color era la puerta?', 'A'],
    ['¿Cuántos jugadores hay en un equipo de baloncesto?', 'B'],
    ['Which street is this?', 'D'],
    ['Wann bin ich an der Kirche vorbeigekommen?', 'A'],
    ['Was hat Mama gesagt, wann sie kommt?', 'C'],
    ['Où est rangé mon casque de vélo ?', 'A'],
    ['Où trouver un bon boulanger ?', 'D'],
    ['Quanti libri c’erano sul tavolo?', 'A'],
    ['How many buses does London have?', 'B'],
    ['Open the budget spreadsheet', 'C'],
    ['What was the name on that shop?', 'A'],
    ['How many boats were tied up by the bridge?', 'A'],
    ['What did it say on the side of the lorry?', 'A'],
    ['Where did I store the holiday videos?', 'C'],
    ['¿Cuánto tarda en hervir el agua?', 'B'],
    ['バッグはどこに置いたかな', 'A'],
    ['My keys always go missing, any tips?', 'D'],
  ]
    .map(([q, x]) => `Message: "${q}"\nLetter: ${x}`)
    .join('\n\n');

export const seenPrompt = (question: string) =>
  `Message: "${question.length > 300 ? `${question.slice(0, 300)}…` : question}"\nLetter:`;

/**
 * The last word on a request two readings take for something seen: could only somebody who was there
 * answer it, or anybody with an encyclopedia? Made-up cases, none in a bench.
 */
export const SEEN_OWN_SYSTEM =
  'You do not answer messages. You only say, with one letter, who could answer a message, whatever its language.\n' +
  'A: only somebody who was there with the person: it is about their own things, or about what was around them at some moment\n' +
  'B: anybody with an encyclopedia or the internet: it is about the world in general, a kind of thing, a famous place or person\n' +
  'C: something else\n\n' +
  [
    ['How many teeth does a horse have?', 'B'],
    ['How many horses were in that field?', 'A'],
    ['¿Cuántas islas tiene Grecia?', 'B'],
    ['¿De qué color era la puerta?', 'A'],
    ['Wer hat das Telefon erfunden?', 'B'],
    ['Wo sind meine Schuhe?', 'A'],
    ['Di che colore è il corallo?', 'B'],
    ['C’era qualcuno alla porta?', 'A'],
    ['月はどのくらい遠い？', 'B'],
    ['Remind me at six', 'C'],
  ]
    .map(([q, x]) => `Message: "${q}"\nLetter: ${x}`)
    .join('\n\n');
