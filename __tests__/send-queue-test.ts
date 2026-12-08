import { withoutOffRecord } from '@/features/ask/chat-logic';
import {
  editQueued,
  enqueue,
  type QueuedMessage,
  takeNext,
  toFront,
  unansweredAfter,
  withoutQueued,
  WAITING_KEPT_MS,
  draftFromKept,
  waitingFromKept,
  waitingToKeep,
  askAgainOf,
  interruptedOf,
  withInflight,
  withOwed,
} from '@/features/ask/send-queue';
import { queuedLabel } from '@/features/ask/QueuedMessages';

const msg = (id: string, text = id, extra: Partial<QueuedMessage> = {}): QueuedMessage => ({
  id,
  text,
  at: 1,
  spoken: false,
  followUp: false,
  offRecord: false,
  ...extra,
});

describe('messages sent while answering', () => {
  it('wait in the order they were sent, trimmed; empty ones are not queued', () => {
    let q = enqueue([], msg('a', ' first '));
    q = enqueue(q, msg('b', 'second'));
    q = enqueue(q, msg('c', '   '));
    expect(q.map((m) => [m.id, m.text])).toEqual([
      ['a', 'first'],
      ['b', 'second'],
    ]);
  });

  it('are answered one at a time, first in first out', () => {
    const q = [msg('a'), msg('b'), msg('c')];
    const one = takeNext(q);
    expect(one.next?.id).toBe('a');
    expect(one.rest.map((m) => m.id)).toEqual(['b', 'c']);
    expect(takeNext([])).toEqual({ next: null, rest: [] });
  });

  it('one being edited does not start: the next one goes ahead of it', () => {
    const q = [msg('a'), msg('b')];
    const one = takeNext(q, 'a');
    expect(one.next?.id).toBe('b');
    expect(one.rest.map((m) => m.id)).toEqual(['a']);
    expect(takeNext([msg('a')], 'a')).toEqual({ next: null, rest: [msg('a')] });
  });

  it('can be edited in place or removed until they start', () => {
    const q = [msg('a'), msg('b'), msg('c')];
    expect(editQueued(q, 'b', ' new ').map((m) => m.text)).toEqual(['a', 'new', 'c']);
    expect(editQueued(q, 'b', '  ').map((m) => m.id)).toEqual(['a', 'c']);
    expect(withoutQueued(q, 'a').map((m) => m.id)).toEqual(['b', 'c']);
    expect(editQueued(q, 'gone', 'x')).toEqual(q);
  });

  it('Send now puts one first, the rest keep their order', () => {
    const q = [msg('a'), msg('b'), msg('c')];
    expect(toFront(q, 'c').map((m) => m.id)).toEqual(['c', 'a', 'b']);
    expect(toFront(q, 'gone')).toBe(q);
  });

  it('Off the record ones go when the mode is left', () => {
    const q = [msg('a'), msg('b', 'b', { offRecord: true })];
    expect(withoutOffRecord(q).map((m) => m.id)).toEqual(['a']);
  });
});

describe('a question stopped by Send now', () => {
  it('with no words of its answer yet is answered together with the new message', () => {
    const owed = unansweredAfter([], { question: 'weather?', text: ' ', stopped: 'now' });
    expect(owed).toEqual(['weather?']);
    expect(withOwed(owed, 'and tomorrow?')).toBe('weather?\n\nand tomorrow?');
  });

  it('keeps what was written: nothing is owed, the model has its part-answer in the chat', () => {
    expect(unansweredAfter([], { question: 'q', text: 'It is sun', stopped: 'now' })).toEqual([]);
  });

  it('plain Stop means not that one: nothing is carried', () => {
    expect(unansweredAfter([], { question: 'q', text: '', stopped: 'stop' })).toEqual([]);
  });

  it('two Send nows in a row before any words carry both; an answer clears them', () => {
    const one = unansweredAfter([], { question: 'a', text: '', stopped: 'now' });
    const two = unansweredAfter(one, { question: 'b', text: '', stopped: 'now' });
    expect(two).toEqual(['a', 'b']);
    expect(unansweredAfter(two, { question: 'c', text: 'done', stopped: null })).toEqual([]);
    expect(withOwed([], 'just this')).toBe('just this');
  });
});

describe('a photo sent while answering', () => {
  const photo = { path: '/cache/shot.jpg', at: 1, from: 'camera' as const };
  it('is queued with no words, and editing its words away keeps it', () => {
    let q = enqueue([], msg('p', '  ', { photo }));
    expect(q.map((m) => [m.id, m.text, m.photo?.path])).toEqual([['p', '', '/cache/shot.jpg']]);
    q = editQueued(q, 'p', '');
    expect(q).toHaveLength(1);
    q = editQueued(enqueue(q, msg('t', 'words')), 't', '');
    expect(q.map((m) => m.id)).toEqual(['p']);
  });
});

