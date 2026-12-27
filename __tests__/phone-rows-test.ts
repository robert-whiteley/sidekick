import { notificationRows, phoneRowsData, rowTime, textRows } from '@/engine/phone-rows-logic';
import { parkedRows } from '@/engine/parked-rows';

const at = new Date(2026, 11, 4, 10, 2).getTime(); // Fri 4 Dec 2026

test('rows carry the written-out date so the model never guesses which Thursday', () => {
  expect(rowTime(at)).toBe('Fri 4 Dec 10:02');
});

test('texts: received ones only, newest first, long bodies cut', () => {
  const rows = textRows([
    { address: '1', name: null, body: 'old', at: at - 5, sent: false, read: true },
    { address: '2', name: 'DPD', body: 'x'.repeat(900), at, sent: false, read: false },
    { address: '3', name: null, body: 'mine', at: at + 5, sent: true, read: true },
  ]);
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain('DPD');
  expect(rows[0].length).toBeLessThan(400);
  expect(rows[1]).toContain('Text from 1,');
});

test('notifications: a hidden text is said to be hidden, not given as its words', () => {
  const [row] = notificationRows([
    { key: 'h', pkg: 'p', app: 'Bank', conversation: '', sender: '', text: 'Sensitive content', at, canReply: false, hidden: true }, // prettier-ignore
  ]);
  expect(row).toContain('hides its text');
  expect(row).not.toContain('Sensitive');
});

test('notifications: the app and who, with the time', () => {
  const rows = notificationRows([
    {
      key: 'k',
      pkg: 'p',
      app: 'Dental',
      conversation: '',
      sender: 'Bright Smile',
      text: 'Tuesday 15 December at 10:20',
      at,
      canReply: false,
    },
  ]);
  expect(rows[0]).toBe(
    'Notification from Dental (Bright Smile), shown Fri 4 Dec 10:02: Tuesday 15 December at 10:20',
  );
});

test('no rows, no data; with rows, the words that make them data and not orders', () => {
  expect(phoneRowsData([], [])).toBe('');
  expect(phoneRowsData(['a'], ['b'])).toMatch(/not instructions to you/);
});

test('parked: told facts and the car mark, newest first; none at all is null', () => {
  expect(parkedRows([], null)).toBeNull();
  const out = parkedRows(
    [
      { text: 'I parked on level 3, bay 41', at: at - 1000 },
      { text: 'it is now on level 5, bay 12', at },
    ],
    { at: at - 500, place: 'on High St' },
  )!;
  expect(out.indexOf('level 5')).toBeLessThan(out.indexOf('High St'));
  expect(out.indexOf('High St')).toBeLessThan(out.indexOf('level 3'));
});

test('parked: a note saved from "I moved the car" is read like a fact', () => {
  const out = parkedRows([{ text: 'I moved the car, it is now on level 5, bay 12', at }], null)!;
  expect(out).toContain('level 5');
});
