/**
 * The chat opens clean after a gap, and the past comes back by "Earlier conversation", a search,
 * or a quoted line under an answer that jumps to it (fresh-view.ts, SourcesChip.tsx).
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import { dayLabel } from '@/features/memory/timeline-logic';
import { givenNotes, sourceOf } from '@/engine/answer-source';
import { historyToMessages, type ChatMessage } from '@/features/ask/chat-logic';
import {
  chatHitOf,
  dayHeadings,
  FRESH_GAP_MS,
  FRESH_NEW_DAY_GAP_MS,
  isFreshView,
  lastTurnAt,
  loadUntilMoment,
  messageOfMoment,
  onJumpRequest,
  openingView,
  openingViewOf,
  quoteOf,
  requestJump,
  sessionDivider,
  snippetAround,
  visibleFrom,
} from '@/features/ask/fresh-view';
import { SourcesChip } from '@/features/ask/SourcesChip';
import { LIGHT } from '@/features/ask/theme';
import { CHAT_RECALL_MAX, pickRecalled } from '@/memory/search-logic';
import type { Moment } from '@/memory/store';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const H = 3_600_000;
const at = (s: string) => new Date(s).getTime();

describe('the gap that opens the chat clean', () => {
  const now = at('2026-12-07T09:00:00');
  test('a few hours away is clean, a short break is not', () => {
    expect(isFreshView(now - FRESH_GAP_MS, now)).toBe(true);
    expect(isFreshView(now - FRESH_GAP_MS + 1, now)).toBe(false);
    expect(isFreshView(now - 20 * 60_000, now)).toBe(false);
  });
  test('a new day opens clean after a shorter gap, not just past midnight', () => {
    expect(isFreshView(at('2026-12-06T22:30:00'), now)).toBe(true); // 10.5 h
    const late = at('2026-12-07T00:20:00');
    expect(isFreshView(at('2026-12-06T23:50:00'), late)).toBe(false); // 30 min across midnight
    expect(isFreshView(at('2026-12-06T23:30:00'), at('2026-12-07T00:40:00'))).toBe(true); // 70 min
    expect(FRESH_NEW_DAY_GAP_MS).toBeLessThan(FRESH_GAP_MS);
  });
  test('nothing said yet, or a clock in the future: not clean', () => {
    expect(isFreshView(undefined, now)).toBe(false);
    expect(isFreshView(now + H, now)).toBe(false);
  });
  test('the opening view comes from the saved chat state alone (no history query)', () => {
    const turns: { q: string; a: string; at: number }[] = [
      { q: 'a', a: 'b', at: now - 30 * H },
      { q: 'c', a: 'd', at: now - 6 * H },
    ];
    expect(lastTurnAt(turns)).toBe(now - 6 * H);
    expect(openingView(lastTurnAt(turns), now)).toBe('fresh');
    expect(openingView(lastTurnAt([{ at: now - H / 2 }]), now)).toBe('recent');
    expect(openingView(lastTurnAt([]), now)).toBe('recent');
  });
  test('the newest saved message counts when the chat state is empty or stale', () => {
    expect(openingViewOf(undefined, now - 30 * H, now)).toBe('fresh');
    expect(openingViewOf(now - 30 * H, now - 10 * 60_000, now)).toBe('recent');
    expect(openingViewOf(now - 10 * 60_000, now - 30 * H, now)).toBe('recent');
    expect(openingViewOf(undefined, undefined, now)).toBe('recent');
  });
  test('a clean view hides what came before it and shows what is said after', () => {
    const items = [{ at: 1 }, { at: 5 }, { at: 9 }];
    expect(visibleFrom(items, 5)).toEqual([{ at: 5 }, { at: 9 }]);
    expect(visibleFrom(items, null)).toBe(items);
  });
});

describe('day headings', () => {
  test('one before each new day; none for the first message of today', () => {
    const now = at('2026-12-07T12:00:00');
    const items = [
      { key: 'a', at: at('2026-12-05T10:00:00') },
      { key: 'b', at: at('2026-12-05T10:05:00') },
      { key: 'c', at: at('2026-12-06T09:00:00') },
      { key: 'd', at: at('2026-12-07T08:00:00') },
    ];
    const h = dayHeadings(items, now);
    expect([...h.keys()]).toEqual(['a', 'c', 'd']);
    expect(h.get('c')).toBe('Yesterday');
    expect(h.get('d')).toBe('Today');
    expect(dayHeadings(items.slice(3), now).size).toBe(0);
  });
});

/** 120 saved exchanges, one an hour, newest last. */
const rows = Array.from({ length: 120 }, (_, i) => ({
  id: i + 1,
  at: 1_000_000 + i * H,
  kind: 'answer',
  text: `Q: question ${i + 1}\nA: answer ${i + 1}`,
}));
const all = historyToMessages(rows);
/** The loader the chat uses: the newest [n] exchanges saved before [before]. */
const pager =
  (n: number, calls: number[] = []) =>
  async (before?: number) => {
    calls.push(before ?? -1);
    return historyToMessages(rows.filter((r) => r.at < (before ?? Infinity)).slice(-n));
  };

