import {
  alarmAtOdds,
  CLOCK_AT_ODDS,
  clockReadPrompt,
  clockAtOdds,
  clockWithHalf,
  parseClockRead,
  readingsAgree,
  secondReadingAgrees,
  wantsSecondReading,
  withAlarmHalf,
  withoutClock,
} from '@/engine/clock-half-logic';
import {
  fillAsk,
  fillRetryPrompt,
  repairArgs,
  toolByName,
  validateCall,
  withFirstArgs,
} from '@/engine/tools-logic';
import { requestFor } from '@/engine/approval-logic';
import { ASK_ALARM_TIME, fitCall } from '@/engine/tool-fit-logic';

describe('clockWithHalf', () => {
  it('reads a time with no half of the day as a clock reads it', () => {
    expect(clockWithHalf('5:30')).toBe('05:30');
    expect(clockWithHalf('05:30')).toBe('05:30');
    expect(clockWithHalf('17:30')).toBe('17:30');
    expect(clockWithHalf('7')).toBe('07:00');
    expect(clockWithHalf('6.45')).toBe('06:45');
  });

  it('moves an hour under 12 on for pm and keeps a 24-hour one', () => {
    expect(clockWithHalf('6:00', 'pm')).toBe('18:00');
    expect(clockWithHalf('12:15', 'pm')).toBe('12:15');
    expect(clockWithHalf('18:00', 'pm')).toBe('18:00');
    expect(clockWithHalf('9:10', 'PM')).toBe('21:10');
  });

  it('reads am as the morning, also when the model added 12 itself', () => {
    expect(clockWithHalf('5:30', 'am')).toBe('05:30');
    expect(clockWithHalf('17:30', 'am')).toBe('05:30');
    expect(clockWithHalf('12:20', 'am')).toBe('00:20');
    expect(clockWithHalf('6:00', 'a.m.')).toBe('06:00');
  });

  it('is null for what is no clock time', () => {
    expect(clockWithHalf('next')).toBeNull();
    expect(clockWithHalf('25:00')).toBeNull();
    expect(clockWithHalf('7:75')).toBeNull();
    expect(clockWithHalf('')).toBeNull();
  });
});

describe('withAlarmHalf', () => {
  it('takes ampm into the time and drops it', () => {
    expect(withAlarmHalf({ time: '8:00', ampm: 'pm', label: 'pills' })).toEqual({
      time: '20:00',
      label: 'pills',
    });
    expect(withAlarmHalf({ time: '5:30' })).toEqual({ time: '05:30' });
  });

  it('leaves a time that is no clock time for the tool to ask about', () => {
    expect(withAlarmHalf({ time: 'next' })).toEqual({ time: 'next' });
    expect(withAlarmHalf({ do: 'show', ampm: 'am' })).toEqual({ do: 'show' });
  });
});

