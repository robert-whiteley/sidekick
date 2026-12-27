/**
 * Whether a request is about Sidekick saying callers' names (its own setting, "Say who's
 * calling"), asked after the picks such a request strays to. The sorter's prompt does not name
 * the setting, and its words pull to other tools in every language: "Stop announcing who is
 * calling" was picked as a phone setting and filled as the ringer on silent, "Say the name of
 * whoever calls me" as the list of calls (emulator, 23 Dec); in a probe of 22 such requests the
 * picks were a call, a message, a camera watch stopped, a place named and more (saynames bench).
 *
 * One letter from the request alone, in any language: on, off or something else. On and off are
 * the whole call (the setting and which way), so no argument pass follows; anything else, or no
 * clear letter, leaves the pick as it was. Turning it on still waits for Approve.
 *
 * Asked only where the request may have strayed, so an ordinary call or a torch costs no pass:
 * - by the pick alone for tools few requests go to (CALLER_STRAYS, decide.ts);
 * - by the filled call for the common ones (mayBeCallerCall, fill-call.ts): a phone setting only
 *   when it is a sound one, a call only when it names no one the phone knows, a setting of
 *   Sidekick's only when it is one of those that speak or are about calls.
 *
 * Pure but for the model call it is given; tested in __tests__/caller-pick-test.ts.
 */

export type CallerDo = 'on' | 'off';

const QUESTION = 'Which is it? Answer with one letter, A to E.';
const callerCase = (request: string) => `Request: ${JSON.stringify(request)}\n${QUESTION}`;

/** Made up, none of them a bench line. */
const CASES: [string, string][] = [
  ['Read me the name when a call comes in', 'A'],
  ['Mute my phone', 'E'],
  ['Der Name des Anrufers muss nicht mehr vorgelesen werden', 'B'],
  ['Any missed calls?', 'C'],
  ['No need to read my texts to me any more', 'D'],
  ['Ne lis plus le nom à chaque appel', 'B'],
  ['Phone the dentist', 'E'],
  ['Dímelo en voz alta cuando entre una llamada: quién es', 'A'],
  ['Stop the ringing', 'E'],
  ['Con quién hablé por teléfono ayer', 'C'],
  ['No more caller names, please', 'B'],
  ['Talk less', 'D'],
  ['Who kept ringing this morning?', 'C'],
  ['Chi ha appena telefonato?', 'C'],
  ['Hör auf zu sagen, wer dran ist', 'B'],
  ['Tell Anna I will call her later', 'E'],
  ['電話に出る前に誰からか声に出して', 'A'],
  ['昨日の電話は誰からだった?', 'C'],
  ['Wyłącz dźwięk połączeń', 'E'],
  ['Was there a call while I slept?', 'C'],
  ['Quem ligou ontem à noite?', 'C'],
  ['Who is it that rings every evening?', 'C'],
  ['Niet meer zeggen wie me opbelt', 'B'],
];

export const CALLER_SYSTEM =
  'You do not answer requests. You only say what a request to a phone assistant asks for, with ' +
  'one letter. The request may be in any language.\n' +
  'A: from now on, each time the phone rings, the assistant is to say aloud who is calling\n' +
  'B: the assistant is to stop saying aloud who is calling\n' +
  'C: a question, about calls that have already come: who called or has been calling, when, which were missed\n' +
  'D: the assistant’s other talking: reading its answers, messages or anything but callers aloud, on or off\n' +
  'E: anything else: the phone’s ringing, sound or volume made silent, louder or changed; ' +
  'phoning someone; a message\n\n' +
  CASES.map(([q, x]) => `${callerCase(q)}\n${x}`).join('\n\n');

export const CALLER_TOKENS = 2;

export const callerPrompt = (request: string) => callerCase(request.slice(0, 300));

