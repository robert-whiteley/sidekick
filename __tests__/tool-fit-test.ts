import { fitCall, isQuestion } from '@/engine/tool-fit-logic';
import { requestFor, cardLines } from '@/engine/approval-logic';

describe('a question filled as a set', () => {
  it('becomes the next-alarm read when the time is not a clock time', () => {
    const r = fitCall(
      'alarm',
      { do: 'set', time: 'soon', label: 'x' },
      'What time does my alarm go off?',
    );
    expect(r).toEqual({ args: { do: 'next' } });
    expect(fitCall('alarm', { time: 'next' }, 'Is an alarm set for tomorrow')).toEqual({
      args: { do: 'next' },
    });
  });
  it('leaves real sets, cancels and polite requests alone', () => {
    expect(fitCall('alarm', { do: 'set', time: '07:30' }, 'Is 7:30 ok?')).toEqual({
      args: { do: 'set', time: '07:30' },
    });
    expect(fitCall('alarm', { do: 'cancel' }, 'When I wake, cancel it?')).toEqual({
      args: { do: 'cancel' },
    });
    const polite = { do: 'set', time: 'half six' };
    expect(fitCall('alarm', polite, 'Could you wake me at half six?')).toEqual({ args: polite });
    expect(isQuestion('Wake me at six')).toBe(false);
  });
});

describe('a delete a tool cannot do', () => {
  it.each([
    ['missed', { do: 'clear', from: 'Alex' }, 'Erase the texts from Alex', 'messages'],
    ['texts', {}, 'Remove my text conversations with Priya', 'messages'],
    ['calls', {}, 'Wipe my call history', 'call history'],
    ['missed', { do: 'clear' }, 'Get rid of my emails', 'emails'],
  ])('%s says so instead of offering an action', (tool, args, q, kind) => {
    const r = fitCall(tool, args, q);
    expect(r).toHaveProperty('reply');
    expect((r as { reply: string }).reply).toContain(kind);
  });
  it('still clears notifications', () => {
    const a = { do: 'clear', from: 'Alex' };
    expect(fitCall('missed', a, 'Clear my notifications from Alex')).toEqual({ args: a });
    expect(fitCall('missed', a, 'Clear the message alerts')).toEqual({ args: a });
  });
});

describe('cards show all key fields', () => {
  it('a proposal card carries the contact name with the number', () => {
    const lines = cardLines(
      requestFor('add_contact', { name: 'Dana Reyes', phone: '07700900123' }),
    );
    expect(lines.join('\n')).toContain('Dana Reyes');
    expect(lines.join('\n')).toContain('07700900123');
  });
  it('a send card keeps the name as the recipient only', () => {
    const lines = cardLines(requestFor('message', { to: 'Sam', text: 'Hi' }));
    expect(lines.join('\n').match(/Sam/g)).toHaveLength(1);
  });
});
