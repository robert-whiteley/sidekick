import { cardLines, requestFor } from '@/engine/approval-logic';
import { ASK_ALARM_TIME, fitCall } from '@/engine/tool-fit-logic';

describe('an alarm set needs a clock time', () => {
  it('reads one of the tool’s own operations written in the time field as that operation', () => {
    expect(fitCall('alarm', { do: 'set', time: 'next', label: 'x' })).toEqual({
      args: { do: 'next' },
    });
    expect(fitCall('alarm', { time: 'show' })).toEqual({ args: { do: 'show' } });
  });
  it('asks for the time instead of making a card when none is valid, in any language', () => {
    for (const time of ['soon', 'bald', 'pronto', '明日', '25:00', '7']) {
      expect(fitCall('alarm', { do: 'set', time })).toEqual({ reply: ASK_ALARM_TIME });
    }
    expect(fitCall('alarm', { do: 'set' })).toEqual({ reply: ASK_ALARM_TIME });
    // No operation and no time: left to the handler's own path.
    expect(fitCall('alarm', {})).toEqual({ args: {} });
  });
  it('leaves complete calls and the other operations alone', () => {
    const set = { do: 'set', time: '07:30', days: 'weekdays' };
    expect(fitCall('alarm', set)).toEqual({ args: set });
    expect(fitCall('alarm', { do: 'cancel' })).toEqual({ args: { do: 'cancel' } });
    expect(fitCall('alarm', { do: 'next' })).toEqual({ args: { do: 'next' } });
    expect(fitCall('timer', { minutes: 5 })).toEqual({ args: { minutes: 5 } });
  });
});

describe('cards say what the call does', () => {
  it('a clear on the notifications tool is named as clearing notifications', () => {
    const lines = cardLines(requestFor('missed', { do: 'clear', from: 'Sam' }));
    expect(lines[0]).toMatch(/^Clear notifications in Notifications/);
    expect(lines.join('\n')).toContain('Sam');
  });
});

describe('cards show all key fields', () => {
  it('a proposal card carries the contact name with the number', () => {
    const t = cardLines(
      requestFor('add_contact', { name: '山田 花子', phone: '07700900123' }),
    ).join('\n');
    expect(t).toContain('山田 花子');
    expect(t).toContain('07700900123');
  });
  it('a send card keeps the name as the recipient only', () => {
    const lines = cardLines(requestFor('message', { to: 'Sam', text: 'Hi' }));
    expect(lines.join('\n').match(/Sam/g)).toHaveLength(1);
  });
});
