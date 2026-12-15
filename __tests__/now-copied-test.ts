/**
 * A time or day the argument step took from the prompt's own clock, never from the request (multi
 * bench, 15 Dec: an alarm "for 7" in a split request came back as the minute it was, on today's
 * day). Made-up requests.
 */
import { fillCall } from '@/engine/fill-call';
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
    const replies = ['{"do":"set","time":"10:00","days":"Sat"}', '{"do":"set","time":"07:00"}'];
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