/** On, off, false for something else, null when the reply is no clear letter. */
export function parseCaller(reply: string): CallerDo | false | null {
  const m = /^[\s"'`*([]*([A-E])(?![a-z])/i.exec(reply.normalize('NFKC'));
  const letter = m?.[1].toUpperCase();
  if (!letter) return null;
  return letter === 'A' ? 'on' : letter === 'B' ? 'off' : false;
}

const pastCase = (request: string) => `Request: ${JSON.stringify(request.slice(0, 300))}\nLetter:`;

/** Made up, none of them a bench line. */
const PAST_CASES: [string, string][] = [
  ['Read me the name when a call comes in', 'B'],
  ['Tell me whose call I got at lunch', 'A'],
  ['Wer war das eben am Telefon?', 'A'],
  ['Bei jedem Anruf den Namen nennen', 'B'],
  ['Dímelo en voz alta cuando entre una llamada: quién es', 'B'],
  ['Dime quién llamó antes', 'A'],
  ['Le nom de celui qui a téléphoné', 'A'],
  ['Dis qui sonne', 'B'],
  ['電話に出る前に誰からか声に出して', 'B'],
  ['さっき誰が電話してきた?', 'A'],
  ['Read me the calls I got', 'A'],
  ['Mów mi, kto telefonuje', 'B'],
  ['Leggi chi ha telefonato', 'A'],
  ['Nomina chi telefona', 'B'],
];

/**
 * Asked only of an "on": the letters above read a question about a call that came, or about what
 * was just said, as one (12 of 35 such questions, 9 languages; probe, 27 Dec). This one told all
 * 35 from the 25 requests that do want it.
 */
export const PAST_SYSTEM =
  'You read whether a request to a phone assistant is about what has happened, or about what is to come. In any language. One letter.\n' +
  'A: what has already happened: a call that came, who it was from, something just said or heard\n' +
  'B: what is to be done each time from now on, whenever a call comes in\n\n' +
  PAST_CASES.map(([q, x]) => `${pastCase(q)} ${x}`).join('\n\n');

/** The setting on or off as [question] asks, or null when it asks for neither. */
export async function readCaller(
  question: string,
  ask: (prompt: string, system: string, tokens: number) => Promise<string>,
): Promise<CallerDo | null> {
  const letter = (prompt: string, system: string) =>
    ask(prompt, system, CALLER_TOKENS).catch(() => '');
  const to = parseCaller(await letter(callerPrompt(question), CALLER_SYSTEM)) || null;
  if (to !== 'on') return to;
  return /^[\s"'`*([]*A(?![a-z])/i.test(await letter(pastCase(question), PAST_SYSTEM)) ? null : to;
}

/** The whole settings call the letter stands for. */
export const callerArgs = (to: CallerDo): Record<string, unknown> => ({
  do: to,
  setting: 'say_who_is_calling',
});

/**
 * The picks asked about by themselves: few requests go there, and these ones stray to them. Not
 * `repeat` or `reading`: "say that again" is asked often and must not wait for one more pass.
 */
export const CALLER_STRAYS: ReadonlySet<string> = new Set([
  'calls',
  'call_back',
  'reply_message',
  'stop_watching',
  'name_place',
  'name_voice',
  'interpreter',
  // "Say aloud who is calling" in German and Polish turned listening on (24 Dec).
  'listening',
  'translate',
]);

/** The phone's own settings that make or stop sound: what a request to stop announcing became. */
const SOUND_SETTINGS: ReadonlySet<string> = new Set([
  'ringer',
  'volume',
  'dnd',
  'do_not_disturb',
  'sound',
  'notifications',
]);

/** Sidekick's settings a request about callers' names is filled as, itself among them. */
const NEAR_SETTINGS: ReadonlySet<string> = new Set([
  'say_who_is_calling',
  'answer_calls_by_voice',
  'phone_calls_access',
  'read_messages_aloud',
  'speak_answers',
]);

/** The tools whose filled call is looked at (mayBeCallerCall). */
export const CALLER_FILLED: ReadonlySet<string> = new Set([
  'phone_setting',
  'call',
  'app_setting',
  'routine',
]);

/**
 * Whether a call as filled may be such a request. [known]: whether the person a phone call names
 * is one the phone knows (undefined: not looked up).
 */
export function mayBeCallerCall(
  picked: string,
  call: { tool: string | null; args: Record<string, unknown>; error?: string },
  known?: boolean,
): boolean {
  const setting = String(call.args.setting ?? '');
  if (picked === 'phone_setting') return SOUND_SETTINGS.has(setting);
  // Read out or listed changes nothing: only a change is looked at.
  if (picked === 'app_setting')
    return NEAR_SETTINGS.has(setting) && call.args.do !== 'get' && call.args.do !== 'list';
  // A routine set up with no word of when is none yet; one with its when keeps to itself.
  if (picked === 'routine')
    return (
      call.tool === 'routine' && call.args.do === 'add' && !String(call.args.when ?? '').trim()
    );
  if (picked !== 'call') return false;
  // Nobody named (it became a call back, or no call), or a name that is no contact and no number.
  if (call.tool !== 'call' || call.error) return true;
  return known === false && !/\d/.test(String(call.args.to ?? ''));
}
