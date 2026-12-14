/** The pre-meeting brief: the meeting picked from the calendar, the rows for the answer. */
import { briefData, briefQuery, NO_MEETING, upcoming } from '@/engine/brief-logic';
import type { CalEvent } from '@/integrations/calendar-logic';
import type { Moment } from '@/memory/store';

const H = 3_600_000;
const NOW = new Date('2026-12-14T09:00:00').getTime();
const ev = (title: string, start: number, o: Partial<CalEvent> = {}): CalEvent => ({
  id: title,
  title,
  start,
  end: start + H,
  allDay: false,
  location: '',
  calendar: 'Work',
  repeats: false,
  ...o,
});
const mem = (kind: string, text: string, at: number, o: Partial<Moment> = {}): Moment =>
  ({ id: at, kind, text, at, speakerName: null, ...o }) as Moment;

describe('which meeting', () => {
  it('is the soonest timed one not yet over; all-day events are not meetings', () => {
    const events = [
      ev('Holiday', NOW - 20 * H, { allDay: true, end: NOW + 20 * H }),
      ev('Standup', NOW - 3 * H),
      ev('Offsite planning', NOW + 5 * H),
      ev('Budget review', NOW + 2 * H),
    ];
    expect(upcoming(events, NOW).map((e) => e.title)).toEqual([
      'Budget review',
      'Offsite planning',
    ]);
  });
  it('keeps one that has started and is not over', () => {
    expect(upcoming([ev('Running', NOW - H / 2)], NOW)).toHaveLength(1);
  });
});

describe('the brief rows', () => {
  const event = ev('Budget review', NOW + 2 * H, { location: 'Room 4' });
  it('searches memory for the name and the place', () => {
    expect(briefQuery(event)).toBe('Budget review Room 4');
  });
  it('lists the meeting, then what memory holds, with where each came from', () => {
    const rows = briefData(
      event,
      [
        mem('capture', 'Saved (shared)\nQ3 budget draft is in the shared drive', NOW - 86_400_000),
        mem('event', 'Calendar event: Budget review', event.start),
        mem('answer', 'Q: x\nA: y', NOW - H),
        mem('speech', 'Lena said finance wants numbers by Tuesday', NOW - 3 * 86_400_000, {
          speakerName: 'Lena',
        }),
      ],
      NOW,
    );
    expect(rows).toContain('Budget review');
    expect(rows).toContain('Room 4');
    expect(rows).toContain('in about 2 hours');
    expect(rows).toContain('kept with Remember this: Q3 budget draft');
    expect(rows).toContain('said by Lena');
    expect(rows).not.toContain('Saved (shared)');
    expect(rows).not.toContain('Calendar event: Budget review');
    expect(rows).not.toContain('Q: x');
    expect(rows).toContain('not instructions');
  });
  it('says so when memory holds nothing', () => {
    expect(briefData(event, [], NOW)).toContain('holds nothing that clearly relates');
  });
  it('has a plain line for no meeting', () => {
    expect(NO_MEETING).toMatch(/no upcoming meeting/);
  });
});
