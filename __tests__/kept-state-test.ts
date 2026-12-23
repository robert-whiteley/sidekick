/** With nothing set the app says so, from the phone's state (emulator run 51190399453, row pe-a2). */
import { keptState } from '@/engine/kept-state';
import { runTool } from '@/engine/tools';

jest.mock('@/engine/tools', () => ({ runTool: jest.fn() }));
const run = jest.mocked(runTool);

describe('a pick that stood and made no call', () => {
  test('alarms: none set is the whole answer; one set is a row for it', async () => {
    run.mockResolvedValueOnce({ kind: 'reply', text: 'No alarm is set.' });
    expect(await keptState('alarm', 'q')).toEqual({
      text: 'No alarm is set. To set one, say the time.',
    });
    expect(run).toHaveBeenLastCalledWith('alarm', { do: 'next' }, 'q', {});
    run.mockResolvedValueOnce({ kind: 'answer', data: 'Next alarm: Monday 07:00\n' });
    expect(await keptState('alarm', 'q')).toEqual({ data: 'Next alarm: Monday 07:00\n' });
  });

  test('reminders and events: what the list or the calendar says goes to the answer', async () => {
    run.mockResolvedValue({ kind: 'plan', plan: { kind: 'reply', text: 'There is nothing to do.' } }); // prettier-ignore
    expect(await keptState('reminder', 'q')).toEqual({ data: expect.stringContaining('nothing to do') }); // prettier-ignore
    expect(run).toHaveBeenLastCalledWith('todo_list', { do: 'show' }, 'q', {});
    expect(await keptState('event', 'q')).toEqual({ data: expect.stringContaining('nothing to do') }); // prettier-ignore
    expect(run).toHaveBeenLastCalledWith('calendar', {}, 'q', {});
  });

  test('only reads: a tool with no state to read is left alone', async () => {
    run.mockClear();
    expect(await keptState('message', 'q')).toBeNull();
    expect(run).not.toHaveBeenCalled();
  });

  test('a timer: what can be read of one, and what a new one needs', async () => {
    run.mockResolvedValueOnce({ kind: 'plan', plan: { kind: 'reply', text: 'Not readable.' } });
    expect(await keptState('timer', 'q')).toEqual({
      data: 'Read from the phone just now:\nNot readable.\nA new timer needs its length.\n',
    });
    expect(run).toHaveBeenLastCalledWith('timer', { do: 'left' }, 'q', {});
  });
});
