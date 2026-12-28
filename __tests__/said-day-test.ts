/**
 * The day of a reminder or an event is the one the request names, or it is asked for: never today
 * for want of a reading (said-day.ts). First what the phone did on 23 December 2026, with the
 * argument step's reply as it wrote it there. Requests are made up.
 */
import {
  askBeforeCall,
  ASK_EVENT_CLOCK,
  ASK_REMIND_WHEN,
  REPEAT_SYSTEM,
} from '@/engine/clarify-logic';
import { askedField, finishAsked } from '@/engine/asked-back';
import { REPEAT_PARTS_SYSTEM, SPACING_SYSTEM } from '@/engine/repeat-parts-logic';
import { fillCall } from '@/engine/fill-call';
import { EVERY_DAY_SYSTEM, parseSaidDay, SAID_DAY_SYSTEM } from '@/engine/said-day';
import { dayAnswered, settledArgs, SPOKEN_TIME_SYSTEM } from '@/engine/spoken-when';
import { parseWhen } from '@/memory/followup-logic';

// Wednesday.
const now = new Date(2026, 11, 23, 10, 12);

/** The call for [q] when the argument step writes [args] and the day pass says [day]. */
async function call(
  tool: 'reminder' | 'event' | 'alarm',
  q: string,
  args: object,
  day = 'none',
  repeat = 'no',
  time = 'none',
) {
  const asked: string[] = [];
  const ask = async (_p: string, system: string) => {
    asked.push(system);
    if (system === SAID_DAY_SYSTEM) return day;
    if (system === SPOKEN_TIME_SYSTEM) return time;
    if (system === REPEAT_SYSTEM) return repeat;
    if (system === SPACING_SYSTEM)
      return repeat === 'yes' ? 'every Saturday at 7' : 'Saturday at 7';
    if (system === REPEAT_PARTS_SYSTEM)
      return repeat === 'yes' ? 'Saturday; 0; clock' : 'once; 0; clock';
    if (system === EVERY_DAY_SYSTEM) return repeat === 'yes' ? 'every Monday' : 'on Monday';
    return JSON.stringify({ tool, args });
  };
  const g = await fillCall(q, tool, { ask, now });
  const a = g!.args as Record<string, unknown>;
  const first = askBeforeCall(tool, a, q, { chatEmpty: true, now });
  const w = parseWhen(String(a.when ?? ''), now);
  const at = w && new Date(w.at);
  return {
    ask: first && 'ask' in first ? first.ask : null,
    day:
      at &&
      `${at.getDate()}.${at.getMonth() + 1}. ${w.allDay ? 'day' : `${at.getHours()}:${String(at.getMinutes()).padStart(2, '0')}`}`,
    args: a,
    passes: asked.filter((s) => s === SAID_DAY_SYSTEM).length,
  };
}

describe('today written for a day the request names', () => {
  it.each([
    [
      'reminder',
      'Erinnere mich morgen um 14 Uhr an den Kuchen',
      '23 December 2026 at 2:00pm',
      'tomorrow',
      '24.12. 14:00',
    ],
    [
      'reminder',
      '明日の午後3時にパンを買うようリマインドして',
      '23 December 2026 at 3:00pm',
      'tomorrow',
      '24.12. 15:00',
    ],
    [
      'event',
      'Trag morgen um 10 Uhr Friseur ein',
      '23 December 2026 10:00',
      'tomorrow',
      '24.12. 10:00',
    ],
    [
      'event',
      'Zet zaterdag om 11 uur thee met Piet in mijn agenda',
      '23 December 2026 at 11:00am',
      'Saturday',
      '26.12. 11:00',
    ],
  ] as const)('%s: %s', async (tool, q, when, day, card) => {
    const r = await call(tool, q, { what: 'x y z', title: 'x y z', when }, day);
    expect([r.ask, r.day]).toEqual([null, card]);
  });

  it('two readings that differ are asked about', async () => {
    const r = await call('event', 'Trag morgen den Friseur ein', { title: 'Friseur', when: 'Friday' }, 'Monday'); // prettier-ignore
    expect(r.ask).toBe('When should "Friseur" be? Say a day and time.');
  });

  it('a day read by nobody but the pass, against the day written, is asked about', async () => {
    const r = await call('reminder', 'Huomenna kello 14 muistuta pyykistä', { what: 'pyykki', when: '23 December 2026 at 2:00pm' }, 'tomorrow'); // prettier-ignore
    expect(r.ask).toBe(ASK_REMIND_WHEN);
  });
});

it('a day both readings give costs no further pass', async () => {
  const r = await call('event', 'Trag morgen um 10 Uhr Friseur ein', { title: 'Friseur', when: 'tomorrow at 10am' }); // prettier-ignore
  expect([r.ask, r.day, r.passes]).toEqual([null, '24.12. 10:00', 0]);
});

it('a clock time with no day is the next one, and never one gone by', async () => {
  expect((await call('event', 'Trag um 18 Uhr Schwimmen ein', { title: 'Schwimmen', when: '6pm' })).day).toBe('23.12. 18:00'); // prettier-ignore
  const past = await call('event', 'Trag um 8 Uhr Schwimmen ein', { title: 'Schwimmen', when: '23 December 2026 at 8:00am' }); // prettier-ignore
  expect(past.ask).toBe('When should "Schwimmen" be? Say a day and time.');
});

