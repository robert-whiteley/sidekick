import {
  calculateTool,
  convertTool,
  dateTool,
  timeInTool,
  timerRefusal,
} from '../src/integrations/compute';

const now = new Date(2026, 10, 26, 14, 30); // Thursday 26 November 2026

describe('calculate', () => {
  it('works out sums the model writes', () => {
    expect(calculateTool('17*23')).toBe('17 × 23 is 391.');
    expect(calculateTool('15%*240')).toMatch(/is 36\.$/);
    expect(calculateTool('(3*12)-7-2')).toMatch(/is 27\.$/);
    expect(calculateTool('sqrt(144)')).toMatch(/is 12\.$/);
    expect(calculateTool('2**10')).toMatch(/is 1,024\.$/);
    expect(calculateTool('1,200/4')).toMatch(/is 300\.$/);
  });
  it('refuses what is not a sum', () => {
    expect(calculateTool('pizza')).toBeNull();
    expect(calculateTool('1/0')).toBeNull();
  });
});

describe('convert', () => {
  it('converts units', () => {
    expect(convertTool(2, 'kg', 'pounds')).toMatch(/4\.40925 pounds/);
    expect(convertTool(2.5, 'litres', 'ml')).toMatch(/2,500/);
    expect(convertTool(100, 'f', 'c')).toMatch(/37\.8°C/);
  });
  it('refuses mismatched units', () => {
    expect(convertTool(2, 'kg', 'km')).toBeNull();
  });
});

