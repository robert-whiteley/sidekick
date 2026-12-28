import {
  alarmAtOdds,
  CLOCK_AT_ODDS,
  CLOCK_CHECK_SYSTEM,
  clockFromParts,
  clockInDigits,
  clockPartsPrompt,
  clockAtOdds,
  clockWithHalf,
  parseClockParts,
  settledClock,
  wantsClockParts,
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
      return v.ok ? repairArgs('alarm', 'Ring for the pills, as I said', v.args, now) : v;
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
    expect(v.ok && repairArgs('alarm', 'Ring for the pills, as I said', v.args, now)).toEqual({
      time: '05:30',
      do: 'set',
    });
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

  it('takes a time in words apart: asked when the digits alone do not say it', () => {
    for (const q of [
      'words only',
      'Wake me at half 8',
      'Zet een wekker om half 9',
      'Budzik na wpol do 8',
      '7時半に起こして',
      'kwart voor 9',
      'Despiértame a las 6 y media',
      'Alarm at 5 past 6',
    ])
      // prettier-ignore
      expect([q, wantsClockParts({ hour: 8 }, q)]).toEqual([q, true]);
    for (const q of [
      'Wake me at 8',
      'Wake me at 8 tomorrow',
      'Weck mich morgen um 8',
      'Wake me at 8 in the morning',
      'Weck mich um 8',
      'Zet een wekker om 8',
      'alarm 6:30',
      'half 6.30',
      '8',
    ])
      // prettier-ignore
      expect([q, wantsClockParts({ hour: 8 }, q)]).toEqual([q, false]);
    expect(wantsClockParts({ hour: 8, do: 'cancel' }, 'words')).toBe(false);
    expect(wantsClockParts({ in_minutes: 20 }, 'words')).toBe(false);
    expect(clockInDigits('Réveille-moi à 7')).toBe(true);
  });

  it('a half counts to the hour named or past it, by the language', () => {
    const at = (r: string) => {
      const p = parseClockParts(r);
      return p && `${Math.floor(p.at / 60)}:${String(p.at % 60).padStart(2, '0')}`;
    };
    expect(['nl', 'de', 'pl', 'en', 'fr', 'it'].map((l) => at(`${l}; 9; half`))).toEqual(['8:30', '8:30', '8:30', '9:30', '9:30', '9:30']); // prettier-ignore
    expect(at('de; 9; 30 after')).toBe('9:30');
    expect(at('nl; 10; half, 5 before')).toBe('9:25');
    expect(at('de; 11; half, 10 after')).toBe('10:40');
    expect(at('nl; 1; half')).toBe('0:30');
    expect(at('es; 9; 10 before')).toBe('8:50');
    expect(at('pl; 8; 0')).toBe('8:00');
    for (const r of ['', '7:40', 'nl; 30; half', 'nl; 9; noon', 'I cannot'])
      expect(at(r)).toBeNull();
  });

  it('sets the time only when the two readings fit together, else asks', () => {
    const fits = (time: string, r: string) => clockFromParts(time, parseClockParts(r));
    expect(fits('09:30', 'nl; 9; half')).toBe('08:30');
    expect(fits('08:00', 'pl; 8; half')).toBe('07:30');
    expect(fits('08:00', 'en; 8; half')).toBe('08:30');
    expect(fits('06:10', 'en; 6; 10 after')).toBe('06:10');
    expect(fits('05:00', 'de; 6; 15 before')).toBe('05:45');
    expect(fits('21:30', 'nl; 9; half')).toBe('20:30');
    expect(fits('13:00', 'nl; 1; half')).toBe('12:30');
    expect(fits('12:00', 'en; 12; 0')).toBe('12:00');
    expect(fits('20:30', 'nl; 20; 30 after')).toBe('20:30');
    expect(fits('06:30', 'de; 7; half, 5 before')).toBe('06:25');
    // Not the same thing said: asked.
    expect(fits('06:30', 'de; 6; half, 5 before')).toBeNull();
    expect(fits('08:00', 'German; 8; half')).toBe('07:30');
    expect(fits('07:45', 'Portuguese; 8; 15 before')).toBe('07:45');
    expect(fits('09:15', 'pl; 9; 15 before')).toBeNull();
    expect(fits('10:30', 'nl; 6; half')).toBeNull();
    expect(fits('07:30', 'zh; 8; 10 before')).toBeNull();
    expect(fits('08:00', '')).toBeNull();
  });

  const settled = (time: string, q: string, parts: string, kind = '') =>
    settledClock({ hour: +time.slice(0, 2) }, time, q, async (_p, system) =>
      system === CLOCK_CHECK_SYSTEM ? kind : parts,
    );

  it('an evening hour the words never say is asked about', async () => {
    expect(await settled('20:30', 'Alarmi sekiz bucuga kur', 'tr; 8; half')).toBeNull();
    expect(await settled('20:30', 'Alarm at half eight in the evening', 'en; 8; half', 'English; half')).toBe('20:30'); // prettier-ignore
  });

  it('two readings that share a mistake are not enough: a quarter read twice as a half', async () => {
    const q = 'Pon la alarma a las seis y cuarto';
    expect(await settled('06:30', q, 'es; 6; half', 'Spanish; minutes')).toBeNull();
    expect(await settled('06:15', q, 'es; 6; 15 after', 'Spanish; half')).toBeNull();
    expect(await settled('06:15', q, 'es; 6; 15 after', 'Spanish; minutes')).toBe('06:15');
  });

  it('minutes beside an hour, written as its half, stand when the third reading has minutes too', async () => {
    const q = 'Alarm at quarter to three please';
    expect(await settled('03:30', q, 'en; 3; 15 before', 'English; minutes')).toBe('02:45');
    expect(await settled('03:30', q, 'en; 3; 15 before', 'English; half')).toBeNull();
    expect(await settled('03:30', q, 'en; 3; 15 before', 'English; whole hour')).toBeNull();
    expect(await settled('04:30', q, 'en; 3; 15 before', 'English; minutes')).toBeNull();
  });

  it('minutes beside a half that only the parts have are asked about', async () => {
    const q = 'Wecker auf halb vier';
    expect(await settled('03:30', q, 'de; 4; half, 9 before', 'German; half')).toBeNull();
    expect(await settled('03:30', 'Wecker auf fünf vor halb vier', 'de; 4; half, 5 before', 'German; minutes')).toBe('03:25'); // prettier-ignore
  });

  it('parts that change the time written need a third reading that agrees', async () => {
    const q = 'Zet een wekker om half negen';
    expect(await settled('09:30', q, 'nl; 9; half', 'Dutch; half')).toBe('08:30');
    expect(await settled('08:00', 'Budzik na wpol do osmej', 'pl; 8; half', 'Polish; half')).toBe('07:30'); // prettier-ignore
    expect(await settled('08:00', 'Wake me at half eight', 'en; 8; half', 'English; half')).toBe('08:30'); // prettier-ignore
    // A whole hour taken apart as a half, a half in minutes, no clear answer: asked.
    expect(await settled('09:00', 'Wek me om negen uur', 'nl; 9; half', 'Dutch; whole hour')).toBeNull(); // prettier-ignore
    expect(await settled('07:00', 'Budzik na za piec siodma', 'pl; 7; half', 'Polish; minutes')).toBeNull(); // prettier-ignore
    expect(await settled('09:30', q, 'nl; 9; half', '')).toBeNull();
    // The parts' language misnamed: the time written stands, or it is asked.
    expect(await settled('06:30', 'Beni altı buçukta kaldır', 'de; 6; half', 'Turkish; half')).toBe('06:30'); // prettier-ignore
    expect(await settled('06:00', 'Beni altı buçukta kaldır', 'de; 6; half', 'Turkish; half')).toBeNull(); // prettier-ignore
    // Minutes both readings dropped.
    expect(await settled('07:00', 'Budzik za piec siodma', 'pl; 7; 0', 'Polish; minutes')).toBeNull(); // prettier-ignore
    expect(await settled('07:00', 'Wake me at seven', 'en; 7; 0', 'English; whole hour')).toBe('07:00'); // prettier-ignore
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
      asking(['{"hour":18}', '{"hour":8,"ampm":"pm"}', 'en; 8; 0', 'once; 0; clock'], prompts),
    );
    expect(prompts[1]).toContain(CLOCK_AT_ODDS);
    expect(g?.args).toEqual({ time: '20:00' });
  });

  it('a time refused on the retry is not put back from the first reply', async () => {
    const g = await fillCall(
      'alarm 8 x',
      'alarm',
      asking(['{"hour":18}', '{"hour":8}', 'en; 5; 0']),
    );
    expect(g?.args).toEqual({ do: 'set' });
  });

  it('a half written in another word is read by the half pass, or the time is asked for', async () => {
    const fill = '{"hour":9,"ampm":"tonight"}';
    const g = await fillCall('Set an alarm at 9 tonight', 'alarm', asking([fill, 'B', 'en; 9; 0']));
    expect(g?.args).toEqual({ time: '21:00' });
    const none = await fillCall(
      'Set an alarm at 9 tonight',
      'alarm',
      asking([fill, '?', 'en; 9; 0']),
    );
    expect(none?.args).toEqual({ do: 'set' });
  });

  it('two readings at odds: the time is left out, so the alarm asks for it', async () => {
    const g = await fillCall('alarm 8 x', 'alarm', asking(['{"hour":18}', '{"hour":18}']));
    expect(g?.args).toEqual({ do: 'set' });
    expect(fitCall('alarm', g!.args)).toEqual({ reply: ASK_ALARM_TIME });
  });

  it('a time in words is taken apart; not fitting, it is asked for', async () => {
    const prompts: string[] = [];
    const g = await fillCall('words only', 'alarm', asking(['{"hour":8}', 'en; 5; 0'], prompts));
    expect(prompts[1]).toBe(clockPartsPrompt('words only'));
    expect(g?.args).toEqual({ do: 'set' });
    const same = await fillCall(
      'words only',
      'alarm',
      asking(['{"hour":7,"minute":40}', 'en; 8; 20 before', 'English; minutes', 'once; 0; 0']),
    );
    expect(same?.args).toEqual({ time: '07:40' });
  });
});
