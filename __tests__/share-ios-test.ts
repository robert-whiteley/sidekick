/** The iPhone: Messages and Mail open addressed, the share sheet for other apps; nothing sends itself. */
import { Linking } from 'react-native';

import { drafts, draftSummary, planIntent, runAction } from '../src/engine/actions';
import { setIntegrationsNative } from '../src/integrations/native';
import { setPrefsStore } from '../src/integrations/prefs';

jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/engine/settings', () => ({ getSettings: () => ({ actionSend: 'countdown' }) }));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/memory/outbox', () => ({
  enqueue: jest.fn(async () => {}),
  pending: jest.fn(async () => []),
  remove: jest.fn(async () => {}),
  noteFailure: jest.fn(async () => {}),
}));
jest.mock('../src/integrations/contacts', () => ({
  contactNameList: async () => ['Sam Taylor'],
  findContact: async () => ({
    name: 'Sam Taylor',
    phones: ['+44 1234'],
    emails: ['sam@example.com'],
  }),
}));
jest.mock('../src/memory/store', () => ({ latestPhoto: async () => null }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
const mockIos = {
  shareCapabilities: jest.fn(() => ({ text: true, mail: true })),
  shareText: jest.fn(async () => 'sent'),
  shareMail: jest.fn(async () => 'sent'),
  shareSheet: jest.fn(async () => 'cancelled'),
};
jest.mock('expo', () => ({
  ...jest.requireActual('expo'),
  requireOptionalNativeModule: (name: string) => (name === 'SidekickNative' ? mockIos : null),
}));

const now = new Date(2025, 10, 24, 14, 0);
const item = {
  kind: 'photo' as const,
  name: 'IMG_7.jpg',
  path: '/caches/share-out/5-1/IMG_7.jpg',
  mime: 'image/jpeg',
  bytes: 1_000_000,
  source: 'sent' as const,
};

beforeEach(() => {
  jest.clearAllMocks();
  drafts.clear();
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
  setIntegrationsNative(null);
  mockIos.shareCapabilities.mockReturnValue({ text: true, mail: true });
  mockIos.shareText.mockResolvedValue('sent');
  mockIos.shareSheet.mockResolvedValue('cancelled');
});

async function draftOf(intent: Parameters<typeof planIntent>[0]) {
  const p = await planIntent(intent, now);
  if (p?.kind !== 'draft') throw new Error(JSON.stringify(p));
  return p.draft;
}

it('a photo by text opens Messages addressed to the person, who then taps Send', async () => {
  const d = await draftOf({
    type: 'message',
    name: 'Sam',
    text: 'Look',
    app: 'sms',
    attachments: [item],
  });
  expect(draftSummary(d)).toMatch(
    /Opens Messages addressed to Sam Taylor \(\+44 1234\) with 1 photo\. You tap Send there/,
  );
  const done = await runAction(d.id);
  expect(mockIos.shareText).toHaveBeenCalledWith('+44 1234', 'Look', [item.path]);
  expect(done.status).toBe('sent');
});

it('closing Messages without sending leaves the draft cancelled, not sent', async () => {
  mockIos.shareText.mockResolvedValue('cancelled');
  const d = await draftOf({
    type: 'message',
    name: 'Sam',
    text: 'Look',
    app: 'sms',
    attachments: [item],
  });
  const done = await runAction(d.id);
  expect(done.status).toBe('cancelled');
  expect(done.note).toMatch(/nothing was sent/);
});

it('another app goes through the share sheet and the card says the person is chosen there', async () => {
  const d = await draftOf({
    type: 'message',
    name: 'Sam',
    text: 'Look',
    app: 'whatsapp',
    attachments: [item],
  });
  expect(draftSummary(d)).toMatch(/You choose who gets it there/);
  await runAction(d.id);
  expect(mockIos.shareSheet).toHaveBeenCalledWith([item.path], 'Look');
  expect(mockIos.shareText).not.toHaveBeenCalled();
});

it('without a Messages-capable phone it falls back to the share sheet', async () => {
  mockIos.shareCapabilities.mockReturnValue({ text: false, mail: true });
  const d = await draftOf({
    type: 'message',
    name: 'Sam',
    text: 'Look',
    app: 'sms',
    attachments: [item],
  });
  expect(draftSummary(d)).toMatch(/share sheet/);
  await runAction(d.id);
  expect(mockIos.shareSheet).toHaveBeenCalled();
});

it('an email with a file opens Mail addressed, with the file attached', async () => {
  const d = await draftOf({
    type: 'email',
    name: 'Sam',
    subject: 'Bill',
    body: 'Here',
    attachments: [item],
  });
  const done = await runAction(d.id);
  expect(mockIos.shareMail).toHaveBeenCalledWith('sam@example.com', 'Bill', 'Here', [item.path]);
  expect(done.status).toBe('sent');
});

it('a plain WhatsApp text opens WhatsApp with the number and text (needs the app in the allowed schemes)', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  const d = await draftOf({ type: 'message', name: 'Sam', text: 'On my way', app: 'whatsapp' });
  await runAction(d.id);
  expect(open).toHaveBeenCalledWith('whatsapp://send?phone=441234&text=On%20my%20way');
});

it('a plain text to a number opens Messages addressed with the text', async () => {
  const d = await draftOf({ type: 'message', name: 'Sam', text: 'On my way', app: 'sms' });
  await runAction(d.id);
  expect(mockIos.shareText).toHaveBeenCalledWith('+44 1234', 'On my way', []);
});
