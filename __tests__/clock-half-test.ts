import { clockWithHalf, withAlarmHalf } from '@/engine/clock-half-logic';
import { repairArgs, toolByName, validateCall } from '@/engine/tools-logic';
import { requestFor } from '@/engine/approval-logic';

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

  it('asks for the time as said and its half of the day apart', () => {
    expect(spec.args.time.desc).not.toMatch(/24-hour$/);
    expect(spec.args.ampm.values).toEqual(['am', 'pm']);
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