describe('the alarm tool', () => {
  const spec = toolByName('alarm')!;

  it('asks for the hour, the minute and the half of the day apart, with no clock beside them', () => {
    expect(spec.args.time).toBeUndefined();
    expect(spec.args.hour.type).toBe('number');
    expect(spec.args.minute.type).toBe('number');
    expect(spec.args.ampm.values).toEqual(['am', 'pm']);
    expect(spec.clockFree).toBe(true);
    const now = new Date(2026, 11, 21, 16, 20);
    expect(fillAsk('Alarm for 6', now, spec).prompt).not.toMatch(/Now:|16:20/);
    expect(fillRetryPrompt('Alarm for 6', now, spec, 'x')).not.toMatch(/Now:|16:20/);
    // Other tools still see the clock.
    expect(fillAsk('Remind me later', now, toolByName('reminder')!).prompt).toContain('Now:');
  });

  it('puts the parts together in code', () => {
    const now = new Date(2026, 11, 21, 16, 20);
    const fill = (args: Record<string, unknown>) => {
      const v = validateCall({ tool: 'alarm', args }, [spec]);
      return v.ok ? repairArgs('alarm', 'q', v.args, now) : v;
    };
    expect(fill({ hour: 6, minute: 10, ampm: 'am' })).toEqual({ time: '06:10' });
    expect(fill({ hour: 8, ampm: 'pm', label: 'pills' })).toEqual({
      time: '20:00',
      label: 'pills',
    });
    expect(fill({ hour: 20, ampm: 'pm' })).toEqual({ time: '20:00' });
    expect(fill({ hour: '7', minute: '15' })).toEqual({ time: '07:15' });
    // No half said: as a clock reads it, whatever the hour now (not moved to 18:30).
    expect(fill({ hour: 6, minute: 30 })).toEqual({ time: '06:30' });
    expect(fill({ hour: 0 })).toEqual({ time: '00:00' });
    expect(fill({ hour: 12, ampm: 'am' })).toEqual({ time: '00:00' });
    // A span from now is added to the clock by code.
    expect(fill({ in_minutes: 45, hour: 3 })).toEqual({ time: '17:05' });
    // A whole time written anyway is taken apart, its half kept.
    expect(fill({ time: '7:45', ampm: 'pm', do: 'set' })).toEqual({ time: '19:45', do: 'set' });
    expect(fill({ time: 'next' })).toEqual({ do: 'next' });
  });

  it("takes a retry's time whole, never with the first reply's half", () => {
    const merged = withFirstArgs(spec, { hour: 7, ampm: 'pm', label: 'x' }, { time: '07:00' });
    expect(merged).toEqual({ hour: 7, minute: 0, label: 'x' });
  });

  it('turns a filled call into the 24-hour time the handler reads', () => {
    const now = new Date(2026, 11, 21, 15, 0);
    const v = validateCall({ tool: 'alarm', args: { time: '5:30', do: 'set' } }, [spec]);
    expect(v.ok && repairArgs('alarm', 'q', v.args, now)).toEqual({ time: '05:30', do: 'set' });
    const pm = validateCall({ tool: 'alarm', args: { time: '9:00', ampm: 'pm' } }, [spec]);
    expect(pm.ok && repairArgs('alarm', 'q', pm.args, now)).toEqual({ time: '21:00' });
    // A half the list does not hold is left out by the schema: the time as said.
    const odd = validateCall({ tool: 'alarm', args: { time: '6:00', ampm: 'evening' } }, [spec]);
    expect(odd.ok && repairArgs('alarm', 'q', odd.args, now)).toEqual({ time: '06:00' });
  });

  it("shows the card's time as it will ring while the arguments are written", () => {
    const r = requestFor('alarm', { time: '7:15', ampm: 'pm' });
    expect(r.content).toContain('19:15');
    expect(r.content).not.toMatch(/ampm/);
  });
});

