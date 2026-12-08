import { alarmFromWords } from '@/engine/alarm-words-logic';

describe('alarm words', () => {
  it('reads wake-me requests', () => {
    expect(alarmFromWords('Wake me up at 5:40 on weekdays')).toEqual({
      do: 'set',
      time: '05:40',
      days: 'weekdays',
    });
    expect(alarmFromWords('Wake me at 7 tonight')).toMatchObject({ time: '19:00' });
    expect(alarmFromWords('Wake me up when I get there')).toBeNull();
  });
  it('reads the conditional move', () => {
    expect(alarmFromWords('If my next alarm is before 6, move it to 6:15')).toEqual({
      do: 'moveIfBefore',
      before: 360,
      time: '06:15',
    });
  });
  it('leaves other requests alone', () => {
    expect(alarmFromWords('Remind me to call Sam at 5')).toBeNull();
  });
});