describe('date', () => {
  it('answers calendar facts', () => {
    expect(dateTool({ ask: 'today' }, now)).toBe('Today is Thursday 26 November 2026.');
    // h2h F06: a notice period of two months, worked out in code (the day kept, or the month's last).
    expect(dateTool({ ask: 'add_days', months: 2 }, now)).toBe(
      '2 months after today is Tuesday 26 January 2027.',
    );
    expect(dateTool({ ask: 'add_days', months: 3, date: '31 December 2026' }, now)).toMatch(
      /is Wednesday 31 March 2027\./,
    );
    expect(dateTool({ ask: 'add_days', months: 2, date: '31 December 2026' }, now)).toMatch(
      /is Sunday 28 February 2027\./,
    );
    expect(dateTool({ ask: 'add_days', months: -1, days: -3 }, now)).toMatch(
      /^1 month and 3 days before today is Friday 23 October 2026\./,
    );
    expect(dateTool({ ask: 'add_days', days: 10 }, now)).toMatch(/^10 days after today is /);
    expect(dateTool({ ask: 'add_days' }, now)).toBeNull();
    expect(dateTool({ ask: 'days_until', date: '2026-12-25' }, now)).toMatch(/^29 days until/);
    expect(dateTool({ ask: 'days_since', date: '2026-11-20' }, now)).toMatch(/^6 days since/);
    expect(dateTool({ ask: 'weekday', date: '2027-01-01' }, now)).toMatch(/is a Friday/);
    expect(dateTool({ ask: 'leap_year', year: 2028 }, now)).toMatch(/^Yes/);
    expect(dateTool({ ask: 'leap_year', year: 2100 }, now)).toMatch(/^No/);
    expect(dateTool({ ask: 'days_in_month', month: 2, year: 2028 }, now)).toMatch(/29 days/);
    expect(dateTool({ ask: 'add_days', days: 3 }, now)).toMatch(/Sunday 29 November/);
  });
  it('needs its arguments', () => {
    expect(dateTool({ ask: 'days_until' }, now)).toBeNull();
    expect(dateTool({ ask: 'weekday', date: 'my birthday' }, now)).toBe(
      "I couldn't work out which date “my birthday” is.",
    );
  });
  it('says a date that does not exist does not', () => {
    expect(dateTool({ ask: 'weekday', date: '2026-02-30' }, now)).toMatch(/doesn't exist/);
    expect(dateTool({ ask: 'weekday', date: '2025-02-29' }, now)).toBe(
      "29 February 2025 doesn't exist: 2025 isn't a leap year, so February has 28 days.",
    );
  });
  it('works the weekday out from the date as said (phone, vc16: a day off, Thursday)', () => {
    for (const date of ['25 Dec 2026', '25 December 2026', 'December 25th 2026', '2026-12-25'])
      expect(dateTool({ ask: 'weekday', date }, now)).toBe('25 December 2026 is a Friday.');
    for (const date of ['29 Feb 2025', '29th of February 2025', 'February 29 2025'])
      expect(dateTool({ ask: 'weekday', date }, now)).toMatch(/^29 February 2025 doesn't exist/);
    expect(dateTool({ ask: 'weekday', date: '29 February 2028' }, now)).toBe(
      '29 February 2028 is a Tuesday.',
    );
  });
  it('reads holidays and days near now (phone, 30 Nov: Christmas was not worked out)', () => {
    const mon = new Date(2026, 10, 30, 9, 0);
    expect(dateTool({ ask: 'days_until', date: 'Christmas' }, mon)).toBe(
      '25 days until Friday 25 December 2026.',
    );
    expect(dateTool({ ask: 'weekday', date: 'next Friday' }, mon)).toBe(
      '4 December 2026 is a Friday.',
    );
    expect(dateTool({ ask: 'days_until', date: 'end of the month' }, mon)).toMatch(/^That's today/);
    expect(dateTool({ ask: 'days_since', date: 'Halloween' }, mon)).toBe(
      '30 days since Saturday 31 October 2026.',
    );
  });
  it('adds days exactly, across months and years', () => {
    expect(dateTool({ ask: 'add_days', date: '2026-12-15', days: 90 }, now)).toBe(
      '90 days after Tuesday 15 December 2026 is Monday 15 March 2027.',
    );
    expect(dateTool({ ask: 'add_days', date: '15 March 2027', days: -90 }, now)).toBe(
      '90 days before Monday 15 March 2027 is Tuesday 15 December 2026.',
    );
    expect(dateTool({ ask: 'add_days', date: '2028-02-28', days: 1 }, now)).toMatch(
      /Tuesday 29 February 2028/,
    );
  });
});

describe('timer', () => {
  it('refuses a negative or empty timer plainly (phone, 30 Nov)', () => {
    expect(timerRefusal(-5)).toMatch(/^I can't set a timer for a negative time/);
    expect(timerRefusal(5, 'Set a timer for minus 5 minutes')).toMatch(/negative/);
    expect(timerRefusal(5, 'timer for -5 minutes')).toMatch(/negative/);
    expect(timerRefusal(0)).toMatch(/needs some time/);
  });
  it('lets a real timer through', () => {
    expect(timerRefusal(5, 'Set a 5-minute timer')).toBeNull();
    expect(timerRefusal(1.5, 'timer for 90 seconds')).toBeNull();
    expect(timerRefusal(10, 'Set a timer for 10 minutes minus nothing')).toBeNull();
  });
});

describe('time in', () => {
  it('knows big cities', () => {
    expect(timeInTool('Tokyo', now)).toMatch(/in Tokyo/);
    expect(timeInTool('Atlantis', now)).toBeNull();
  });
});

describe('the date tool only answers what it was given the means to answer', () => {
  it('declines an ask with none of its arguments, so the question is answered in words', () => {
    // A general question about the calendar names no year or date: today's year is not an answer.
    expect(dateTool({ ask: 'leap_year' }, now)).toBeNull();
    expect(dateTool({ ask: 'leap_year', date: '  ' }, now)).toBeNull();
    expect(dateTool({ ask: 'days_in_month' }, now)).toBeNull();
    expect(dateTool({ ask: 'weekday' }, now)).toBeNull();
    expect(dateTool({ ask: 'add_days' }, now)).toBeNull();
  });
  it('declines an ask it does not support, in any wording', () => {
    for (const ask of ['days_in_year', 'Schaltjahr', '', 'constructor', '__proto__', 'toString'])
      expect(dateTool({ ask, year: 2028 }, now)).toBeNull();
  });
  it('still answers with what it was given', () => {
    expect(dateTool({ ask: 'leap_year', date: '1 March 2032' }, now)).toMatch(/^Yes, 2032/);
    expect(dateTool({ ask: 'days_in_month', month: 9 }, now)).toMatch(/September 2026 has 30/);
    expect(dateTool({ ask: 'today' }, now)).toMatch(/^Today is/);
  });
});
