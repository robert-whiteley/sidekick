/**
 * Texts and chat notifications are one source of messages for both tools that read them (phone
 * and emulator, 15 Dec: with SMS access and real texts, a request sorted to read_messages asked
 * for notification access instead of reading the texts). Either pick reads every source it can,
 * merged and labelled; notification access is asked for only when none can be read.
 */
import { Platform } from 'react-native';

import { planIntent, planTelephony } from '../src/engine/actions';
import { setIntegrationsNative } from '../src/integrations/native';
import { describeThreads } from '../src/integrations/messages';
import { setPrefsStore } from '../src/integrations/prefs';
import { mergeMessageSources } from '../src/integrations/sms-logic';

jest.mock('../src/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../src/engine/settings', () => ({ getSettings: () => ({ actionSend: 'ask' }) }));
jest.mock('../src/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('../src/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('../src/integrations/contacts', () => ({
  contactNameList: async () => ['Ines Moreau'],
  findContact: async (n: string) =>
    /ines/i.test(n) ? { name: 'Ines Moreau', phones: ['+33612345678'], emails: [] } : null,
}));

const now = new Date(2026, 11, 15, 18, 0);
const sms = [
  {
    address: '+33612345678',
    name: 'Ines Moreau',
    body: 'Le train a du retard',
    at: now.getTime() - 3_600_000,
    sent: false,
    read: false,
  },
];
const chat = {
  key: 'k9',
  pkg: 'org.thoughtcrime.securesms',
  app: 'Signal',
  conversation: 'Ines Moreau',
  sender: 'Ines Moreau',
  text: 'On se voit à 8 ?',
  at: now.getTime() - 60_000,
  canReply: true,
};
const status = { declared: true, assistant: true, readSms: true, sendSms: false, callLog: false };
const native = {
  isInstalled: () => true,
  notificationAccess: jest.fn(() => true),
  openNotificationAccess: jest.fn(),
  messageThreads: jest.fn(() => JSON.stringify([chat])),
  telephonyStatus: jest.fn(() => JSON.stringify(status)),
  readSms: jest.fn(() => JSON.stringify(sms)),
};

const os = Platform.OS;
beforeAll(() => {
  Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
});
afterAll(() => {
  Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
});
beforeEach(() => {
  jest.clearAllMocks();
  const m = new Map<string, string>();
  setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
  setIntegrationsNative(native as never);
  native.telephonyStatus.mockImplementation(() => JSON.stringify(status));
  native.notificationAccess.mockImplementation(() => true);
});

const textsAsk = { type: 'texts' as const, name: null, last: false, unread: false, range: null };
const replyText = (r: unknown) => (r as { text: string }).text;

describe('mergeMessageSources', () => {
  const found = (text: string) => ({ text, found: true });
  const none = (text: string) => ({ text, found: false });
  test("the tool's own source alone reads as before; the other one is labelled", () => {
    expect(mergeMessageSources('texts', found('a'), null)).toBe('a');
    expect(mergeMessageSources('chats', null, found('b'))).toBe('b');
    expect(mergeMessageSources('chats', found('a'), null)).toBe('Texts (SMS):\na');
    expect(mergeMessageSources('texts', null, found('b'))).toMatch(/^Chat notifications.*:\nb$/);
  });
  test('both found: both labelled; an empty one goes when the other found some', () => {
    const both = mergeMessageSources('texts', found('a'), found('b'))!;
    expect(both).toMatch(/^Texts \(SMS\):\na\nChat notifications.*:\nb$/);
    expect(mergeMessageSources('chats', found('a'), none('nothing'))).toBe('Texts (SMS):\na');
    expect(mergeMessageSources('texts', none('x'), none('y'))).toMatch(/x[\s\S]*y/);
  });
  test('no source at all: null (the caller says what access is needed)', () => {
    expect(mergeMessageSources('texts', null, null)).toBeNull();
  });
});

describe('read_messages and texts read the same sources', () => {
  test('read_messages with SMS access and no notification access reads the texts', async () => {
    native.notificationAccess.mockImplementation(() => false);
    const r = replyText(await planIntent({ type: 'readMessages', name: null }, now));
    expect(r).toContain('Le train a du retard');
    expect(r).toMatch(/^Texts \(SMS\):/);
    expect(r).not.toMatch(/notification access/);
  });

  test('read_messages with both: chats and texts, each labelled', async () => {
    const r = replyText(await planIntent({ type: 'readMessages', name: 'Ines' }, now));
    expect(r).toContain('On se voit à 8');
    expect(r).toContain('Le train a du retard');
    expect(r).toMatch(/Texts \(SMS\):/);
    expect(r).toMatch(/Chat notifications/);
  });

  test('texts with notification access adds the chat notifications, labelled', async () => {
    const r = replyText(await planTelephony(textsAsk, now));
    expect(r).toMatch(/^Texts \(SMS\):\n.*Le train a du retard/);
    expect(r).toMatch(/Chat notifications.*:\n.*Signal/);
    expect(native.readSms).toHaveBeenCalled();
  });

  test("the SMS app's own notification of a text read is not read twice", async () => {
    native.messageThreads.mockImplementationOnce(() =>
      JSON.stringify([{ ...chat, app: 'Messages', text: 'Le train a du  retard' }]),
    );
    const r = replyText(await planTelephony(textsAsk, now));
    expect(r.match(/Le train a du retard/g)).toHaveLength(1);
    expect(r).not.toMatch(/Chat notifications/);
  });

  test('neither source: read_messages asks for notification access', async () => {
    native.notificationAccess.mockImplementation(() => false);
    native.telephonyStatus.mockImplementation(() =>
      JSON.stringify({ ...status, assistant: false, readSms: false }),
    );
    const r = replyText(await planIntent({ type: 'readMessages', name: null }, now));
    expect(r).toMatch(/notification access/);
    expect(native.readSms).not.toHaveBeenCalled();
  });
});

describe('a text the phone hides', () => {
  const hidden = (app: string, key: string) => ({
    ...chat,
    key,
    app,
    conversation: '',
    sender: '',
    text: 'Sensitive notification content hidden',
    hidden: true,
  });

  it('is never listed as a text, and is said once', () => {
    const text = describeThreads([hidden('Messages', 'a'), chat, hidden('Messages', 'b')], null);
    expect(text).toContain('On se voit');
    expect(text).not.toContain('Sensitive');
    expect(text.match(/Your phone hides/g)).toHaveLength(1);
  });

  it('is said when it is all there is, whoever was asked about', () => {
    for (const name of [null, 'Ines Moreau'])
      expect(describeThreads([hidden('Messages', 'a')], name)).toBe(
        'Your phone hides what some notifications say from me (Messages). Open the app to read them.',
      );
  });
});