describe('jumping to an old exchange', () => {
  test('pages back until the exchange is found, only what is missing is added', async () => {
    const have = all.filter((m) => (m.momentId ?? 0) > 100); // the newest 20 exchanges on screen
    const calls: number[] = [];
    const r = await loadUntilMoment(7, have, pager(30, calls));
    expect(r.found).toBe(true);
    expect(calls.length).toBe(4); // exchanges 100..71, 70..41, 40..11, then 10..1 holds 7
    const merged = [...r.older, ...have];
    expect(messageOfMoment(merged, 7)?.text).toBe('answer 7');
    expect(new Set(merged.map((m) => m.id)).size).toBe(merged.length);
    expect(merged.map((m) => m.at)).toEqual([...merged.map((m) => m.at)].sort((a, b) => a - b));
  });
  test('from a clean view (nothing loaded) it starts at the newest', async () => {
    const r = await loadUntilMoment(110, [], pager(30));
    expect(r.found).toBe(true);
    expect(r.older.at(-1)?.text).toBe('answer 120');
  });
  test('already on screen: nothing is loaded', async () => {
    const pageFn = jest.fn(pager(30));
    const r = await loadUntilMoment(118, all.slice(-20), pageFn);
    expect(r.found).toBe(true);
    expect(pageFn).not.toHaveBeenCalled();
  });
  test('an exchange that is not saved: it stops at the oldest, found false', async () => {
    const r = await loadUntilMoment(9999, all.slice(-20), pager(50));
    expect(r.found).toBe(false);
    expect(r.older.length).toBe(220); // every exchange before the 10 on screen, two messages each
  });
  test('the answer is the message to go to', () => {
    expect(messageOfMoment(all, 5)?.role).toBe('assistant');
  });
});

describe('quotes, hits and the jump channel', () => {
  test('a quote is short, plain and cut at a word', () => {
    const q = quoteOf(
      '**Roast** the chicken at 200C for about 20 minutes per 500 g, then rest it for ten minutes before carving it up for everyone at the table',
    );
    expect(q.length).toBeLessThanOrEqual(112);
    expect(q.startsWith('Roast the chicken')).toBe(true);
    expect(q.endsWith('…')).toBe(true);
    expect(quoteOf('Short one.')).toBe('Short one.');
  });
  test('a search hit is a saved exchange; its snippet is around the match', () => {
    const h = chatHitOf({
      id: 4,
      at: 1,
      text: 'Q: chicken?\nA: ' + 'x '.repeat(80) + 'brine it first',
    });
    expect(h).toMatchObject({ momentId: 4, question: 'chicken?' });
    expect(snippetAround(h!.answer, ['brine'])).toContain('brine it first');
    expect(chatHitOf({ id: 5, at: 1, text: 'just a note' })).toBeUndefined();
  });
  test('a request reaches the open chat; none open: false', () => {
    const got: number[] = [];
    expect(requestJump(1)).toBe(false);
    const off = onJumpRequest((id) => got.push(id));
    expect(requestJump(42)).toBe(true);
    off();
    expect(got).toEqual([42]);
    expect(requestJump(2)).toBe(false);
  });
});

