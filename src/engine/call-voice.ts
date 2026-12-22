/**
 * Phone side of "answer or decline a call by voice" (call-voice-logic.ts): Android only, and
 * only in hands-free mode with the setting on and the phone permission given. Calls.kt tells us
 * the phone rings (and who, when Android says); the caller is said, the microphone listens for
 * a few seconds, the model chooses, and the phone's own answer or decline is used. Nothing
 * about the call is kept.
 */
import { PermissionsAndroid, Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import {
  type CallChoice,
  CALL_SYSTEM,
  callChoicePrompt,
  callVoiceActive,
  handleRinging,
  parseCallChoice,
  type Ringing,
} from './call-voice-logic';
import { handsFreeOn } from './hands-free';
import { askLlm } from './llm';
import { errorLabel, logLabel } from './log';
import { checkThenRequest } from './permission-guard';
import { getSettings } from './settings';
import { StreamingSpeaker } from './speaker';
import { integrationsNative } from '@/integrations/native';

/** How long the microphone listens for "answer" or "decline" after the caller is said. */
const LISTEN_MS = 4000;
/** The longest a spoken line is waited for before listening starts anyway. */
const SAY_MAX_MS = 8000;

type Status = { declared: boolean; allowed: boolean; ringing: boolean };

function status(): Status {
  try {
    const raw = integrationsNative()?.callsStatus?.();
    if (raw) return JSON.parse(raw) as Status;
  } catch {}
  return { declared: false, allowed: false, ringing: false };
}

/** This build and phone can do it at all (Android 9+, permissions in the build). */
export const phoneCanAnswerByVoice = () => Platform.OS === 'android' && status().declared;

/** Android's phone permission is given. */
export const callVoiceAllowed = () => status().allowed;

/** Asks for Android's phone permission ("make and manage phone calls"); true when given. */
export async function requestCallVoice(): Promise<boolean> {
  if (!phoneCanAnswerByVoice()) return false;
  try {
    const perms = [
      'android.permission.READ_PHONE_STATE',
      'android.permission.ANSWER_PHONE_CALLS',
    ] as const;
    return await checkThenRequest(
      async () => (await Promise.all(perms.map((q) => PermissionsAndroid.check(q)))).every(Boolean),
      async () => {
        const r = await PermissionsAndroid.requestMultiple([...perms]);
        return Object.values(r).every((v) => v === PermissionsAndroid.RESULTS.GRANTED);
      },
    );
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Says [text] and resolves when the voice has finished (or after [SAY_MAX_MS]). */
function say(text: string): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      sub.remove();
      resolve();
    };
    const sub = SidekickNative.addListener('onVoiceIdle', finish);
    setTimeout(finish, SAY_MAX_MS);
    new StreamingSpeaker(true).finish(text);
  });
}

async function listen(): Promise<string> {
  SidekickNative.pttStart();
  await sleep(LISTEN_MS);
  const { text } = await SidekickNative.pttStop();
  return text;
}

async function choose(heard: string): Promise<CallChoice> {
  const { text } = await askLlm(callChoicePrompt(heard), null, () => {}, {
    system: CALL_SYSTEM,
    maxTokens: 3,
    scratch: true,
  });
  return parseCallChoice(text);
}

/**
 * Watches for ringing calls while the chat is open. [busy]: an answer is being written or the
 * user is talking, so the call is left to the phone. Returns a stop function.
 */
export function watchCalls(busy: () => boolean): () => void {
  const native = integrationsNative();
  if (Platform.OS !== 'android' || !native?.callsWatch || !native.addListener) return () => {};
  let ringing = false;
  let handling = false;
  let watching = false;
  // Listening for the phone state only while the setting is on and allowed.
  const sync = () => {
    const want = (getSettings().answerCallsByVoice ?? false) && callVoiceAllowed();
    if (want !== watching) {
      watching = want;
      native.callsWatch?.(want);
    }
  };
  sync();
  const poll = setInterval(sync, 30_000);
  const sub = native.addListener('onCall', (e) => {
    ringing = e.state === 'ringing';
    if (!ringing || handling) return;
    const active = callVoiceActive({
      android: true,
      setting: getSettings().answerCallsByVoice ?? false,
      handsFree: handsFreeOn(),
      phoneAllowed: callVoiceAllowed(),
    });
    if (!active || busy()) return;
    handling = true;
    // This call's caller is said here: "Say who's calling" (CallAnnounce.kt) stays quiet.
    native.callVoiceHandling?.();
    const call: Ringing = { name: e.name ?? null, number: e.number ?? null };
    void handleRinging(call, {
      say,
      listen,
      choose,
      answer: () => native.callAnswer?.() ?? false,
      decline: () => native.callDecline?.() ?? false,
      stillRinging: () => ringing,
    })
      .then((did) => console.log(`[call] ${logLabel(did)}`))
      .catch((err) => console.log(`[call] failed: ${errorLabel(err)}`))
      .finally(() => (handling = false));
  });
  return () => {
    clearInterval(poll);
    sub.remove();
    native.callsWatch?.(false);
  };
}
