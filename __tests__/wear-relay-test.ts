/** "Ask from the watch": the question goes into the one chat and the answer's words go back. */
import { ChatBridge, chatTail } from '@/features/ask/chat-bridge';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { answerForWatch } from '@/features/ask/wear-relay';
import { WEAR_ANSWER_MAX_MS, WEAR_SEE_PHONE, wearReplyFrom } from '@/features/ask/wear-relay-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const user = (text: string): ChatMessage => ({ id: 'u1', role: 'user', text, at: 1 });
const reply = (text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'a1',
  role: 'assistant',
  text,
  at: 2,
  ...extra,
});

describe('wearReplyFrom', () => {
  const q = 'where did I park?';
  it('waits while the answer is being written', () => {
    expect(wearReplyFrom(chatTail([user(q)], 'Thinking…'), q)).toBeNull();
    expect(wearReplyFrom(chatTail([user(q), reply('Level', { pending: true })]), q)).toBeNull();
  });
  it('gives the finished answer’s words', () => {
    expect(wearReplyFrom(chatTail([user(q), reply(' Level 2, by the lift. ')]), q)).toEqual({
      status: 'answer',
      text: 'Level 2, by the lift.',
    });
  });
  it('ignores the end of the chat when it is about another question', () => {
    expect(wearReplyFrom(chatTail([user('something else'), reply('Done.')]), q)).toBeNull();
    expect(wearReplyFrom(chatTail([]), q)).toBeNull();
  });
  it('sends the watch to the phone for an answer with no words, a failed or a stopped one', () => {
    const see = { status: 'failed', text: WEAR_SEE_PHONE };
    expect(wearReplyFrom(chatTail([user(q), reply('')]), q)).toEqual(see);
    expect(
      wearReplyFrom(chatTail([user(q), reply('x', { failed: { message: 'boom' } })]), q),
    ).toEqual(see);
    expect(wearReplyFrom(chatTail([user(q), reply('Lev', { stopped: true })]), q)).toEqual(see);
  });
});

describe('answerForWatch', () => {
  const q = 'what is 2 + 2?';
  /** A chat screen that records what it is sent and publishes what the test says. */
  function chat() {
    const bridge = new ChatBridge();
    const sent: string[] = [];
    bridge.setSender((text) => sent.push(text));
    return { bridge, sent };
  }

  it('asks in the one chat and resolves with the answer once it is written', async () => {
    const { bridge, sent } = chat();
    const timers: (() => void)[] = [];
    const p = answerForWatch(q, bridge, (fn) => timers.push(fn));
    expect(sent).toEqual([q]);
    bridge.publish(chatTail([user(q), reply('', { pending: true })], 'Thinking…'));
    bridge.publish(chatTail([user(q), reply('4.')]));
    await expect(p).resolves.toEqual({ status: 'answer', text: '4.' });
    // The timeout firing afterwards changes nothing.
    timers.forEach((t) => t());
  });

  it('says to look at the phone when no answer came in time', async () => {
    const { bridge } = chat();
    let late: (() => void) | undefined;
    let ms = 0;
    const p = answerForWatch(q, bridge, (fn, wait) => {
      late = fn;
      ms = wait;
    });
    late?.();
    await expect(p).resolves.toEqual({ status: 'failed', text: WEAR_SEE_PHONE });
    expect(ms).toBe(WEAR_ANSWER_MAX_MS);
  });

  it('a question with no words asks nothing', async () => {
    const { bridge, sent } = chat();
    await expect(answerForWatch('  ', bridge, () => 0)).resolves.toEqual({
      status: 'failed',
      text: WEAR_SEE_PHONE,
    });
    expect(sent).toEqual([]);
  });
});
