import {
  AUTO_SEND_MS,
  autoSend,
  beginReadBack,
  drafts,
  holdDraft,
  holdWaitingDraft,
} from '@/engine/actions';
import type { Draft } from '@/integrations/types';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('@/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('@/integrations/native', () => ({
  integrationsNative: () => null,
  messageThreads: () => [],
  nowPlaying: () => null,
}));
jest.mock('@/integrations/messages', () => ({
  ...jest.requireActual('@/integrations/messages'),
  sendMessage: jest.fn(async () => ({ note: 'Sent' })),
}));
jest.mock('@/memory/outbox', () => ({ enqueue: jest.fn(), remove: jest.fn(async () => {}) }));
const mockSettings = { actionSend: 'countdown', askBeforeApps: true };
jest.mock('@/engine/settings', () => ({ getSettings: () => mockSettings }));

const msg = (id: string, to: string | null = '+440000'): Draft =>
  ({
    id,
    kind: 'message',
    title: 'Message to Sam',
    fields: { name: 'Sam', to, text: 'Late', app: 'sms' },
    integration: 'messages',
    status: 'draft',
    at: 0,
  }) as Draft;

beforeEach(() => {
  jest.useFakeTimers();
  drafts.clear();
});
afterEach(() => jest.useRealTimers());

// The owner's rule: a message, email or call is never sent because time passed. Whatever the
// Sending setting says (countdown, at once), it waits for the user's tap or yes.
test('a message is never sent by a countdown or "at once": it waits for a tap', async () => {
  drafts.put(msg('a'));
  drafts.put(msg('b'));
  autoSend('a');
  autoSend('b', 'instant');
  await jest.advanceTimersByTimeAsync(AUTO_SEND_MS + 10);
  expect(drafts.get('a')?.status).toBe('draft');
  expect(drafts.get('b')?.status).toBe('draft');
  expect(drafts.get('a')?.sendAt).toBeUndefined();
});

test('an event counts down only when "Ask before using other apps" is off', async () => {
  const ev = (id: string): Draft =>
    ({
      id,
      kind: 'event',
      title: 'Dentist',
      fields: { title: 'Dentist', start: 1, end: 2, allDay: false, location: '' },
      integration: 'calendar',
      status: 'draft',
      at: 0,
    }) as Draft;
  drafts.put(ev('e1'));
  autoSend('e1');
  expect(drafts.get('e1')?.sendAt).toBeUndefined();
  mockSettings.askBeforeApps = false;
  drafts.put(ev('e2'));
  autoSend('e2');
  expect(drafts.get('e2')?.sendAt).toBeDefined();
  drafts.cancel('e2');
  mockSettings.askBeforeApps = true;
});

test('a word from the person stops an event’s countdown, read aloud or not', async () => {
  mockSettings.askBeforeApps = false;
  const ev = (id: string): Draft =>
    ({
      id,
      kind: 'event',
      title: 'Dentist',
      fields: { title: 'Dentist', start: 1, end: 2, allDay: false, location: '' },
      integration: 'calendar',
      status: 'draft',
      at: 0,
    }) as Draft;
  drafts.put(ev('h1'));
  autoSend('h1');
  drafts.put(ev('h2'));
  beginReadBack('h2');
  holdWaitingDraft();
  await jest.advanceTimersByTimeAsync(120_000);
  for (const id of ['h1', 'h2']) {
    expect(drafts.get(id)?.status).toBe('draft');
    expect(drafts.get(id)?.sendAt).toBeUndefined();
  }
  mockSettings.askBeforeApps = true;
});

test('editing stops the countdown; no recipient never auto-sends; ask waits', async () => {
  drafts.put(msg('c'));
  drafts.put(msg('d', null));
  drafts.put(msg('e'));
  autoSend('c');
  holdDraft('c');
  autoSend('d');
  autoSend('e', 'ask');
  await jest.advanceTimersByTimeAsync(AUTO_SEND_MS + 10);
  expect(drafts.get('c')?.status).toBe('draft');
  expect(drafts.get('d')?.status).toBe('draft');
  expect(drafts.get('e')?.status).toBe('draft');
});

test('a draft whose send failed can still be cancelled from its card', () => {
  drafts.put({ ...msg('f'), status: 'failed' } as Draft);
  drafts.cancel('f');
  expect(drafts.get('f')?.status).toBe('cancelled');
});