describe('readings checked against the request', () => {
  it('finds an hour or minute that is none of the numbers said, in any script', () => {
    expect(clockAtOdds(6, 30, 'alarm 6:30')).toBe(false);
    expect(clockAtOdds(18, 30, 'alarm 6:30')).toBe(false);
    expect(clockAtOdds(10, 0, 'alarm 6:30')).toBe(true);
    expect(clockAtOdds(18, 0, 'alarm 8 x')).toBe(true);
    expect(clockAtOdds(20, 0, 'alarm 8 x')).toBe(false);
    // The hour before a number said (half or a quarter before it), and the rest of the hour.
    expect(clockAtOdds(6, 30, 'x 7 y')).toBe(false);
    expect(clockAtOdds(6, 50, 'x 10 y 7')).toBe(false);
    expect(clockAtOdds(15, 0, '午後３時')).toBe(false);
    // No digits: not checked here.
    expect(clockAtOdds(16, 6, 'words only')).toBe(false);
  });

  it('checks only a set at a clock time', () => {
    expect(alarmAtOdds({ hour: 10, minute: 0 }, 'alarm 6:30')).toBe(true);
    expect(alarmAtOdds({ in_minutes: 45 }, 'alarm in 45')).toBe(false);
    expect(alarmAtOdds({ do: 'show' }, 'alarm 6:30')).toBe(false);
    expect(withoutClock({ hour: 7, minute: 5, ampm: 'am', label: 'x' })).toEqual({
      label: 'x',
      do: 'set',
    });
  });

  it('reads a time in words a second time, and asks when the readings differ', async () => {
    expect(wantsSecondReading({ hour: 8 }, 'words only')).toBe(true);
    expect(wantsSecondReading({ hour: 8 }, 'at 8')).toBe(false);
    expect(wantsSecondReading({ hour: 8, do: 'cancel' }, 'words')).toBe(false);
    expect(wantsSecondReading({ in_minutes: 20 }, 'words')).toBe(false);
    expect(parseClockRead('7:40')).toEqual({ h: 7, m: 40, whole: false });
    expect(parseClockRead('0630')).toEqual({ h: 6, m: 30, whole: true });
    expect(parseClockRead('at 1,345 metres')).toBeNull();
    expect(readingsAgree('19:40', '7:40')).toBe(true);
    // Two digits for the hour say the half of the day: a pm the request never said is caught.
    expect(readingsAgree('18:30', '06:30')).toBe(false);
    expect(readingsAgree('06:30', '06:30')).toBe(true);
    expect(readingsAgree('21:30', '9:30')).toBe(true);
    expect(readingsAgree('08:00', '7:40')).toBe(false);
    expect(readingsAgree('08:00', 'no idea')).toBe(true);
    const asked: string[] = [];
    const ask = async (p: string) => {
      asked.push(p);
      return '7:40';
    };
    expect(await secondReadingAgrees({ hour: 8 }, '08:00', 'words', ask)).toBe(false);
    expect(await secondReadingAgrees({ hour: 7, minute: 40 }, '07:40', 'words', ask)).toBe(true);
    expect(await secondReadingAgrees({ hour: 8 }, '08:00', 'at 8', ask)).toBe(true);
    expect(asked).toHaveLength(2);
    expect(asked[0]).not.toContain('Now');
  });
});

describe('the alarm argument step (fill-call.ts)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { fillCall } = require('@/engine/fill-call') as typeof import('@/engine/fill-call');
  const now = new Date(2026, 11, 21, 16, 20);
  const asking = (replies: string[], prompts: string[] = []) => ({
    now,
    ask: async (p: string) => {
      prompts.push(p);
      return replies.shift() ?? '';
    },
  });

  it('asks once more for an hour none of the request digits give, and takes the retry', async () => {
    const prompts: string[] = [];
    const g = await fillCall(
      'alarm 8 x',
      'alarm',
      asking(['{"hour":18}', '{"hour":8,"ampm":"pm"}'], prompts),
    );
    expect(prompts[1]).toContain(CLOCK_AT_ODDS);
    expect(g?.args).toEqual({ time: '20:00' });
  });

  it('two readings at odds: the time is left out, so the alarm asks for it', async () => {
    const g = await fillCall('alarm 8 x', 'alarm', asking(['{"hour":18}', '{"hour":18}']));
    expect(g?.args).toEqual({ do: 'set' });
    expect(fitCall('alarm', g!.args)).toEqual({ reply: ASK_ALARM_TIME });
  });

  it('a time in words is read a second time; differing, it is asked for', async () => {
    const prompts: string[] = [];
    const g = await fillCall('words only', 'alarm', asking(['{"hour":8}', '7:40'], prompts));
    expect(prompts[1]).toBe(clockReadPrompt('words only'));
    expect(g?.args).toEqual({ do: 'set' });
    const same = await fillCall('words only', 'alarm', asking(['{"hour":7,"minute":40}', '7:40']));
    expect(same?.args).toEqual({ time: '07:40' });
  });
});
