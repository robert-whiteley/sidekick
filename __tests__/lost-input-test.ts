import {
  enqueue,
  takeNext,
  toFront,
  unansweredAfter,
  waitingFromKept,
  waitingToKeep,
  withOwed,
  withInflight,
  type QueuedMessage,
} from '../src/features/ask/send-queue';

const msg = (id: string, text: string, extra: Partial<QueuedMessage> = {}): QueuedMessage => ({
  id,
  text,
  at: 1000,
  spoken: false,
  followUp: false,
  offRecord: false,
  ...extra,
});

/**
 * Every shown turn is answered: a tiny model of the chat's turn loop (queue, owed questions, stop
 * reasons) that mirrors AskScreen's ask()/pump(), so each way a turn could be lost is a race here.
 */
function chat() {
  let queue: QueuedMessage[] = [];
  let owed: string[] = [];
  let busy: { q: string; owed: string[] } | null = null;
  const answered: string[] = [];
  const api = {
    send(m: QueuedMessage) {
      if (busy) queue = enqueue(queue, m);
      else api.start(m);
    },
    start(m: QueuedMessage) {
      busy = { q: m.text, owed };
      owed = [];
    },
    pump() {
      if (busy) return;
      const { next, rest } = takeNext(queue);
      if (!next) return;
      queue = rest;
      api.start(next);
    },
    sendNow(id: string) {
      queue = toFront(queue, id);
      api.end({ text: '', stopped: 'now' });
    },
    end(o: { text: string; stopped: 'stop' | 'now' | null; failed?: boolean }) {
      const b = busy!;
      busy = null;
      owed = unansweredAfter(b.owed, {
        question: b.q,
        text: o.text,
        stopped: o.stopped,
        failed: o.failed,
      });
      if (!o.stopped && !o.failed) answered.push(withOwed(b.owed, b.q));
      if (o.stopped === 'now' && o.text.trim()) answered.push(b.q);
      api.pump();
    },
    get queue() {
      return queue;
    },
    get owed() {
      return owed;
    },
    get busy() {
      return busy;
    },
    answered,
  };
  return api;
}

describe('no shown turn is lost', () => {
  test('said during an answer: queued, answered right after', () => {
    const c = chat();
    c.send(msg('a', 'first'));
    c.send(msg('b', 'second'));
    c.end({ text: 'ok', stopped: null });
    expect(c.busy?.q).toBe('second');
    c.end({ text: 'ok', stopped: null });
    expect(c.answered).toEqual(['first', 'second']);
  });

  test('send now on a queued turn before the first has a word: the first is answered with it', () => {
    const c = chat();
    c.send(msg('a', 'first'));
    c.send(msg('b', 'second'));
    c.sendNow('b');
    expect(c.busy?.q).toBe('second');
    c.end({ text: 'ok', stopped: null });
    expect(c.answered).toEqual(['first\n\nsecond']);
  });

  test('send now after the first began to answer: its words stay, the next goes', () => {
    const c = chat();
    c.send(msg('a', 'first'));
    c.send(msg('b', 'second'));
    c.end({ text: 'Well', stopped: 'now' });
    expect(c.busy?.q).toBe('second');
    expect(c.owed).toEqual([]);
  });

  test('barge-in before a word: the stopped question is owed and asked again', () => {
    const c = chat();
    c.send(msg('a', 'what time is it'));
    c.end({ text: '', stopped: 'now' }); // barge-in: nothing queued yet
    expect(c.owed).toEqual(['what time is it']);
  });

  test('two Send nows in a row keep every question', () => {
    const c = chat();
    c.send(msg('a', 'one'));
    c.send(msg('b', 'two'));
    c.send(msg('c', 'three'));
    c.sendNow('b'); // stops one: owed
    c.sendNow('c'); // stops two (carrying one): both owed
    expect(c.busy?.q).toBe('three');
    expect(c.busy?.owed).toEqual(['one', 'two']);
    c.end({ text: 'ok', stopped: null });
    expect(c.answered).toEqual(['one\n\ntwo\n\nthree']);
  });

  test('an answer that fails on its own does not lose the owed questions it carried', () => {
    const c = chat();
    c.send(msg('a', 'one'));
    c.send(msg('b', 'two'));
    c.sendNow('b'); // one is owed, carried by two
    c.end({ text: '', stopped: null, failed: true });
    expect(c.owed).toEqual(['one']);
  });

  test('plain Stop means not that one, and nothing else is lost', () => {
    const c = chat();
    c.send(msg('a', 'one'));
    c.send(msg('b', 'two'));
    c.end({ text: '', stopped: 'stop' });
    expect(c.busy?.q).toBe('two');
    expect(c.owed).toEqual([]);
  });

  test('Stop racing the end of an answer: the queued turn still starts', () => {
    const c = chat();
    c.send(msg('a', 'one'));
    c.send(msg('b', 'two'));
    c.end({ text: 'done', stopped: null });
    // A late Stop with nothing running does not touch the queue.
    expect(c.busy?.q).toBe('two');
  });

  test('the turn being edited waits; the others go', () => {
    const q = [msg('a', 'edit me'), msg('b', 'other')];
    expect(takeNext(q, 'a').next?.id).toBe('b');
    expect(takeNext([msg('a', 'edit me')], 'a').next).toBeNull();
  });

  test('closed or killed while waiting: the turn in flight and the queue are kept for the next open', () => {
    const inflight = msg('a', 'being asked');
    const kept = waitingToKeep(withInflight(inflight, [msg('b', 'waiting')]));
    const back = waitingFromKept(kept, 2000);
    expect(back.map((m) => m.text)).toEqual(['being asked', 'waiting']);
  });
});
