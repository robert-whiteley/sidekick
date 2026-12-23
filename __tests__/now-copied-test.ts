/**
 * A time or day the argument step took from the prompt's own clock, never from the request (multi
 * bench, 15 Dec: an alarm "for 7" in a split request came back as the minute it was, on today's
 * day). Made-up requests.
 */
import { fillCall, retryLabel, withoutCopiedDay } from '@/engine/fill-call';
import { NOW_COPIED_ERROR, nowCopied } from '@/engine/clarify-logic';
import { parseDays } from '@/integrations/alarm-logic';

// Saturday 28 Nov 2026, 10:00.
const now = new Date(2026, 10, 28, 10, 0);

describe('nowCopied', () => {
  it('finds the clock’s minute in an alarm the request set for another hour', () => {
    expect(
      nowCopied({ do: 'set', time: '10:00', days: 'Sat' }, 'Set an alarm for 7', now, parseDays),
    ).toEqual(['time', 'days']);
  });
  it('leaves a time the request says, in digits or relative to now', () => {
    expect(nowCopied({ do: 'set', time: '10:00' }, 'alarm at 10 please', now, parseDays)).toEqual(
      [],
    );
    expect(
      nowCopied({ do: 'set', time: '10:20' }, 'wake me in 20 minutes', now, parseDays),
    ).toEqual([]);
    expect(nowCopied({ do: 'set', time: '07:00' }, 'Set an alarm for 7', now, parseDays)).toEqual(
      [],
    );
  });
  it('a day that is only today stays when the request names it', () => {
    expect(nowCopied({ days: 'Sat' }, 'alarm at 7 on Saturdays', now, parseDays)).toEqual([]);
  });
  it('reads time words that are this very minute as copied, but never a message’s text', () => {
    expect(
      nowCopied(
        { what: 'call the bank', when: 'Sat Nov 28 2026 10:00' },
        'Remind me to call the bank at 9',
        now,
        parseDays,
      ),
    ).toEqual(['when']);
    expect(
      nowCopied({ to: 'Sam', text: "I'm leaving now" }, "Text Sam I'm leaving now", now, parseDays),
    ).toEqual([]);
  });
});

describe('fillCall with a copied time', () => {
  it('asks again with the reason, and takes the time the retry gives', async () => {
    const prompts: string[] = [];
    const replies = [
      '{"do":"set","time":"10:00","days":"Sat"}',
      '{"do":"set","time":"07:00"}',
      'en; 7; 0',
      // How often: "for 7" is no start the English reader reads.
      'once; 0; clock',
    ];
    const g = await fillCall('Set an alarm for 7', 'alarm', {
      now,
      ask: async (p) => {
        prompts.push(p);
        return replies.shift() ?? '';
      },
    });
    expect(prompts[1]).toContain(NOW_COPIED_ERROR);
    expect(g?.args).toEqual({ do: 'set', time: '07:00' });
  });
  it('still copied after the retry: the copy is left out, never kept', async () => {
    const g = await fillCall('Set an alarm for 7', 'alarm', {
      now,
      ask: async () => '{"do":"set","time":"10:00","days":"Sat"}',
    });
    expect(g?.args).toEqual({ do: 'set' });
    expect(g?.error).toBeUndefined();
  });
});

describe('only the day copied, with no day in the request', () => {
  // Phone, 21 Dec: "Wake me at 7" after an answer ran the argument pass twice and its card came
  // at 14.5 s; the log gave no reason for the second pass.
  it('is left out with no second pass', async () => {
    let asks = 0;
    const g = await fillCall('Ring me at 6:45 please', 'alarm', {
      now,
      ask: async () => {
        asks++;
        return '{"do":"set","time":"06:45","days":"Sat"}';
      },
    });
    expect(asks).toBe(1);
    expect(g?.args).toEqual({ do: 'set', time: '06:45' });
    expect(g?.retry).toBeUndefined();
  });
  it('a request that names days is still asked again', async () => {
    const replies = [
      '{"do":"set","time":"06:45","days":"Sat"}',
      '{"do":"set","time":"06:45","days":"Mon and Thu"}',
    ];
    const g = await fillCall('Ring me at 6:45 on Mondays and Thursdays', 'alarm', {
      now,
      ask: async () => replies.shift() ?? '',
    });
    expect(replies).toHaveLength(0);
    expect(g?.args).toMatchObject({ days: 'Mon and Thu' });
    expect(g?.retry).toBe('clock copied');
  });
  it('withoutCopiedDay: only for a lone copied day', () => {
    const args = { do: 'set', time: '06:45', days: 'Sat' };
    expect(withoutCopiedDay(args, ['days'], 'Ring me at 6:45')).toEqual({
      do: 'set',
      time: '06:45',
    });
    expect(withoutCopiedDay(args, ['time', 'days'], 'Ring me at 6:45')).toBeNull();
    expect(withoutCopiedDay(args, ['days'], 'Ring me at 6:45 on Monday')).toBeNull();
  });
});

describe('why the arguments were asked for again, for the log', () => {
  const names = ['time', 'label', 'days', 'do'];
  it('names the kind and the argument, never the words', () => {
    expect(retryLabel('unparsed', names)).toBe('unparsed');
    expect(retryLabel(NOW_COPIED_ERROR, names)).toBe('clock copied');
    expect(retryLabel('time missing', names)).toBe('time missing');
    expect(retryLabel('do not one of set|cancel', names)).toBe('do not a choice');
    expect(retryLabel('unknown tool call the dentist', names)).toBe('refused');
  });
  it('is on the result of a call that was asked twice', async () => {
    const replies = ['{"setting":"volume"}', '{"setting":"volume","level":50}'];
    const g = await fillCall('Set the volume to 50 percent', 'phone_setting', {
      now,
      ask: async () => replies.shift() ?? '',
    });
    expect(g?.retry).toBe('level missing');
  });
});

describe('a volume with no level or change', () => {
  it('is asked again with the reason, as the brightness is', async () => {
    const prompts: string[] = [];
    const replies = ['{"setting":"volume"}', '{"setting":"volume","level":50}'];
    const g = await fillCall('Set the volume to 50 percent', 'phone_setting', {
      now,
      ask: async (p) => {
        prompts.push(p);
        return replies.shift() ?? '';
      },
    });
    expect(prompts[1]).toMatch(/level missing/);
    expect(g?.args).toMatchObject({ setting: 'volume', level: 50 });
  });
});
