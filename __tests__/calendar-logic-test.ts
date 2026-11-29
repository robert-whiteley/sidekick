import {
  type CalEvent,
  deletedLine,
  deletePlan,
  describeEvents,
  matchEvents,
  MAX_DELETE,
  parseSpan,
  savedLine,
} from '@/integrations/calendar-logic';

// Sunday 29 November 2026, 10:00.
const now = new Date(2026, 10, 29, 10, 0);
const at = (d: number, h = 0, m = 0, month = 10) => new Date(2026, month, d, h, m).getTime();

const ev = (over: Partial<CalEvent>): CalEvent => ({
  id: 'e1',
  title: 'Dentist',
  start: at(30, 15),
  end: at(30, 16),
  allDay: false,
  location: '',
  calendar: 'Personal',
  repeats: false,
  ...over,
});

describe('parseSpan', () => {
  it('reads days', () => {
    expect(parseSpan('today', now)).toEqual({ from: at(29), to: at(30), label: 'today' });
    expect(parseSpan('tomorrow', now)).toEqual({
      from: at(30),
      to: at(1, 0, 0, 11),
      label: 'tomorrow',
    });
    expect(parseSpan('tonight', now)).toMatchObject({ from: at(29, 17), to: at(30) });
    const fri = parseSpan('Friday', now)!;
    expect([fri.from, fri.to]).toEqual([at(4, 0, 0, 11), at(5, 0, 0, 11)]);
    expect(fri.label).toMatch(/^on /);
  });

  it('reads weeks, weekends and months (weeks start on Monday)', () => {
    // Sunday: this week is today only; next week starts tomorrow.
    expect(parseSpan('this week', now)).toMatchObject({ from: at(29), to: at(30) });
    expect(parseSpan('next week', now)).toMatchObject({ from: at(30), to: at(7, 0, 0, 11) });
    const wed = new Date(2026, 10, 25, 9, 0);
    expect(parseSpan('this week', wed)).toMatchObject({ from: at(25), to: at(30) });
    expect(parseSpan('the weekend', wed)).toMatchObject({ from: at(28), to: at(30) });
    expect(parseSpan('next month', now)).toMatchObject({
      from: at(1, 0, 0, 11),
      to: new Date(2027, 0, 1).getTime(),
    });
    expect(parseSpan('the next 3 days', now)).toMatchObject({ from: at(29), to: at(3, 0, 0, 11) });
  });

  it('is null when no time is named', () => {
    expect(parseSpan('', now)).toBeNull();
    expect(parseSpan('the dentist', now)).toBeNull();
  });
});

describe('describeEvents', () => {
  const span = parseSpan('tomorrow', now)!;

  it('says nothing is there', () => {
    expect(describeEvents([], span)).toBe('Nothing in your calendar tomorrow.');
    expect(describeEvents([], span, 'dentist')).toBe(
      'Nothing in your calendar tomorrow for "dentist".',
    );
  });

  it('lists each event with its time, place and calendar, in time order', () => {
    const text = describeEvents(
      [
        ev({
          id: 'b',
          title: 'Lunch with Bea',
          start: at(30, 13),
          end: at(30, 14),
          location: 'Roma',
        }),
        ev({
          id: 'a',
          title: 'Bins',
          allDay: true,
          start: at(30),
          end: at(1, 0, 0, 11),
          calendar: '',
        }),
      ],
      span,
    );
    const lines = text.split('\n');
    expect(lines[0]).toBe('2 events in your calendar tomorrow:');
    expect(lines[1]).toBe('• All day: Bins');
    expect(lines[2]).toMatch(
      /^• 1:00\sPM to 2:00\sPM: Lunch with Bea, at Roma \(Personal calendar\)$/,
    );
  });

  it('names the day when the span is longer than one', () => {
    const week = parseSpan('next week', now)!;
    expect(describeEvents([ev({})], week)).toMatch(/• Mon,? (30 Nov|Nov 30), 3:00\sPM/);
  });
});