describe('a date with its weekday, and a date that cannot be', () => {
  it('the date wins over the weekday the argument step kept (emulator, 23 Dec: 3 of 3)', async () => {
    const r = await call('event', 'Put the quiz in my calendar on Sunday 14 March at 7pm', { title: 'Quiz', when: 'Sunday at 7pm' }, 'Sunday 14 March'); // prettier-ignore
    expect([r.ask, r.day]).toEqual([null, '14.3. 19:00']);
  });

  it.each([
    [
      'event',
      'Add a picnic on 30 February at 1pm',
      '2 March 2027 at 1:00pm',
      'There is no 30 February. Which day do you mean?',
    ],
    [
      'reminder',
      'Erinnere mich am 31. April um 9 Uhr an die Miete',
      '1 May 2027 at 9:00am',
      'There is no 31. April. Which day do you mean?',
    ],
    [
      'reminder',
      'Rappelle-moi le 29 février à 9 h de payer',
      '1 March 2027 at 9:00am',
      'There is no 29 février in the coming year. Which day do you mean?',
    ],
    [
      'event',
      '4月31日の9時に会議を入れて',
      '1 May 2027 at 9:00am',
      'There is no 4月31日. Which day do you mean?',
    ],
    [
      'event',
      'Add the sale on Monday 6 February at 9am',
      'Monday at 9am',
      '6 February is a Saturday. Which day do you mean?',
    ],
  ] as const)('%s: %s', async (tool, q, when, ask) => {
    const r = await call(tool, q, { what: 'x y z', title: 'x y z', when });
    expect(r.ask).toBe(ask);
    // The clock time said is kept for the day the person gives next.
    expect(dayAnswered(settledArgs(r.args), { when: '1 March' }, now)?.when).toMatch(/^Monday 1 March 2027 at \d+:00[ap]m$/); // prettier-ignore
  });

  it('a repeat on such a date is asked about too', async () => {
    const r = await call('reminder', 'Remind me every year on 30 February to test the alarm', { what: 'test the alarm', when: '2 March', repeat: 'yearly' }); // prettier-ignore
    expect(r.ask).toBe('There is no 30 February. Which day do you mean?');
  });
});

it('a clock time that was lost is asked for, with the day kept', async () => {
  const r = await call('event', 'Friseur huomenna 14', { title: 'Friseur', when: 'tomorrow' }, 'tomorrow'); // prettier-ignore
  expect([r.ask, r.args.when]).toEqual([ASK_EVENT_CLOCK, 'tomorrow']);
});

it('a date with its month wins over the weekday the model wrote', async () => {
  const r = await call('event', 'Am Samstag, 6. März, 19 Uhr Konzert in den Kalender', { title: 'Konzert', when: 'Saturday at 7pm' }, 'Saturday'); // prettier-ignore
  expect([r.ask, r.day]).toEqual([null, '6.3. 19:00']);
});

it('next week’s weekday is not this week’s', async () => {
  const at = async (day: string) => {
    const r = await call('event', '来週の木曜日の14時に面談を入れて', { title: '面談', when: 'Thursday at 2pm' }, day); // prettier-ignore
    return r.ask ?? r.day;
  };
  expect(await at('next Thursday')).toBe('31.12. 14:00');
  expect(await at('Thursday')).toBe('When should "面談" be? Say a day and time.');
});

it('a half beside an hour in digits is not dropped', async () => {
  const at = async (q: string, when: string, time: string) => {
    const r = await call('event', q, { title: 'x', when }, 'Thursday', 'no', time);
    return r.ask ?? r.day;
  };
  expect(await at('木曜日の9時半に面談を入れて', 'Thursday at 9am', 'half past nine')).toBe(ASK_EVENT_CLOCK); // prettier-ignore
  expect(await at('木曜日の9時半に面談を入れて', 'Thursday at 9:30am', 'half past nine')).toBe('24.12. 9:30'); // prettier-ignore
  expect(await at('Zet donderdag om half 9 de kapper erin', 'Thursday at 8:30am', 'half past nine')).toBe('24.12. 8:30'); // prettier-ignore
});

it('a start in words nobody reads is not today', async () => {
  const r = await call('reminder', 'Yarın saat 14:00’te çamaşırları hatırlat', { what: 'çamaşırları hatırlat', when: 'Yarın saat 14:00' }, 'tomorrow'); // prettier-ignore
  expect([r.ask, r.day]).toEqual([null, '24.12. 14:00']);
});

