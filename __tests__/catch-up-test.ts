/**
 * "Catch me up": the window, the kept notifications as threads, the merge with the live ones,
 * and the catch-up itself (memory read, nothing written off the record, the source off).
 */
import { catchMeUp, LAST_KEY } from '@/engine/catch-up';
import {
  CATCH_UP_DEFAULT_MS,
  CATCH_UP_MAX_MS,
  catchUpWindow,
  mergeNotifications,
  nothingSince,
  storedAsThread,
} from '@/engine/catch-up-logic';
import type { MessageThread } from '@/integrations/native';
import { notificationText } from '@/memory/sources-logic';

const H = 3_600_000;
const NOW = new Date('2026-12-13T15:00:00').getTime();
const thread = (app: string, who: string, text: string, at: number) =>
  ({
    key: '',
    pkg: '',
    app,
    conversation: who,
    sender: who,
    text,
    at,
    canReply: false,
  }) as MessageThread;

describe('the catch-up window', () => {
  it('goes back a day when nothing is said and nothing was caught up before', () => {
    expect(catchUpWindow(NOW).from).toBe(NOW - CATCH_UP_DEFAULT_MS);
  });
  it('starts at the time said, never in the future, never beyond a week', () => {
    expect(catchUpWindow(NOW, NOW - 3 * H).from).toBe(NOW - 3 * H);
    expect(catchUpWindow(NOW, NOW + H).from).toBe(NOW - CATCH_UP_DEFAULT_MS);
    expect(catchUpWindow(NOW, NOW - 30 * 24 * H).from).toBe(NOW - CATCH_UP_MAX_MS);
  });
  it('picks up where the last catch-up ended, if that was recent', () => {
    expect(catchUpWindow(NOW, null, NOW - 5 * H).from).toBe(NOW - 5 * H);
    expect(catchUpWindow(NOW, null, NOW - 10 * 24 * H).from).toBe(NOW - CATCH_UP_DEFAULT_MS);
    expect(catchUpWindow(NOW, NOW - 2 * H, NOW - 5 * H).from).toBe(NOW - 2 * H);
  });
  it('names the window', () => {
    expect(nothingSince(catchUpWindow(NOW, NOW - 2 * H))).toMatch(/^Nothing new since 13:00\.$/);
  });
});

describe('kept notifications', () => {
  it('reads back what the notifications source stores', () => {
    const text = notificationText({
      at: 1,
      pkg: 'p',
      app: 'Chat',
      title: 'Sam',
      text: 'On my way',
    })!;
    expect(storedAsThread(text, 5)).toMatchObject({
      app: 'Chat',
      conversation: 'Sam',
      text: 'On my way',
      at: 5,
    });
    const bare = notificationText({ at: 1, pkg: 'p', app: 'News', text: 'Storm tonight' })!;
    expect(storedAsThread(bare, 6)).toMatchObject({
      app: 'News',
      conversation: '',
      text: 'Storm tonight',
    });
    expect(storedAsThread('Calendar event: dentist', 1)).toBeNull();
  });
  it('merges kept and live ones once each, inside the window, oldest first', () => {
    const kept = [
      thread('Chat', 'Sam', 'Hi', NOW - 5 * H),
      thread('Chat', 'Ana', 'Old', NOW - 50 * H),
    ];
    const live = [
      thread('chat', 'Sam', ' hi ', NOW - 5 * H),
      thread('Mail', 'Bank', 'Statement', NOW - H),
    ];
    const m = mergeNotifications(kept, live, NOW - 24 * H);
    expect(m.map((t) => t.text)).toEqual(['Hi', 'Statement']);
  });
});

// The catch-up itself, against fakes of the memory, the settings and the model.
const mockKv: Record<string, string | null> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string | null) => {
      mockKv[k] = v;
    },
  },
}));
const mockRows: { text: string; at: number }[] = [];
const mockExecute = jest.fn(async (_sql: string, _args: unknown[]) => ({ rows: mockRows }));
jest.mock('@/memory/db', () => ({ getDb: async () => ({ execute: mockExecute }) }));
const mockIngest = jest.fn(async () => 0);
jest.mock('@/memory/sources', () => ({ ingestNotifications: () => mockIngest() }));
let mockKept = true;
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ sourceNotifications: mockKept }) }));
const mockSummarise = jest.fn(async (..._a: unknown[]) => 'summary');
jest.mock('@/engine/missed', () => ({ summariseMissed: (...a: unknown[]) => mockSummarise(...a) }));

describe('catchMeUp', () => {
  beforeEach(() => {
    mockRows.length = 0;
    mockKept = true;
    mockSummarise.mockClear();
    mockExecute.mockClear();
    mockIngest.mockClear();
    delete mockKv[LAST_KEY];
  });
  it('summarises the kept notifications since a time with the live ones, then notes where it ended', async () => {
    mockRows.push({ text: 'Notification from Chat: Sam: On my way', at: NOW - 2 * H });
    const out = await catchMeUp({
      now: NOW,
      since: NOW - 6 * H,
      offRecord: false,
      live: [thread('Mail', 'Bank', 'Statement', NOW - H)],
    });
    expect(out).toBe('summary');
    expect(mockIngest).toHaveBeenCalled();
    expect(mockExecute.mock.calls[0][1]).toEqual([NOW - 6 * H, expect.any(Number)]);
    const threads = mockSummarise.mock.calls[0][0] as MessageThread[];
    expect(threads.map((t) => t.text)).toEqual(['On my way', 'Statement']);
    expect(mockKv[LAST_KEY]).toBe(String(NOW));
  });
  it('the next catch-up starts where the last one ended', async () => {
    await catchMeUp({ now: NOW, offRecord: false, live: [] });
    await catchMeUp({ now: NOW + 2 * H, offRecord: false, live: [] });
    expect(mockExecute.mock.calls[1][1]?.[0]).toBe(NOW);
  });
  it('reads only the shade when the notifications source is off', async () => {
    mockKept = false;
    await catchMeUp({
      now: NOW,
      offRecord: false,
      live: [thread('Mail', 'Bank', 'Statement', NOW - H)],
    });
    expect(mockExecute).not.toHaveBeenCalled();
    expect(mockIngest).not.toHaveBeenCalled();
    expect((mockSummarise.mock.calls[0][0] as MessageThread[]).length).toBe(1);
  });
  it('notes nothing off the record', async () => {
    await catchMeUp({ now: NOW, offRecord: true, live: [] });
    expect(mockKv[LAST_KEY]).toBeUndefined();
  });
});