describe('matchEvents', () => {
  const list = [ev({ title: 'Dentist' }), ev({ id: 'e2', title: 'Team meeting' })];
  it('finds the words as said, or the closest title', () => {
    expect(matchEvents(list, 'dentist').map((e) => e.id)).toEqual(['e1']);
    expect(matchEvents(list, 'my dentist appointment').map((e) => e.id)).toEqual(['e1']);
    expect(matchEvents(list, 'meeting with the team').map((e) => e.id)).toEqual(['e2']);
    expect(matchEvents(list, 'haircut')).toEqual([]);
    expect(matchEvents(list, '')).toEqual(list);
  });
});

describe('deletePlan', () => {
  const t = now.getTime();
  const dentist = ev({});
  const later = ev({ id: 'e3', start: at(14, 9, 0, 11), end: at(14, 10, 0, 11) });

  it('without a day, offers only the next matching event', () => {
    const p = deletePlan([later, dentist], 'dentist', null, t);
    if (p.kind !== 'confirm') throw new Error(p.text);
    expect(p.events.map((e) => e.id)).toEqual(['e1']);
    expect(p.button).toBe('Delete');
    expect(p.card).toMatch(
      /^Delete this event from your calendar\?\n• .*Dentist \(Personal calendar\)\n/,
    );
    expect(p.card).toMatch(/can’t be undone/);
    expect(p.text).toMatch(/Nothing is deleted until you tap Delete/);
  });

  it('with a day, lists every event of that day and how many', () => {
    const span = parseSpan('tomorrow', now)!;
    const lunch = ev({ id: 'e4', title: 'Lunch', start: at(30, 13), end: at(30, 14) });
    const p = deletePlan([dentist, lunch], '', span, span.from);
    if (p.kind !== 'confirm') throw new Error(p.text);
    expect(p.events).toHaveLength(2);
    expect(p.button).toBe('Delete all 2');
    expect(p.card.split('\n')[0]).toBe('Delete these 2 events from your calendar?');
    expect(p.card).toMatch(/Lunch/);
    expect(p.card).toMatch(/Dentist/);
  });

  it('leaves repeating events alone, and says so', () => {
    const weekly = ev({ id: 'r', title: 'Dentist check', repeats: true });
    expect(deletePlan([weekly], 'dentist', null, t)).toMatchObject({
      kind: 'say',
      text: expect.stringMatching(/repeating event/),
    });
    const span = parseSpan('tomorrow', now)!;
    const p = deletePlan([weekly, dentist], '', span, span.from);
    if (p.kind !== 'confirm') throw new Error(p.text);
    expect(p.events.map((e) => e.id)).toEqual(['e1']);
    expect(p.text).toMatch(/One repeats/);
  });

  it('says when nothing matches, and refuses a long list', () => {
    expect(deletePlan([dentist], 'haircut', null, t)).toEqual({
      kind: 'say',
      text: 'I can\'t find "haircut" in your calendar.',
    });
    const span = parseSpan('next month', now)!;
    const many = Array.from({ length: MAX_DELETE + 1 }, (_, i) =>
      ev({ id: `m${i}`, start: at(2 + i, 9, 0, 11), end: at(2 + i, 10, 0, 11) }),
    );
    expect(deletePlan(many, '', span, span.from)).toMatchObject({
      kind: 'say',
      text: expect.stringMatching(/at most 10 at a time/),
    });
  });
});

it('says what was added and where, and what was deleted', () => {
  expect(savedLine(ev({ location: 'Smile Clinic' }), 'Personal', false)).toMatch(
    /^Added to your Personal calendar: Dentist, Mon,? .*3:00\sPM to 4:00\sPM, at Smile Clinic$/,
  );
  expect(savedLine(ev({}), '', true)).toMatch(/^Updated in your calendar: Dentist/);
  expect(deletedLine([ev({})], 0)).toMatch(/^Deleted from your calendar: Dentist, .*\.$/);
  expect(deletedLine([ev({}), ev({ id: 'x', title: 'Lunch' })], 1)).toMatch(
    /^Deleted 2 events from your calendar: .*Lunch.*\. 1 couldn’t be deleted/,
  );
  expect(deletedLine([], 2)).toMatch(/^Nothing was deleted\./);
});
