/**
 * A repeating reminder can be got rid of on the To-dos screen: deleted after a confirmation, or
 * ended by taking its time or its repeat words out ("Done" only moves it to its next time).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import { remindersToSet } from '@/engine/reminder-set';
import { FollowupsSection } from '@/features/settings/FollowupsSection';
import { listFollowups, updateFollowup } from '@/memory/followups';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
const mockDb = new DatabaseSync(':memory:');
jest.mock('@/memory/db', () => ({
  getDb: async () => ({
    execute: async (sql: string, args: SQLInputValue[] = []) => {
      const s = mockDb.prepare(sql);
      return /^\s*SELECT/i.test(sql) ? { rows: s.all(...args) } : { rows: [], ...s.run(...args) };
    },
  }),
}));
jest.mock('@/engine/followup-notify', () => ({
  addToCalendar: jest.fn(),
  allowExactReminders: async () => true,
  askNotificationPermission: async () => true,
  exactRemindersAllowed: async () => true,
}));
const mockDialog = jest.fn();
jest.mock('@/ui/Dialog', () => ({
  ...jest.requireActual('@/ui/Dialog'),
  showDialog: (...a: unknown[]) => mockDialog(...a),
}));

const AT = new Date(2030, 0, 7, 7, 0).getTime();
beforeEach(() => {
  mockDialog.mockClear();
  mockDb.exec(`DROP TABLE IF EXISTS followups; DROP TABLE IF EXISTS speakers;
    CREATE TABLE speakers (id INTEGER PRIMARY KEY, name TEXT, is_owner INTEGER, heard_as TEXT, description TEXT, description_no INTEGER, label_no INTEGER);
    CREATE TABLE followups (id INTEGER PRIMARY KEY, kind TEXT, title TEXT, due_at INTEGER,
      all_day INTEGER, when_text TEXT, status TEXT, created_at INTEGER, source_moment_id INTEGER,
      person_id INTEGER, repeat TEXT, until_at INTEGER);
    INSERT INTO followups VALUES (1, 'reminder', 'Oil the gate', ${AT}, 0, 'every day at 7:00am',
      'approved', 0, NULL, NULL, 'daily', ${AT + 30 * 86_400_000});`);
});
const row = async () => (await listFollowups())[0];
const open = async (action: string) => {
  await render(<FollowupsSection part="list" />);
  await fireEvent.press(await screen.findByLabelText('More'));
  await fireEvent.press(await screen.findByText(action));
};
const retime = async (words: string) => {
  await open('Edit');
  await fireEvent.changeText(screen.getByDisplayValue('every day at 7:00am'), words);
  await fireEvent.press(screen.getByText('Save'));
  await act(async () => {});
};

test('the row says that it repeats, and Delete removes it after the confirmation only', async () => {
  await open('Delete');
  expect(screen.getByText(/every day/)).toBeTruthy();
  expect(await row()).toBeTruthy();
  const [title, , buttons] = mockDialog.mock.calls[0];
  expect(title).toContain('Oil the gate');
  await act(async () =>
    buttons.find((b: { style: string }) => b.style === 'destructive').onPress(),
  );
  expect(await row()).toBeUndefined();
});

test('the time field emptied ends the repeat, and Done then closes it', async () => {
  await retime('');
  expect(await row()).toMatchObject({ dueAt: null, repeat: null, until: null });
  await updateFollowup(1, { status: 'done' });
  expect(await row()).toMatchObject({ status: 'done', dueAt: null });
});

test('new time words with another repeat in them set that one', async () => {
  await retime('every Monday at 9am');
  expect(await row()).toMatchObject({ repeat: 'weekly:1' });
  expect(new Date((await row()).dueAt!).getHours()).toBe(9);
});

test('new time words with no repeat in them make it once', async () => {
  await retime('tomorrow at 9am');
  expect((await row()).dueAt).not.toBeNull();
  expect(await row()).toMatchObject({ repeat: null, until: null });
});

test('one with no time but a repeat, left by an earlier version, closes when done', async () => {
  mockDb.exec('UPDATE followups SET due_at = NULL');
  await updateFollowup(1, { status: 'done' });
  expect((await row()).status).toBe('done');
});

test('another change leaves the repeat and its end alone', async () => {
  await updateFollowup(1, { title: 'Oil both gates' });
  expect(await row()).toMatchObject({ repeat: 'daily', until: AT + 30 * 86_400_000 });
});

test('the repeat said in the time words as well leaves nothing of it in the title', () => {
  const call = { what: 'oil the gate', when: 'every morning at 7', repeat: 'daily' };
  const [set] = remindersToSet(
    'reminder',
    call,
    'Each day, a nudge to oil it',
    new Date(2030, 0, 6),
  );
  expect(set).toMatchObject({ title: 'Oil the gate', repeat: 'daily' });
});