it('a clock time in digits is kept when the argument step wrote none', async () => {
  const at = async (q: string, when = '24 December 2026', day = 'tomorrow') => {
    const r = await call('event', q, { title: 'Test', when }, day);
    return r.ask ?? r.day;
  };
  expect(await at('Zet morgen om 14 uur de kapper in mijn agenda')).toBe('24.12. 14:00');
  expect(await at('Dodaj jutro o 9:00 przegląd')).toBe('24.12. 9:00');
  expect(await at('Zet morgen om 3 uur ’s middags de kapper in mijn agenda')).toBe('24.12. 15:00');
  // One in the title is told, not the start.
  expect((await call('reminder', 'Erinnere mich morgen, dass der Zug um 14:25 fährt', { what: 'der Zug fährt um 14:25', when: 'tomorrow' }, 'tomorrow')).day).toBe('24.12. day'); // prettier-ignore
  // Nine has gone by today, and nothing says which nine.
  expect(await at('Zet vandaag om 9 uur de kapper in mijn agenda', 'today', 'today')).toBe(ASK_EVENT_CLOCK); // prettier-ignore
});

describe('an alarm, which the phone takes no date for', () => {
  const alarm = async (q: string, args: object, day = 'none', repeat = 'no') => {
    const r = await call('alarm', q, args, day, repeat);
    return r.ask ?? `${r.args.time}${r.args.days ? ` ${r.args.days}` : ''}`;
  };
  const no = (day: string) => `An alarm can only be set for the next 24 hours, or to repeat. Shall I set a reminder for ${day} at 07:00 instead?`; // prettier-ignore
  const seven = { hour: 7, minute: 0, ampm: 'am' };

  it('is set when its day is the next ring', async () => {
    expect(await alarm('Weck mich morgen um 7:00', seven)).toBe('07:00');
    expect(await alarm('Wake me tomorrow at 7am', seven)).toBe('07:00');
    expect(await alarm('Wake me at 7am', seven)).toBe('07:00');
  });

  it('a yes makes it a reminder at that day and time, and nothing else does', async () => {
    const q = 'Weck mich übermorgen um 7:00';
    const r = await call('alarm', q, seven);
    const w = { tool: 'alarm', args: r.args, question: q, ask: r.ask!, field: askedField('alarm', r.ask!)! }; // prettier-ignore
    const o = (yes: boolean) => ({ isReply: async () => true, fill: async () => null, agrees: async () => yes }); // prettier-ignore
    expect(await finishAsked(w, 'Ja', o(true))).toEqual({
      tool: 'reminder',
      args: { what: 'Alarm', when: 'Friday 25 December 2026 at 7:00am' },
      question: q,
    });
    expect(await finishAsked(w, 'Nein', o(false))).toBeNull();
  });

  it('does not repeat on "tomorrow"', async () => {
    expect(await alarm('Weck mich morgen um 7:00', { ...seven, days: 'tomorrow' })).toBe('07:00');
  });

  it('is not set for another day than the one named', async () => {
    expect(await alarm('Weck mich übermorgen um 7:00', seven)).toBe(no('Friday 25 December'));
    expect(await alarm('Wake me the day after tomorrow at 7am', seven)).toBe(no('Friday 25 December')); // prettier-ignore
    expect(await alarm('Väck mig i övermorgon klockan 7:00', seven, 'the day after tomorrow')).toBe(no('Friday 25 December')); // prettier-ignore
  });

  it('for one weekday it rings once, or it is told; every such day only when said', async () => {
    const sat = { ...seven, days: 'Saturday' };
    expect(await alarm('Weck mich am Samstag um 7:00', sat)).toBe(no('Saturday 26 December'));
    expect(await alarm('Weck mich jeden Samstag um 7:00', sat, 'none', 'yes')).toBe('07:00 Saturday'); // prettier-ignore
    expect(await alarm('Weck mich am Donnerstag um 7:00', { ...seven, days: 'Thursday' })).toBe('07:00'); // prettier-ignore
  });
});

it('an event repeats only when the request says so', async () => {
  const args = { title: 'cena', when: 'Saturday at 8pm', repeat: 'weekly' };
  const q = 'Pon la cena el sábado a las 20:00';
  expect((await call('event', q, args, 'Saturday', 'no')).args.repeat).toBeUndefined();
  expect((await call('event', 'Pon la cena todos los sábados a las 20:00', args, 'Saturday', 'yes')).args.repeat).toBe('weekly'); // prettier-ignore
});

it('an event every week keeps its repeat when the argument step left it out', async () => {
  const args = { title: 'Yoga', when: 'Monday at 7pm' };
  expect((await call('event', 'Trag jeden Montag um 19 Uhr Yoga ein', args, 'Monday', 'yes')).args.repeat).toBe('weekly'); // prettier-ignore
  expect((await call('event', 'Trag am Montag um 19 Uhr Yoga ein', args, 'Monday', 'no')).args.repeat).toBeUndefined(); // prettier-ignore
});

it('the pass’s words are read as a day', () => {
  const day = (w: string) => {
    const d = parseSaidDay(w, now);
    return typeof d === 'number' ? new Date(d).toDateString().slice(0, 10) : d;
  };
  expect(['today', 'tomorrow', 'the day after tomorrow', 'Saturday', '14 March', 'in 3 days', 'none', 'soonish'].map(day)).toEqual([
    'Wed Dec 23', 'Thu Dec 24', 'Fri Dec 25', 'Sat Dec 26', 'Sun Mar 14', 'Sat Dec 26', null, undefined,
  ]); // prettier-ignore
});
