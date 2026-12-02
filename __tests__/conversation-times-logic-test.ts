/**
 * Times and breaks in the "Show conversation" panel: bursts share one time, new conversations
 * (the notes' own split) get a divider with the gap, new days a heading; recent times are
 * relative, older ones the clock; TalkBack hears every line's time.
 */
import {
  clockTime,
  conversationRows,
  gapLabel,
  nextTickIn,
  type Row,
  shortTime,
  spokenTime,
  TICK_MS,
} from '@/features/ask/conversation-times-logic';
import { NOTE_SILENCE_MS } from '@/memory/conversation-note-logic';

const MIN = 60_000;
// 2 Dec 2026, 18:00 local time.
const NOW = new Date(2026, 11, 2, 18, 0).getTime();
const at = (h: number, m: number, s = 0, day = 2) => new Date(2026, 11, day, h, m, s).getTime();
const line = (t: number) => ({ at: t, text: `line at ${t}` });

const brief = (rows: Row<{ at: number }>[]) =>
  rows.map((r) =>
    r.kind === 'line' ? (r.time ?? '·') : r.kind === 'day' ? `[${r.label}]` : `— ${r.label} —`,
  );

describe('short and spoken times', () => {
  it('reads recent lines as relative, older ones as the clock', () => {
    expect(shortTime(NOW - 20_000, NOW)).toBe('just now');
    expect(shortTime(NOW - 2 * MIN - 5_000, NOW)).toBe('2 min ago');
    expect(shortTime(NOW - 59 * MIN, NOW)).toBe('59 min ago');
    expect(shortTime(at(14, 5), NOW, false)).toBe('14:05');
    expect(shortTime(at(14, 5), NOW, true)).toMatch(/^2:05\s?PM$/i);
  });

  it('follows the phone setting for 12 or 24 hours', () => {
    expect(clockTime(at(9, 7), false)).toMatch(/^0?9:07$/);
    expect(clockTime(at(21, 7), true)).toMatch(/^9:07\s?PM$/i);
  });

  it('says times in full words, with the day when not today', () => {
    expect(spokenTime(NOW - 10_000, NOW)).toBe('just now');
    expect(spokenTime(NOW - MIN, NOW)).toBe('1 minute ago');
    expect(spokenTime(NOW - 7 * MIN, NOW)).toBe('7 minutes ago');
    expect(spokenTime(at(14, 5), NOW, false)).toBe('at 14:05');
    expect(spokenTime(at(14, 5, 0, 1), NOW, false)).toBe('yesterday at 14:05');
    expect(spokenTime(at(14, 5, 0, 1) - 2 * 86_400_000, NOW, false)).toMatch(/ at 14:05$/);
  });

  it('words gaps short on screen and in full for TalkBack', () => {
    expect(gapLabel(25 * MIN)).toEqual({ label: '25 min later', spoken: '25 minutes later' });
    expect(gapLabel(60 * MIN)).toEqual({ label: '1 h later', spoken: '1 hour later' });
    expect(gapLabel(80 * MIN)).toEqual({
      label: '1 h 20 min later',
      spoken: '1 hour 20 minutes later',
    });
    expect(gapLabel(20_000).label).toBe('1 min later');
  });
});

describe('conversationRows', () => {
  it('gives a burst one time and every line its own spoken time', () => {
    const rows = conversationRows(
      [line(at(14, 0)), line(at(14, 0, 40)), line(at(14, 1, 30))],
      NOW,
      false,
    );
    expect(brief(rows)).toEqual(['14:00', '·', '·']);
    expect(rows.map((r) => r.kind === 'line' && r.spoken)).toEqual([
      'at 14:00',
      'at 14:00',
      'at 14:01',
    ]);
  });

  it('starts a new time after a pause, and at least every few minutes of nonstop talk', () => {
    const pause = conversationRows([line(at(14, 0)), line(at(14, 3))], NOW, false);
    expect(brief(pause)).toEqual(['14:00', '14:03']);
    const nonstop = [0, 1, 2, 3, 4, 5, 6].map((m) => line(at(14, m)));
    expect(brief(conversationRows(nonstop, NOW, false))).toEqual([
      '14:00',
      '·',
      '·',
      '·',
      '·',
      '14:05',
      '·',
    ]);
  });

  it('puts a divider with the gap where the notes start a new conversation', () => {
    const rows = conversationRows([line(at(14, 0)), line(at(14, 25))], NOW, false);
    expect(brief(rows)).toEqual(['14:00', '— 25 min later —', '14:25']);
    const r = rows[1];
    expect(r.kind === 'break' && r.a11y).toBe('New conversation, 25 minutes later');
    // Just under the notes' silence: the same conversation, no divider.
    const same = conversationRows(
      [line(at(14, 0)), line(at(14, 0) + NOTE_SILENCE_MS - 1)],
      NOW,
      false,
    );
    expect(same.some((x) => x.kind === 'break')).toBe(false);
  });

  it('shows no lone "Today" heading, but headings once lines span days', () => {
    expect(brief(conversationRows([line(at(14, 0))], NOW, false))).toEqual(['14:00']);
    const rows = conversationRows([line(at(23, 50, 0, 1)), line(at(8, 0))], NOW, false);
    // The new day is the break: no divider as well.
    expect(brief(rows)).toEqual(['[Yesterday]', '23:50', '[Today]', '08:00'].map(fix));
  });

  it('uses relative times for recent lines', () => {
    const rows = conversationRows([line(NOW - 30 * MIN), line(NOW - 3 * MIN)], NOW);
    expect(brief(rows)).toEqual(['30 min ago', '— 27 min later —', '3 min ago']);
  });

  it('is empty for no lines', () => {
    expect(conversationRows([], NOW)).toEqual([]);
  });
});

describe('nextTickIn', () => {
  it('ticks once a minute only while a line still reads as minutes ago', () => {
    expect(nextTickIn([line(NOW - 5 * MIN)], NOW)).toBe(TICK_MS);
    expect(nextTickIn([line(NOW - 61 * MIN)], NOW)).toBeNull();
    expect(nextTickIn([], NOW)).toBeNull();
  });
});

// "08:00" or "8:00" depending on the runtime's locale data.
function fix(s: string) {
  return s === '08:00' ? clockTime(at(8, 0), false) : s;
}
