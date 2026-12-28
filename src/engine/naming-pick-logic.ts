/**
 * Whether a request gives something a name, asked after the picks such a request strays to. In
 * many languages the verb for giving a name also means phoning (call, appeler, llamar, chiamare):
 * naming the place the phone is at offered a phone call to that name (emulator, 27 Dec), and "call
 * me …", a pet or a car the same; where the verb is another one the pick was right, and the check
 * for callers' names (caller-pick-logic.ts) then took it for that setting.
 *
 * One letter from the request alone, in any language: phoning, a name for the place the person is
 * at, a name for anybody or anything else, or none of these. A place's name is name_place's, any
 * other name is a fact to remember; anything else, or no clear letter, leaves the pick as it was.
 *
 * Asked by the pick alone for tools few requests go to (NAMING_STRAYS, decide.ts), and by the
 * filled call for a phone call and a fact to keep (mayBeNaming, fill-call.ts).
 *
 * Pure but for the model call it is given; tested in __tests__/naming-pick-test.ts.
 */

export type NamingTool = 'name_place' | 'remember';

const namingCase = (request: string) => `Request: ${JSON.stringify(request)}\nLetter:`;

/** Made up, none of them a bench line. The order was measured too: near pairs stand together. */
const CASES: [string, string][] = [
  ['Call Grandpa', 'A'],
  ['Call this café Our Corner', 'B'],
  ['Call my brother Finn', 'A'],
  ['Call this house The Nutshell', 'B'],
  ['Call my brother Finny in future', 'C'],
  ['Appelle Mathilde', 'A'],
  ['Appelle ce coin la Clairière', 'B'],
  ['Call my parrot Kiwi', 'C'],
  ['Tu m’appelleras Filou', 'C'],
  ['Llama a la peluquería Sol', 'A'],
  ['Llama a este rincón Finca Norte', 'B'],
  ['Call my piano teacher', 'A'],
  ['Me puedes llamar Chema', 'C'],
  ['Chiama la trattoria Da Gino', 'A'],
  ['Chiama questa casa Il Rifugio', 'B'],
  ['Speicher den Platz hier als Lagerfeuer', 'B'],
  ['Kannst du Jonas anrufen?', 'A'],
  ['Sag Chefin zu mir', 'C'],
  ['お店に電話して', 'A'],
  ['今いる所の名前は「丘の家」にして', 'B'],
  ['うちの猫はモモっていうの', 'C'],
  ['Read me the name when a call comes in', 'D'],
  ['What is this place called?', 'D'],
  ['Take me to the Red Barn', 'D'],
  ['Remember that the spare key is with Ola', 'D'],
  ['Translate “my name is Ola” into Dutch', 'D'],
];

export const NAMING_SYSTEM =
  'You read one request to a phone assistant, in any language, and say what it wants. One verb ' +
  'often means both to phone and to give a name: when the words hold a thing AND a new name for ' +
  'it, it is a name.\n' +
  'A: to phone a person, a business or a number\n' +
  'B: to give a name to the place where the person is now (this place, here, where I am)\n' +
  'C: to use or keep a name for somebody or something else: the person who speaks, a relative, a pet, a car, the assistant\n' +
  'D: anything else: a question, directions, a translation, any other fact or act\n' +
  CASES.map(([q, x]) => `${namingCase(q)} ${x}`).join('\n\n');

export const NAMING_TOKENS = 4;

export const namingPrompt = (request: string) => namingCase(request.slice(0, 300));

/** The tool the name is for, false when none is given, null when the reply is no clear letter. */
export function parseNaming(reply: string): NamingTool | false | null {
  // At times the prompt's last word comes back first ("Letter: B").
  const letter = /(?<![A-Za-z])[A-D](?![A-Za-z])/.exec(reply.normalize('NFKC'))?.[0];
  if (!letter) return null;
  return letter === 'B' ? 'name_place' : letter === 'C' ? 'remember' : false;
}

/**
 * The picks asked about by themselves: few requests go there. A name for the place is among them,
 * as "call me …" and a car's name were picked as it.
 */
export const NAMING_STRAYS: ReadonlySet<string> = new Set(['name_place', 'translate']);

/** The tools whose filled call is looked at (mayBeNaming). */
export const NAMING_FILLED: ReadonlySet<string> = new Set(['call', 'remember']);

/** A request that names something is short; a long one is a fact, and its pass would be too. */
const LONGEST = 120;
/** The letters of the shortest wording that says more than "phone" beside the name. */
const FEWEST = 6;

/** Letters, one written without an alphabet (kana, han) as two. */
const weight = (s: string) =>
  (s.match(/\p{L}/gu)?.length ?? 0) +
  (s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0);

/**
 * Whether a call as filled may be a name given. A phone call to a number is none, nor one whose
 * request holds next to nothing beside who to phone ("Call Mum"): those cost no pass.
 */
export function mayBeNaming(
  picked: string,
  call: { tool: string | null; args: Record<string, unknown>; error?: string },
  request: string,
): boolean {
  if (request.length > LONGEST) return false;
  if (picked === 'remember') return call.tool === 'remember' && call.args.do !== 'forget';
  if (picked !== 'call') return false;
  const to = String(call.args.to ?? '').trim();
  if (/\d/.test(to)) return false;
  const beside = weight(request) - weight(to);
  // The whole request written as who to phone says nothing of who that is.
  return !to || beside <= 0 || beside >= FEWEST;
}
