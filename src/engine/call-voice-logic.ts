/**
 * Answering or declining a ringing call by voice (Android, hands-free mode only): who is
 * calling is said, the user's next words are heard for a few seconds, and the model says
 * whether they mean answer, decline or neither, in any wording or language. Code only runs the
 * rounds and the phone's own answer / decline. Pure; the phone side is call-voice.ts and
 * Calls.kt. Tested in __tests__/device-tools-test.ts.
 *
 * iPhone: not possible. iOS gives apps no way to see, answer or end a phone call that is not
 * their own (CallKit covers only an app's own VoIP calls).
 */

export type Ringing = {
  /** The caller's name from the phone's contacts, when the number is known and saved there. */
  name: string | null;
  /** The number, when Android gives it (Sidekick is the default assistant with call history). */
  number: string | null;
};

export type CallChoice = 'answer' | 'decline' | 'none';

/** The setting is on, the mode is hands-free, and Android gave what answering needs. */
export function callVoiceActive(o: {
  android: boolean;
  setting: boolean;
  handsFree: boolean;
  /** Android's "make and manage phone calls" permission (ring state, answer, end). */
  phoneAllowed: boolean;
  speechAllowed: boolean;
}): boolean {
  return o.android && o.setting && o.handsFree && o.phoneAllowed && o.speechAllowed;
}

/** A number said digit by digit ("07700 900123" → "0 7 7 0 0, 9 0 0 1 2 3"). */
export function spokenNumber(number: string): string {
  return number
    .trim()
    .split(/\s+/)
    .map((part) =>
      part
        .replace(/[^\d+]/g, '')
        .split('')
        .join(' '),
    )
    .filter(Boolean)
    .join(', ');
}

/** What is said when the phone rings: who is calling, and that it can be answered by voice. */
export function callAnnouncement(call: Ringing): string {
  const who = call.name?.trim()
    ? call.name.trim()
    : call.number?.trim()
      ? spokenNumber(call.number)
      : null;
  return `${who ? `Call from ${who}.` : 'Someone is calling.'} Answer or decline?`;
}

export const CALL_SYSTEM =
  'The phone is ringing. You only say what the user wants done with the call, with one letter.';

/** The forced choice put to the model with the words heard while the phone rang. */
export function callChoicePrompt(heard: string): string {
  const said = heard.length > 200 ? `${heard.slice(0, 200)}…` : heard;
  return (
    `While the phone was ringing the user said: ${JSON.stringify(said)}\n` +
    'Do they want to pick the call up (A), to reject it (B), or is it about something else or ' +
    'unclear (C)? Answer A, B or C.'
  );
}

/** The model's letter; anything else leaves the call ringing. */
export function parseCallChoice(reply: string): CallChoice {
  const m = /^\W*([ABC])\b/i.exec(reply.trim());
  const letter = m?.[1].toUpperCase();
  return letter === 'A' ? 'answer' : letter === 'B' ? 'decline' : 'none';
}

export type CallDeps = {
  say: (text: string) => Promise<void>;
  /** The words heard in the next few seconds ('' for none). */
  listen: () => Promise<string>;
  choose: (heard: string) => Promise<CallChoice>;
  answer: () => boolean;
  decline: () => boolean;
  stillRinging: () => boolean;
};

/** How many times the caller is said and the user listened to before the call is left alone. */
export const CALL_ROUNDS = 2;

/**
 * One ringing call: say who, listen, let the model choose; once more when nothing clear was
 * heard. Returns what was done. The call is never touched unless the model said A or B.
 */
export async function handleRinging(call: Ringing, d: CallDeps): Promise<CallChoice> {
  for (let round = 0; round < CALL_ROUNDS; round++) {
    if (!d.stillRinging()) return 'none';
    await d.say(round === 0 ? callAnnouncement(call) : 'Answer or decline?');
    if (!d.stillRinging()) return 'none';
    const heard = (await d.listen()).trim();
    if (!heard) continue;
    const choice = await d.choose(heard);
    if (!d.stillRinging()) return 'none';
    if (choice === 'answer') return d.answer() ? 'answer' : 'none';
    if (choice === 'decline') return d.decline() ? 'decline' : 'none';
  }
  return 'none';
}
