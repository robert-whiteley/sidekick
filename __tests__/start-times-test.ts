import { StartTimes } from '@/engine/start-times';

describe('the stages of a start', () => {
  it('are logged once each, with the time since the start', () => {
    let now = 1_000;
    const lines: string[] = [];
    const t = new StartTimes(
      () => now,
      (l) => lines.push(l),
    );
    now = 1_400;
    expect(t.mark('chat on screen')).toBe(400);
    now = 4_000;
    expect(t.mark('model ready')).toBe(3_000);
    // Reached again (the model loaded again after memory pressure): the first time stands.
    now = 90_000;
    expect(t.mark('model ready')).toBe(3_000);
    expect(t.at('model ready')).toBe(3_000);
    expect(t.at('first answer')).toBeNull();
    expect(lines).toEqual(['[start] chat on screen +400 ms', '[start] model ready +3000 ms']);
  });
});

describe('the first page of the chat', () => {
  it('is smaller than a full page, so the latest messages show first', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { FIRST_HISTORY_EXCHANGES, HISTORY_EXCHANGES } = require('@/features/ask/chat-logic');
    expect(FIRST_HISTORY_EXCHANGES).toBeLessThan(HISTORY_EXCHANGES);
    expect(FIRST_HISTORY_EXCHANGES).toBeGreaterThanOrEqual(5);
  });
});
