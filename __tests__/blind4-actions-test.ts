/**
 * Blind round 14 Dec, fourth pass (f-002, f-016): the request's own repeat day and span reach the
 * call, and a thing to act on that is only pointed at or made up is asked before any card. Every
 * request here is made up.
 */
import { askBeforeCall, ASK_WHICH, guessedTarget } from '@/engine/clarify-logic';
import { cardLines, requestFor } from '@/engine/approval-logic';
import { repairArgs, withWeekday } from '@/engine/tools-logic';
import { parseReminderRequest } from '@/memory/followup-logic';
import { emptyRecapText, RECAP_POINTER, RECAP_POINTER_LONG, spanLabel } from '@/memory/recap-logic';
import { reminderRequest } from '@/integrations/reminders-logic';

// Wednesday 16 Dec 2026, 10:00.
const wed = new Date(2026, 11, 16, 10, 0);
const day = (t: number | null | undefined) => new Date(t ?? 0).getDay();

describe('a weekly repeat on a named day', () => {
  it('puts the day into time words that leave it out', () => {
    expect(withWeekday('6:30pm', 2)).toBe('Tuesday 6:30pm');
    expect(withWeekday('Tuesday at 6:30pm', 2)).toBe('Tuesday at 6:30pm');
    expect(withWeekday('tomorrow at 8', 6)).toBe('Saturday at 8');
    expect(withWeekday('', 1)).toBe('Monday');
  });
  it('the model’s repeat and time words follow the request: weekly, first on that day', () => {
    const q = 'Every Tuesday at 6:30pm remind me to put the recycling out';
    const args = repairArgs(
      'reminder',
      q,
      { what: 'put the recycling out', when: '6:30pm', repeat: 'weekdays' },
      wed,
    );
    expect(args).toMatchObject({ repeat: 'weekly', when: 'Tuesday 6:30pm' });
    const r = parseReminderRequest(
      reminderRequest(String(args.what), String(args.when), String(args.repeat)),
      wed,
    )!;
    expect(r.repeat).toBe('weekly:2');
    expect(day(r.dueAt)).toBe(2);
    expect(new Date(r.dueAt!).getHours()).toBe(18);
    const card = cardLines(requestFor('reminder', args, {}, undefined, wed)).join('\n');
    expect(card).toMatch(/every week: Tuesday/);
    expect(card).not.toMatch(/weekday/);
  });
  it('a rule said as days of the week ("on Sundays") is weekly too', () => {
    const args = repairArgs(
      'reminder',
      'water the herbs on Sundays at 9am',
      { what: 'water the herbs', when: 'tomorrow 9am', repeat: 'daily' },
      wed,
    );
    expect(args).toMatchObject({ repeat: 'weekly', when: 'Sunday 9am' });
  });
  it('a request with no repeat words keeps the model’s call', () => {
    const a = { what: 'call the garage', when: 'Friday at 11' };
    expect(repairArgs('reminder', 'remind me to call the garage on Friday at 11', a, wed)).toEqual(
      a,
    );
  });
});

describe('a read over a span follows the span the words name', () => {
  it('"this week" is the week so far, whatever one day the model wrote', () => {
    const today = new Date(2026, 11, 16).getTime();
    const args = repairArgs(
      'recap',
      'give me a rundown of this week',
      { from: today, to: today + 86_400_000 },
      wed,
    );
    expect(args.from).toBe(new Date(2026, 11, 14).getTime());
    expect(args.to).toBe(wed.getTime());
  });
  it('no time words: the model’s span stands; and never on a tool that acts', () => {
    const a = { from: 1, to: 2 };
    expect(repairArgs('recap', 'sum up what we talked about', a, wed)).toEqual(a);
    expect(repairArgs('app_setting', 'delete everything from this week', a, wed)).toEqual(a);
  });
  it('an empty week is not told to ask for a longer stretch such as this week', () => {
    const from = new Date(2026, 11, 14).getTime();
    const t = emptyRecapText('this week', '', null, wed.getTime(), { from, to: wed.getTime() });
    expect(t).toContain(RECAP_POINTER_LONG);
    expect(t).not.toMatch(/longer stretch/);
    const hour = emptyRecapText('since 09:00', '', null, wed.getTime(), {
      from: wed.getTime() - 3_600_000,
      to: wed.getTime(),
    });
    expect(hour).toContain(RECAP_POINTER);
  });
});

describe('the thing an action works on is asked, not guessed', () => {
  it('a pointing word alone is asked', () => {
    expect(
      guessedTarget('move_event', { event: 'it', to: 'Thursday' }, 'shift it to Thursday', null),
    ).toBe(ASK_WHICH);
  });
  it('a name neither the request nor the chat says is a guess', () => {
    expect(
      guessedTarget(
        'move_event',
        { event: 'Team standup', to: 'Thursday' },
        'shift it to Thursday',
        null,
      ),
    ).toBe(ASK_WHICH);
    expect(
      guessedTarget(
        'move_event',
        { event: 'Team standup', to: 'Thursday' },
        'shift it to Thursday',
        'what is on tomorrow\nTomorrow: 09:00 Team standup.',
      ),
    ).toBeNull();
  });
  it('a name the request says stands; the chat unknown, only a pointing word is asked', () => {
    expect(
      guessedTarget(
        'move_event',
        { event: 'piano lesson', to: 'Thursday' },
        'push my piano lesson to Thursday',
        null,
      ),
    ).toBeNull();
    expect(
      guessedTarget(
        'move_event',
        { event: 'Gym', to: 'Thursday' },
        'shift it to Thursday',
        undefined,
      ),
    ).toBeNull();
  });
  it('a to-do to change is asked the same; adding one is not', () => {
    expect(
      guessedTarget(
        'todo_list',
        { do: 'change', title: 'pay rent', when: 'Thursday' },
        'shift it to Thursday',
        null,
      ),
    ).toBe(ASK_WHICH);
    expect(
      guessedTarget('todo_list', { do: 'add', title: 'pay rent' }, 'add pay rent', null),
    ).toBeNull();
  });
  it('askBeforeCall asks before any card, one place for the app and the runner', () => {
    expect(
      askBeforeCall('move_event', { event: 'Dentist', to: 'Thursday' }, 'shift it to Thursday', {
        chatEmpty: true,
        now: wed,
      }),
    ).toEqual({ ask: ASK_WHICH });
    expect(
      askBeforeCall('reminder', { what: 'it', when: 'tomorrow' }, 'remind me about it tomorrow', {
        chatEmpty: true,
        now: wed,
      }),
    ).toEqual({ ask: expect.any(String) });
    expect(
      askBeforeCall(
        'message',
        { to: 'Priya', text: 'running late' },
        'tell her I am running late',
        {
          chatEmpty: true,
          now: wed,
        },
      ),
    ).toEqual({ who: 'Priya' });
    expect(
      askBeforeCall(
        'move_event',
        { event: 'dentist', to: 'Thursday' },
        'move the dentist to Thursday',
        {
          chatEmpty: true,
          now: wed,
        },
      ),
    ).toBeNull();
  });
});

describe('the span of a week so far is said as since its first day', () => {
  it('reads as since Monday, not from Monday 00:00', () => {
    const from = new Date(2026, 11, 14).getTime();
    expect(
      emptyRecapText(spanLabel(from, wed.getTime(), wed.getTime()), '', null, wed.getTime()),
    ).toMatch(/^Nothing was kept since Monday 14 Dec\./);
  });
});
