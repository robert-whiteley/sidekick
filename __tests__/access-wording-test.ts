/** "Sidekick needs modify system settings" (phone, vc13): every permission reads as a thing needed. */
import { neededName } from '@/engine/access';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));

const IDS = [
  'calendar',
  'contacts',
  'reminders',
  'contactsWrite',
  'notifications',
  'usage',
  'dnd',
  'writeSettings',
  'assistant',
] as const;

test('each permission reads as something Sidekick needs', () => {
  expect(neededName('writeSettings')).toBe('permission to modify system settings');
  expect(neededName('calendar')).toBe('calendar permission');
  expect(neededName('assistant')).toBe('to be your phone’s digital assistant');
  for (const id of IDS) {
    const said = `Sidekick needs ${neededName(id)} to do that.`;
    // A setting named by what it does ("Modify …", "Change …") is not a thing to need.
    expect(said).not.toMatch(/needs (modify|change|allow|use|read|open|turn) /i);
  }
});
