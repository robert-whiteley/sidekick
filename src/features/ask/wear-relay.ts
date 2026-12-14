import { Platform } from 'react-native';

import { t } from '@/i18n';
import SidekickNative from '../../../modules/sidekick-native';
import { type ChatBridge, chatBridge } from './chat-bridge';
import {
  WEAR_ANSWER_MAX_MS,
  WEAR_SEE_PHONE,
  wearReplyFrom,
  type WearReply,
} from './wear-relay-logic';

type Ask = { id: string; node: string; text: string };

/**
 * Sends the watch's question into the chat and resolves with what goes back: the answer's words
 * once it is written, or "see the phone" when none came in time. [wait] is the timer (tests).
 */
export function answerForWatch(
  text: string,
  bridge: ChatBridge = chatBridge,
  wait: (fn: () => void, ms: number) => unknown = setTimeout,
): Promise<WearReply> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (r: WearReply) => {
      if (done) return;
      done = true;
      stop();
      resolve(r);
    };
    const look = () => {
      const r = wearReplyFrom(bridge.tail, text);
      if (r) finish(r);
    };
    const stop = bridge.subscribe(look);
    wait(() => finish({ status: 'failed', text: t(WEAR_SEE_PHONE) }), WEAR_ANSWER_MAX_MS);
    if (!bridge.send(text)) finish({ status: 'failed', text: t(WEAR_SEE_PHONE) });
  });
}

/** Call once at start-up (Android): answers questions from the watch. Returns the stop. */
export function startWearRelay(): () => void {
  if (Platform.OS !== 'android' || !SidekickNative.wearReply) return () => {};
  const sub = SidekickNative.addListener('onWearAsk', (e: Ask) => {
    console.log(`[wear] question from the watch (${e.text.length} characters)`);
    void answerForWatch(e.text).then((r) => {
      if (r.status === 'answer')
        console.log(`[wear] answer sent back (${r.text.length} characters)`);
      else console.log('[wear] no answer in time or no words: the watch is sent to the phone');
      SidekickNative.wearReply?.(e.node, e.id, r.status, r.text);
    });
  });
  return () => sub.remove();
}
