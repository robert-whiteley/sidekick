import { cancelOwnTimers, startOwnTimer } from '../src/engine/own-timer';
import { eventDetails } from '../src/integrations/calendar';

const mockSched = jest.fn(async (_: unknown) => 'id');
const mockCancel = jest.fn(async (_: string) => {});
let mockPending: { identifier: string; content: { data: { tag?: string } } }[] = [];

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: async () => ({ granted: true }),
  requestPermissionsAsync: async () => ({ granted: true }),
  scheduleNotificationAsync: (x: unknown) => mockSched(x),
  cancelScheduledNotificationAsync: (x: string) => mockCancel(x),
  getAllScheduledNotificationsAsync: async () => mockPending,
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));
jest.mock('../src/integrations/open-item', () => ({ markGone: jest.fn() }));

const ev = {
  title: 'Dinner',
  start: new Date(2026, 11, 7, 19).getTime(),
  end: new Date(2026, 11, 7, 20).getTime(),
  allDay: false,
  location: '',
};

test('an iPhone timer is a local notification after the time, and can be cancelled', async () => {
  expect(await startOwnTimer(600, 'tea')).toBe(true);
  const arg = mockSched.mock.calls[0][0] as {
    content: { title: string; data: { tag: string } };
    trigger: { seconds: number };
  };
  expect(arg.content.title).toBe('Timer: tea');
  expect(arg.trigger.seconds).toBe(600);
  mockPending = [
    { identifier: 'a', content: { data: { tag: arg.content.data.tag } } },
    { identifier: 'b', content: { data: { tag: 'other' } } },
  ];
  expect(await cancelOwnTimers()).toBe(1);
  expect(mockCancel).toHaveBeenCalledWith('a');
  expect(mockCancel).not.toHaveBeenCalledWith('b');
});

test('a new event carries its repeat and reminder; a moved one keeps what it had', () => {
  expect(eventDetails({ ...ev, repeat: 'weekly', remind: 15 })).toMatchObject({
    title: 'Dinner',
    recurrenceRule: { frequency: 'weekly', interval: 1 },
    alarms: [{ relativeOffset: -15 }],
  });
  const plain = eventDetails(ev);
  expect(plain).not.toHaveProperty('recurrenceRule');
  expect(plain).not.toHaveProperty('alarms');
});
