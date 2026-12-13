import { REMINDER_REPEATS, reminderRequest } from '../src/integrations/reminders-logic';
import { parseReminderRequest } from '../src/memory/followup-logic';
import { toolByName } from '../src/engine/tools-logic';
import { actionGist, isAction, noActionNote, undoFor } from '../src/engine/undo-logic';

describe('undo and action claims', () => {
  it('every undo path is a real tool call with real choices', () => {
    for (const tool of ['timer', 'alarm', 'routine', 'reminder', 'event']) {
      const u = undoFor(tool)!;
      const spec = toolByName(u.tool);
      expect(spec).toBeTruthy();
      for (const [k, v] of Object.entries(u.args)) expect(spec!.args[k]?.values).toContain(v);
    }
    expect(undoFor('weather')).toBeNull();
  });

  it('the recent list names the way back for an action', () => {
    expect(actionGist('timer', 'asked "x", got "Timer set"')).toBe(
      'asked "x", got "Timer set" (undo: timer cancel)',
    );
    expect(actionGist('weather', 'asked "x"')).toBe('asked "x"');
  });

  it('a model answer after a lately done action is told no action ran', () => {
    const now = 1_000_000_000;
    const list = [{ kind: 'timer', at: now - 60_000 }];
    expect(noActionNote(list, now, false)).toMatch(/No action .* was carried out/);
    expect(noActionNote(list, now, true)).toBe('');
    expect(noActionNote([{ kind: 'answer', at: now }], now, false)).toBe('');
    expect(noActionNote([{ kind: 'timer', at: now - 3_600_000 }], now, false)).toBe('');
    expect(isAction('message')).toBe(true);
    expect(isAction('answer')).toBe(false);
  });

  it('a reminder repeats by a field of its own that the reminder reader understands', () => {
    expect(toolByName('reminder')!.args.repeat.values).toEqual([...REMINDER_REPEATS]);
    const now = new Date(2026, 11, 10, 8, 0);
    const r = parseReminderRequest(reminderRequest('check the post', 'at 7am', 'daily'), now);
    expect(r?.repeat).toBe('daily');
    expect(
      parseReminderRequest(reminderRequest('check the post', 'at 7am'), now)?.repeat,
    ).toBeFalsy();
    expect(reminderRequest('stretch', '', 'weekdays')).toBe('remind me to stretch every weekday');
  });
});