describe('messages that never started, kept for the next open', () => {
  const now = 1_000_000;

  it('come back in the order they were sent, asked as they were', () => {
    const q = [
      msg('a', 'first', { at: now - 5_000, spoken: true, where: 'Leeds' }),
      msg('b', 'second', { at: now - 4_000, label: 'Ask about this' }),
    ];
    const back = waitingFromKept(waitingToKeep(q), now);
    expect(back).toEqual(q);
  });

  it('nothing waiting keeps nothing', () => {
    expect(waitingToKeep([])).toBeNull();
    expect(waitingFromKept(null, now)).toEqual([]);
    expect(waitingFromKept('not json', now)).toEqual([]);
    expect(waitingFromKept('{"id":"a"}', now)).toEqual([]);
  });

  it('Off the record is never written', () => {
    const q = [msg('a', 'secret', { at: now, offRecord: true }), msg('b', 'plain', { at: now })];
    const raw = waitingToKeep(q)!;
    expect(raw).not.toContain('secret');
    expect(waitingFromKept(raw, now).map((m) => m.id)).toEqual(['b']);
    expect(waitingToKeep([q[0]])).toBeNull();
  });

  it('one sent too long ago is not asked by itself any more', () => {
    const q = [
      msg('old', 'old', { at: now - WAITING_KEPT_MS - 1 }),
      msg('new', 'new', { at: now - WAITING_KEPT_MS + 1 }),
      // A clock set back: not trusted either.
      msg('future', 'future', { at: now + 5 * 60_000 }),
    ];
    expect(waitingFromKept(waitingToKeep(q), now).map((m) => m.id)).toEqual(['new']);
  });

  it('a photo that is gone is left out; its message stays only with words', () => {
    const photo = { path: '/p/1.jpg', at: now, from: 'camera' as const };
    const q = [
      msg('a', '', { at: now, photo }),
      msg('b', 'what is this?', { at: now, photo }),
      msg('c', 'kept', { at: now, photo: { ...photo, path: '/p/2.jpg' } }),
    ];
    const back = waitingFromKept(waitingToKeep(q), now, (p) => p === '/p/2.jpg');
    expect(back.map((m) => [m.id, m.photo?.path])).toEqual([
      ['b', undefined],
      ['c', '/p/2.jpg'],
    ]);
  });

  it('a message about the attached file is not kept (the file is not there after)', () => {
    const file = { kind: 'pdf' as const, name: 'a.pdf', label: 'PDF · a.pdf' };
    expect(waitingToKeep([msg('a', 'Summarise this.', { at: now, file })])).toBeNull();
  });

  it('words left in the composer come back for a short absence only', () => {
    const raw = JSON.stringify({ text: 'half a quest', at: now });
    expect(draftFromKept(raw, now + 60_000)).toBe('half a quest');
    expect(draftFromKept(raw, now + WAITING_KEPT_MS + 1)).toBe('');
    expect(draftFromKept(null, now)).toBe('');
    expect(draftFromKept('{"text":3}', now)).toBe('');
  });

  it('a waiting message says it is getting ready while the app starts', () => {
    expect(queuedLabel(0, false, true)).toBe('Getting ready, sends by itself');
    expect(queuedLabel(1, false, true)).toBe('Getting ready, sends by itself');
    expect(queuedLabel(0, false, false)).toBe('Next');
    expect(queuedLabel(1, false, false)).toBe('Queued');
    expect(queuedLabel(0, true, true)).toBe('Editing');
  });
});

describe('the message being asked is kept until its answer begins', () => {
  it('goes first in what is kept, and comes back first after a kill, once', () => {
    const now = 1_000_000;
    const asking = msg('q1', 'What is the capital of Peru?', { at: now - 8000 });
    const waiting = msg('q2', 'And Chile?', { at: now - 5000 });
    const kept = waitingToKeep(withInflight(asking, [waiting]));
    expect(waitingFromKept(kept, now).map((m) => m.id)).toEqual(['q1', 'q2']);
    // Answer begun or done: nothing of it is kept any more.
    expect(waitingToKeep(withInflight(null, []))).toBeNull();
    // Never twice, even if it is also in the queue (a message put back in front).
    expect(withInflight(asking, [asking, waiting]).map((m) => m.id)).toEqual(['q1', 'q2']);
  });

  it('is not kept Off the record', () => {
    expect(waitingToKeep(withInflight(msg('q1', 'secret', { offRecord: true }), []))).toBeNull();
  });
});

describe('a started action is never repeated after a restart', () => {
  it('a kept message whose action started is not asked again, only reported', () => {
    const now = 1_000_000;
    const sent = msg('q1', 'Text Sam I am late', { at: now - 5000, acted: true });
    const plain = msg('q2', 'And Chile?', { at: now - 4000 });
    const kept = waitingFromKept(waitingToKeep(withInflight(sent, [plain])), now);
    expect(askAgainOf(kept).map((m) => m.id)).toEqual(['q2']);
    expect(interruptedOf(kept).map((m) => m.id)).toEqual(['q1']);
  });
});
