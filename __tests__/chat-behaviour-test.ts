import { Conversation } from '@/engine/conversation';
import {
  type ChatMessage,
  FAILED_TEXT,
  finishedAnnouncement,
  lastExchange,
  nearBottom,
  nearTop,
  oldestSavedAt,
} from '@/features/ask/chat-logic';

const q = (extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'u',
  role: 'user',
  text: 'What is the capital of Peru?',
  at: 1,
  ...extra,
});
const failed = (extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'a',
  role: 'assistant',
  text: '',
  at: 1,
  failed: { message: FAILED_TEXT },
  ...extra,
});

test('a failed or stalled answer can be tried again, though nothing was saved', () => {
  expect(lastExchange([q(), failed()])?.reply.id).toBe('a');
  // A part-answer that then stalled.
  expect(lastExchange([q(), failed({ text: 'Lima is' })])?.reply.id).toBe('a');
  // Off the record too: there is nothing saved to take back.
  expect(lastExchange([q({ offRecord: true }), failed({ offRecord: true })])).not.toBeNull();
});

test('still no Try again while writing, for a photo question or with nothing to ask', () => {
  expect(lastExchange([q(), failed({ pending: true })])).toBeNull();
  expect(
    lastExchange([q({ media: [{ momentAt: 1, kind: 'photo', path: '/p.jpg' }] }), failed()]),
  ).toBeNull();
  expect(lastExchange([q({ text: ' ' }), failed()])).toBeNull();
  // An answer that neither failed nor was saved (a rule's reply) stays as it was.
  expect(lastExchange([q(), failed({ failed: undefined, text: 'Hi' })])).toBeNull();
});

test('older history continues from the oldest saved exchange on screen', () => {
  const msgs: ChatMessage[] = [
    { id: 'x', role: 'assistant', text: 'notice', at: 1 },
    { id: 'h5q', role: 'user', text: 'a', at: 50, momentId: 5 },
    { id: 'h9q', role: 'user', text: 'b', at: 90, momentId: 9 },
  ];
  expect(oldestSavedAt(msgs)).toBe(50);
  expect(oldestSavedAt([msgs[0]])).toBeUndefined();
});

test('the chat follows the answer only near its end; older history loads near the top', () => {
  const at = (offsetY: number) => ({ offsetY, contentHeight: 2000, viewHeight: 600 });
  expect(nearBottom(at(1400))).toBe(true);
  expect(nearBottom(at(1340))).toBe(true);
  expect(nearBottom(at(1000))).toBe(false);
  expect(nearTop(at(0))).toBe(true);
  expect(nearTop(at(400))).toBe(false);
});

test('a finished answer is announced to screen readers, unless it is read out anyway', () => {
  expect(finishedAnnouncement('Lima.', false)).toBe('Answer: Lima.');
  expect(finishedAnnouncement('x'.repeat(400), false)).toBe('Answer ready');
  expect(finishedAnnouncement('Lima.', true)).toBe('');
  expect(finishedAnnouncement('  ', false)).toBe('');
});

test('New chat: the model starts fresh, with no previous exchange or summary carried over', () => {
  const c = new Conversation({ summary: 'Talked about Peru.', turns: [] });
  c.record('capital of Peru?', 'Lima.', 100, 1000);
  c.started(400);
  c.reset();
  expect(c.state).toEqual({ summary: '', turns: [] });
  expect(c.state.turns.at(-1)).toBeUndefined();
  expect(c.keepHistory()).toBe(false);
});
