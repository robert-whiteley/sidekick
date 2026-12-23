/**
 * A message that was waiting to send when a backup was made and came back with it: shown with its
 * card, and sent by nothing but a tap there (not its time, the network, a countdown or "send it").
 */
const mockRows = new Map<string, string>();
const mockSent: string[] = [];

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {}, getDeviceInfo: () => ({ filesDir: '/f' }) },
}));
jest.mock('@/memory/outbox', () => ({
  enqueue: async (id: string, draft: string) => void mockRows.set(id, draft),
  pending: async () =>
    [...mockRows].map(([id, draft]) => ({ id, draft, tries: 0, createdAt: 1, lastError: null })),
  remove: async (id: string) => void mockRows.delete(id),
  noteFailure: async () => {},
}));
jest.mock('@/integrations/messages', () => ({
  ...jest.requireActual('@/integrations/messages'),
  sendMessage: async (f: { text: string }) => {
    mockSent.push(f.text);
    return { note: 'Opened Messages', app: null };
  },
}));
jest.mock('@/memory/db', () => ({ getDb: async () => ({ execute: async () => ({ rows: [] }) }) }));

// eslint-disable-next-line import/first
import { autoSend, drafts, flushOutbox, runAction } from '@/engine/actions';
// eslint-disable-next-line import/first
import { heldMessages } from '@/features/ask/chat-history';
// eslint-disable-next-line import/first
import type { ChatMessage } from '@/features/ask/chat-logic';
// eslint-disable-next-line import/first
import type { Draft } from '@/integrations/types';

const held = (over: Partial<Draft> = {}) =>
  JSON.stringify({
    id: 'd1',
    kind: 'message',
    title: 'Message to Wren',
    fields: { name: 'Wren', to: '+15555550100', text: 'Running late', app: 'sms' },
    integration: 'messages',
    status: 'draft',
    held: true,
    at: 1,
    scheduledAt: 1000,
    ...over,
  });

beforeEach(() => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  drafts.clear();
  mockRows.clear();
  mockSent.length = 0;
  mockRows.set('d1', held());
});
afterEach(() => jest.restoreAllMocks());

test('its time and the network pass it by; "send it" and a countdown do not reach it', async () => {
  expect(await flushOutbox({ now: 5_000 })).toBe(0);
  expect(await flushOutbox({ scheduledOnly: true })).toBe(0);
  expect(drafts.get('d1')).toMatchObject({ status: 'draft', held: true });
  // A time that has passed is not promised on the card.
  expect(drafts.get('d1')?.scheduledAt).toBeUndefined();
  autoSend('d1', 'instant');
  expect(drafts.latestOpen()).toBeUndefined();
  expect(mockSent).toEqual([]);
  expect(mockRows.has('d1')).toBe(true);
});

test('a tap on Send sends it once', async () => {
  await heldMessages([]);
  expect((await runAction('d1')).status).toBe('sent');
  await flushOutbox();
  expect(mockSent).toEqual(['Running late']);
  expect(mockRows.size).toBe(0);
});

test('a tap before its time schedules it again, as a message like any other', async () => {
  const at = Date.now() + 3_600_000;
  mockRows.set('d1', held({ scheduledAt: at }));
  await heldMessages([]);
  expect((await runAction('d1')).status).toBe('queued');
  expect(JSON.parse(mockRows.get('d1')!).held).toBeUndefined();
  await flushOutbox({ now: at + 1 });
  expect(mockSent).toEqual(['Running late']);
});

test('Cancel lets it go; an edit is kept for the next open', async () => {
  await heldMessages([]);
  drafts.update('d1', { text: 'Not coming' });
  await Promise.resolve();
  expect(JSON.parse(mockRows.get('d1')!).fields.text).toBe('Not coming');
  drafts.cancel('d1');
  await Promise.resolve();
  expect(mockRows.size).toBe(0);
});

test('it is shown at the end of the chat, unless its own exchange is on screen', async () => {
  const shown = await heldMessages([]);
  expect(shown).toHaveLength(1);
  expect(shown[0]).toMatchObject({ role: 'assistant', draftId: 'd1' });
  expect(await heldMessages([{ draftId: 'd1' } as ChatMessage])).toEqual([]);
  // One waiting in the usual way is not among them.
  mockRows.set('d2', held({ id: 'd2', held: undefined, status: 'queued' }));
  expect(await heldMessages(shown)).toEqual([]);
});
