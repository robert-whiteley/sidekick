/** Notifications an older version kept with a code in them are cleaned once, on the phone. */
import { cleanKeptCodes } from '@/memory/sources';

const mockRows = [
  { id: 1, text: 'Notification from Bank: Dein Code lautet 4821 und gilt 10 Minuten' },
  { id: 2, text: 'Notification from Mail: Lunch at 13:00?' },
];
const mockUpdates: unknown[][] = [];
let mockReads = 0;
const mockKv: Record<string, string> = {};

jest.mock('@/memory/db', () => ({
  getDb: async () => ({
    execute: async (sql: string, args: unknown[] = []) => {
      if (sql.startsWith('UPDATE')) {
        mockUpdates.push(args);
        return { rows: [], rowsAffected: 1 };
      }
      if (sql.startsWith('SELECT')) mockReads++;
      return { rows: mockRows };
    },
  }),
}));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string) => {
      mockKv[k] = v;
    },
  },
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}), updateSettings: () => {} }));

it('takes the code out, leaves the rest, and runs once', async () => {
  expect(await cleanKeptCodes()).toBe(1);
  expect(mockUpdates).toEqual([
    ['Notification from Bank: Dein Code lautet ••• und gilt 10 Minuten', 1],
  ]);
  expect(await cleanKeptCodes()).toBe(0);
  expect(mockReads).toBe(1);
});