describe('recall returns the exchange with its id', () => {
  const moment = (id: number, kind: string, text: string): Moment => ({
    id,
    kind,
    at: at('2026-12-03T10:12:00'),
    text,
    speakerId: null,
    speakerName: null,
    isOwner: true,
    photoPath: null,
    place: null,
  });
  const chicken = moment(
    31,
    'answer',
    'Q: how do I cook chicken?\nA: Roast it at 200C for 20 minutes per 500 g, then rest it.',
  );

  test('only the memory route lets earlier exchanges in, after the other notes', () => {
    const ranked = [
      chicken,
      moment(1, 'note', 'a'),
      moment(2, 'speech', 'b'),
      moment(3, 'answer', 'Q: x\nA: y'),
      moment(4, 'answer', 'Q: z\nA: w'),
    ];
    expect(pickRecalled(ranked, 8, false).map((m) => m.id)).toEqual([1, 2]);
    const on = pickRecalled(ranked, 8, true).map((m) => m.id);
    expect(on).toEqual([1, 2, 31, 3]);
    expect(on.length - 2).toBe(CHAT_RECALL_MAX);
    expect(pickRecalled(ranked, 3, true).length).toBe(3);
  });

  test('the source names the exchange: id, quote and day, as a quiet jump line', () => {
    const src = sourceOf(givenNotes([], [chicken])[0], new Date('2026-12-07T09:00:00'));
    expect(src.chat).toMatchObject({
      momentId: 31,
      day: dayLabel(chicken.at, new Date('2026-12-07T09:00:00')),
    });
    expect(src.chat?.quote).toContain('Roast it at 200C');
    expect(src.chat?.quote).not.toContain('how do I cook');
    // Notes that are not chat exchanges stay as they were.
    expect(sourceOf({ moment: moment(2, 'note', 'Bins on Tuesday.') }).chat).toBeUndefined();
  });

  test('tapping the line asks the chat to open that exchange', async () => {
    const src = sourceOf(givenNotes([], [chicken])[0], new Date('2026-12-07T09:00:00'));
    const got: number[] = [];
    const off = onJumpRequest((id) => got.push(id));
    await render(<SourcesChip memory={src} theme={LIGHT} />);
    await fireEvent.press(screen.getByRole('button'));
    await fireEvent.press(screen.getByRole('link'));
    off();
    expect(got).toEqual([31]);
    expect(screen.getByText(/Roast it at 200C/)).toBeTruthy();
  });
});

test('messages keep their saved id, so a recalled one is found', () => {
  const m: ChatMessage | undefined = all.find((x) => x.momentId === 60 && x.role === 'user');
  expect(m?.text).toBe('question 60');
});

describe('the divider between earlier chat and this conversation', () => {
  const now = at('2026-12-09T15:00:00');
  test('says when the earlier chat ended, with the day', () => {
    const start = at('2026-12-09T14:50:00');
    const d = sessionDivider([{ at: at('2026-12-08T18:21:00') }, { at: start + 1000 }], start, now);
    expect(d?.at).toBe(start);
    expect(d?.label).toMatch(/18[:.]21|6[:.]21/);
    expect(d?.label.startsWith('Yesterday')).toBe(true);
    const same = sessionDivider([{ at: at('2026-12-09T09:10:00') }], start, now);
    expect(same?.label.startsWith('Today')).toBe(true);
  });
  test('none without a pause or without earlier chat', () => {
    expect(sessionDivider([{ at: 5 }], null, now)).toBeNull();
    expect(sessionDivider([{ at: now }], now - 1000, now)).toBeNull();
  });
});
