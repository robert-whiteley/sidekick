/** Dates, addresses, tracking numbers, phone numbers, emails and links found in a screen's text. */
import {
  dateToIntent,
  datesInLine,
  eventTitle,
  extractFromScreen,
  extractLinks,
  extractSummary,
  nextDate,
  phoneInLine,
  SAFE_OPEN,
  trackingInLine,
} from '@/engine/screen-extract-logic';

const NOW = new Date(2026, 11, 13, 10, 0); // Sun 13 Dec 2026

describe('dates', () => {
  it('day first with a time', () => {
    const [d] = datesInLine('Dentist appointment on 18 December at 3pm', NOW);
    expect(d.kind).toBe('date');
    expect(new Date(d.at!)).toEqual(new Date(2026, 11, 18, 15, 0));
    expect(d.allDay).toBe(false);
  });

  it('month first, with weekday, no time means all day', () => {
    const [d] = datesInLine('Sat, Dec 19', NOW);
    expect(new Date(d.at!)).toEqual(new Date(2026, 11, 19, 0, 0));
    expect(d.allDay).toBe(true);
  });

  it('a date that has passed this year means next year', () => {
    const [d] = datesInLine('Booked for 2 March', NOW);
    expect(new Date(d.at!).getFullYear()).toBe(2027);
  });

  it('numeric day first, ISO, and a 24 hour time', () => {
    expect(new Date(datesInLine('Due 24/12/2026', NOW)[0].at!)).toEqual(new Date(2026, 11, 24));
    expect(new Date(datesInLine('2027-01-05 14:30', NOW)[0].at!)).toEqual(
      new Date(2027, 0, 5, 14, 30),
    );
    expect(new Date(datesInLine('on 20 Dec, 15:30', NOW)[0].at!)).toEqual(
      new Date(2026, 11, 20, 15, 30),
    );
  });

  it('an impossible day is not a date', () => {
    expect(datesInLine('31 February', NOW)).toEqual([]);
  });

  it('a calendar draft is built from it, an hour long', () => {
    const [d] = datesInLine('Dentist appointment on 18 December at 3pm', NOW);
    const i = dateToIntent(d);
    expect(i.type).toBe('event');
    expect(i.title).toBe('Dentist appointment');
    expect(i.end - i.start).toBe(3_600_000);
    expect(eventTitle({ ...d, line: '18 December' })).toBe('Event from my screen');
  });

  it('the next date is the first one that has not passed', () => {
    const items = extractFromScreen('Sent 1 Dec\nMeeting 20 Dec at 9am', NOW);
    expect(new Date(nextDate(items, NOW)!.at!).getDate()).toBe(20);
  });
});

describe('tracking numbers', () => {
  it.each([
    ['Your parcel 1Z999AA10123456784 is on its way', 'UPS'],
    ['Track AB123456789GB', 'Royal Mail'],
    ['Delivery TBA123456789012 today', 'Amazon'],
    ['USPS 9400111899223197428490', 'USPS'],
    ['Tracking number: 7489274927492', 'parcel'],
  ])('%s', (line, carrier) => {
    const [t] = trackingInLine(line);
    expect(t.carrier).toBe(carrier);
    expect(t.url).toMatch(/^https:\/\//);
  });

  it('plain long numbers without the word are not tracking numbers', () => {
    expect(trackingInLine('Order total 1234567890123')).toEqual([]);
  });
});

describe('phone numbers, emails, links, addresses', () => {
  it('finds phone numbers and not dates or cards', () => {
    expect(phoneInLine('Call +44 7700 900123 now')[0].url).toBe('tel:+447700900123');
    expect(phoneInLine('Call 020 7946 0958')[0].url).toBe('tel:02079460958');
    expect(phoneInLine('Due 24/12/2026')).toEqual([]);
    expect(phoneInLine('Order 12345678901234')).toEqual([]);
  });

  it('extracts one of each from a screen', () => {
    const screen = [
      'Hi Sam, your parcel is coming',
      'Tracking: 1Z999AA10123456784',
      'Delivery Sat 19 Dec at 10am',
      'Ring me on 07700 900123',
      'sam@example.com',
      'https://example.com/track?id=9',
      '14 Station Road',
      'Leeds LS1 4AP',
    ].join('\n');
    const items = extractFromScreen(screen, NOW);
    const kinds = items.map((i) => i.kind);
    expect(kinds).toEqual(
      expect.arrayContaining(['tracking', 'date', 'phone', 'email', 'link', 'address']),
    );
    const addr = items.find((i) => i.kind === 'address')!;
    expect(addr.text).toBe('14 Station Road, Leeds LS1 4AP');
    expect(addr.url).toContain('geo:0,0?q=');
  });

  it('one line, one thing: a tracking line is not a phone number', () => {
    const items = extractFromScreen('Tracking: 1Z999AA10123456784', NOW);
    expect(items.map((i) => i.kind)).toEqual(['tracking']);
  });

  it('nothing found is an empty list and an empty summary', () => {
    expect(extractFromScreen('Hello there, nice weather', NOW)).toEqual([]);
    expect(extractSummary([], NOW)).toBe('');
  });

  it('caps each kind', () => {
    const lines = Array.from({ length: 9 }, (_, i) => `a${i}@example.com`).join('\n');
    expect(extractFromScreen(lines, NOW).length).toBe(4);
  });
});

describe('buttons', () => {
  it('only safe schemes open, and each tap is the user’s own yes', () => {
    const links = extractLinks(
      extractFromScreen('Call 07700 900123\nTrack 1Z999AA10123456784\nsam@example.com', NOW),
    );
    expect(links.length).toBe(3);
    for (const l of links) expect(SAFE_OPEN.test(l.open)).toBe(true);
    expect(SAFE_OPEN.test('url:javascript:alert(1)')).toBe(false);
    expect(SAFE_OPEN.test('url:file:///data/x')).toBe(false);
    expect(SAFE_OPEN.test('url:intent://x')).toBe(false);
  });

  it('dates are not buttons (they are a calendar draft card)', () => {
    expect(extractLinks(extractFromScreen('Meet 20 Dec at 9am', NOW))).toEqual([]);
  });
});
