import { PENDING_WINDOW_MS, PendingRequests } from '@/engine/pending-request';

describe('a request waiting for a setting', () => {
  it('is handed to the chat when its setting comes on in time, once', () => {
    const p = new PendingRequests();
    const asked: string[] = [];
    p.onRun((q) => asked.push(q));
    p.remember(' when will it next rain ', 'online_lookup', 1000);
    expect(p.waiting(1000)).toEqual({
      question: 'when will it next rain',
      setting: 'online_lookup',
      at: 1000,
    });
    expect(p.settingOn('location_memory', 2000)).toBe(false); // another setting
    expect(asked).toEqual([]);
    expect(p.settingOn('online_lookup', 1000 + PENDING_WINDOW_MS)).toBe(true);
    expect(asked).toEqual(['when will it next rain']);
    expect(p.settingOn('online_lookup', 3000)).toBe(false);
    expect(asked).toHaveLength(1);
  });

  it('is dropped after the window', () => {
    const p = new PendingRequests();
    const run = jest.fn();
    p.onRun(run);
    p.remember('will it rain', 'online_lookup', 0);
    expect(p.settingOn('online_lookup', PENDING_WINDOW_MS + 1)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(p.waiting(PENDING_WINDOW_MS + 1)).toBeNull();
  });

  it('keeps only the latest request, and nothing for an empty one', () => {
    const p = new PendingRequests();
    p.remember('first', 'online_lookup', 0);
    p.remember('second', 'online_lookup', 10);
    expect(p.take('online_lookup', 20)).toBe('second');
    expect(p.take('online_lookup', 20)).toBeNull();
    p.remember('  ', 'online_lookup', 30);
    expect(p.waiting(30)).toBeNull();
    p.remember('third', 'online_lookup', 40);
    p.clear();
    expect(p.waiting(40)).toBeNull();
  });

  it('keeps one request for each thing that blocks', () => {
    const p = new PendingRequests();
    p.remember('call Mum', 'access:contacts', 0);
    p.remember("what's on tomorrow", 'access:calendar', 10);
    expect(p.waiting(20)?.question).toBe("what's on tomorrow");
    expect(p.take('access:contacts', 20)).toBe('call Mum');
    expect(p.take('access:calendar', 20)).toBe("what's on tomorrow");
    expect(p.waiting(20)).toBeNull();
  });

  it('waits for a chat to be open: with nobody to ask it, the request stays', () => {
    const p = new PendingRequests();
    p.remember('will it rain', 'online_lookup', 0);
    expect(p.settingOn('online_lookup', 10)).toBe(false);
    const asked: string[] = [];
    const stop = p.onRun((q) => asked.push(q));
    expect(p.settingOn('online_lookup', 20)).toBe(true);
    expect(asked).toEqual(['will it rain']);
    stop();
    p.remember('again', 'online_lookup', 30);
    expect(p.settingOn('online_lookup', 40)).toBe(false);
  });

  it("hands back the router's words with the request, once, for that request only", () => {
    const p = new PendingRequests();
    p.remember('when will it next rain', 'online_lookup', 0, "what's the weather today");
    expect(p.routedFor('when will it next rain', 5)).toBeNull(); // not handed back yet
    p.onRun(() => {});
    expect(p.settingOn('online_lookup', 10)).toBe(true);
    expect(p.routedFor('something else', 11)).toBeNull();
    expect(p.routedFor('when will it next rain', 12)).toBe("what's the weather today");
    expect(p.routedFor('when will it next rain', 13)).toBeNull();
    p.remember('call Mum', 'access:contacts', 20);
    expect(p.take('access:contacts', 21)).toBe('call Mum');
    expect(p.routedFor('call Mum', 22)).toBeNull();
  });
});

describe('the picture model download outlasts the default window', () => {
  it('keeps the request for an hour and hands it back when the model is in', () => {
    const p = new PendingRequests();
    const asked: string[] = [];
    p.onRun((q) => asked.push(q));
    p.remember('draw me a fox', 'picture-model', 0);
    p.remember('will it rain', 'online_lookup', 0);
    expect(p.waiting(PENDING_WINDOW_MS + 1)?.setting).toBe('picture-model');
    expect(p.settingOn('picture-model', 30 * 60_000)).toBe(true);
    expect(asked).toEqual(['draw me a fox']);
    p.remember('draw a cat', 'picture-model', 0);
    expect(p.settingOn('picture-model', 61 * 60_000)).toBe(false);
  });
});
