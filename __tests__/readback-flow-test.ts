import {
  answerReadBack,
  AUTO_SEND_MS,
  awaitingReadBack,
  beginReadBack,
  changeOpenDraft,
  drafts,
  flushOutbox,
  LEFT_WAITING,
  readBackDone,
  runAction,
} from '@/engine/actions';
import { READ_BACK_REPLY_MS } from '@/engine/readback-logic';
import { askLlm } from '@/engine/llm';
import { findContact } from '@/integrations/contacts';
import { sendMessage } from '@/integrations/messages';
import type { Draft } from '@/integrations/types';
import * as outbox from '@/memory/outbox';

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('@/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('@/integrations/contacts', () => ({
  contactNameList: async () => [],
  findContact: jest.fn(async () => null),
}));
jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/integrations/native', () => ({
  integrationsNative: () => null,
  messageThreads: () => [],
  nowPlaying: () => null,
}));
jest.mock('@/integrations/messages', () => ({
  ...jest.requireActual('@/integrations/messages'),
  sendMessage: jest.fn(async () => ({ note: 'Sent' })),
}));
const rows: { id: string; draft: string; tries: number }[] = [];
jest.mock('@/memory/outbox', () => ({
  enqueue: jest.fn(async (id: string, draft: string) => {
    rows.push({ id, draft, tries: 0 });
  }),
  pending: jest.fn(async () => [...rows]),
  remove: jest.fn(async (id: string) => {
    const i = rows.findIndex((r) => r.id === id);
    if (i >= 0) rows.splice(i, 1);
  }),
  noteFailure: jest.fn(async () => {}),
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ actionSend: 'countdown' }) }));

const msg = (id: string, extra: Partial<Draft> = {}): Draft =>
  ({
    id,
    kind: 'message',
    title: 'Message to Sam',
    fields: { name: 'Sam', to: '+440000', text: 'Running late', app: 'sms' },
    integration: 'messages',
    status: 'draft',
    at: 0,
    ...extra,
  }) as Draft;

beforeEach(() => {
  jest.useFakeTimers();
  drafts.clear();
  rows.length = 0;
  (sendMessage as jest.Mock).mockClear();
  (askLlm as jest.Mock).mockReset();
});
afterEach(() => jest.useRealTimers());

/** The model's reading of the spoken answer (confirmPrompt's JSON). */
const modelSays = (o: object) =>
  (askLlm as jest.Mock).mockResolvedValueOnce({ text: JSON.stringify(o) });

/** The second reading before a send that was said (SEND_NOW_SYSTEM). */
const modelLetter = (text: string) => (askLlm as jest.Mock).mockResolvedValueOnce({ text });

test('a yes the second reading does not share, or cannot read, is never sent', async () => {
  drafts.put(msg('s'));
  for (const letter of ['B', 'C', '', 'A or B']) {
    beginReadBack('s');
    modelSays({ answer: 'yes' });
    modelLetter(letter);
    expect(await answerReadBack(`x${letter}`)).toMatchObject({ kind: 'reply', text: LEFT_WAITING });
  }
  modelSays({ answer: 'yes' });
  (askLlm as jest.Mock).mockRejectedValueOnce(new Error('busy'));
  expect(await answerReadBack('x')).toMatchObject({ kind: 'reply', text: LEFT_WAITING });
  expect(drafts.get('s')?.status).toBe('draft');
  expect(sendMessage).not.toHaveBeenCalled();
});

test('a refusal read as new words for the draft is not written into it', async () => {
  drafts.put(msg('r'));
  for (const read of [
    { answer: 'replace', text: 'ne l’envoie pas' },
    { answer: 'append', text: 'niet versturen' },
    { answer: 'to', text: 'nessuno' },
  ]) {
    beginReadBack('r');
    modelSays(read);
    modelLetter('B');
    expect(await answerReadBack(read.text)).toMatchObject({ kind: 'reply', text: LEFT_WAITING });
  }
  expect(drafts.get('r')).toMatchObject({ status: 'draft', fields: msg('r').fields });
});

test('read-back: staying quiet never sends; only a yes or a tap does', async () => {
  drafts.put(msg('a'));
  expect(beginReadBack('a')).toBe('Text to Sam: Running late. Send it?');
  expect(awaitingReadBack()).toBe('a');
  await jest.advanceTimersByTimeAsync(3000); // still speaking: nothing sent
  expect(drafts.get('a')?.status).toBe('draft');
  readBackDone('a');
  await jest.advanceTimersByTimeAsync(READ_BACK_REPLY_MS + AUTO_SEND_MS + 1000);
  expect(drafts.get('a')?.status).toBe('draft');
  expect(sendMessage).not.toHaveBeenCalled();
});

test('voice answers: the model reads yes, no and changes in any wording', async () => {
  drafts.put(msg('y'));
  beginReadBack('y');
  modelSays({ answer: 'yes' });
  modelLetter('A');
  expect(await answerReadBack('yeah go on')).toEqual({ kind: 'reply', text: 'Sent' });
  expect(drafts.get('y')?.status).toBe('sent');

  drafts.put(msg('n'));
  beginReadBack('n');
  modelSays({ answer: 'no' });
  expect(await answerReadBack('nah leave it')).toEqual({ kind: 'reply', text: 'Cancelled.' });
  expect(drafts.get('n')?.status).toBe('cancelled');

  drafts.put(msg('c'));
  beginReadBack('c');
  modelSays({ answer: 'replace', text: 'on my way' });
  modelLetter('C');
  const r = await answerReadBack('make it on my way instead');
  expect(r).toMatchObject({ kind: 'reply', readBackId: 'c' });
  expect(drafts.get('c')).toMatchObject({ status: 'draft' });
  expect((drafts.get('c')?.fields as { text: string }).text.toLowerCase()).toBe('on my way');
});

test('not an answer, or a model failure: nothing is sent', async () => {
  drafts.put(msg('o'));
  beginReadBack('o');
  modelSays({ answer: 'other' });
  expect(await answerReadBack('what time is it?')).toBeNull();
  (askLlm as jest.Mock).mockRejectedValueOnce(new Error('busy'));
  expect(await answerReadBack('yes')).toBeNull();
  expect(drafts.get('o')?.status).toBe('draft');
  expect(sendMessage).not.toHaveBeenCalled();
});

test('no read-back pending: "yes" is not taken as an answer', async () => {
  drafts.put(msg('z'));
  expect(awaitingReadBack()).toBeNull();
  modelSays({ answer: 'yes' });
  expect(await answerReadBack('yes')).toBeNull();
  expect(askLlm).not.toHaveBeenCalled();
  expect(drafts.get('z')?.status).toBe('draft');
});

test('scheduled send: queued until its time, then sent; cancel removes it', async () => {
  const now = Date.now();
  drafts.put(msg('s', { scheduledAt: now + 60 * 60_000 }));
  const d = await runAction('s');
  expect(d.status).toBe('queued');
  expect(d.note).toMatch(/^Sends /);
  expect(outbox.enqueue).toHaveBeenCalled();
  expect(await flushOutbox({ scheduledOnly: true, now: now + 30 * 60_000 })).toBe(0);
  expect(sendMessage).not.toHaveBeenCalled();
  expect(await flushOutbox({ scheduledOnly: true, now: now + 61 * 60_000 })).toBe(1);
  expect(drafts.get('s')?.status).toBe('sent');
  expect(rows).toHaveLength(0);

  drafts.put(msg('x', { scheduledAt: now + 60 * 60_000 }));
  await runAction('x');
  drafts.cancel('x');
  await flushOutbox({ scheduledOnly: true, now: now + 61 * 60_000 });
  expect(sendMessage).toHaveBeenCalledTimes(1);
  expect(drafts.get('x')?.status).toBe('cancelled');
});

// Pixel 5, d00fc85: "Sam Lee." after a call card said "I can't change that one by voice".
test('a spoken name changes who a call, text or email goes to', async () => {
  (findContact as jest.Mock).mockResolvedValueOnce({
    name: 'Sam Lee',
    phones: ['+441111'],
    emails: ['sam@lee.example'],
  });
  drafts.put({
    id: 'k',
    kind: 'call',
    title: 'Call Sam Brown',
    fields: { name: 'Sam Brown', to: '+442222' },
    integration: 'calls',
    status: 'draft',
    at: 0,
  } as Draft);
  beginReadBack('k');
  modelSays({ answer: 'to', text: 'Sam Lee' });
  const r = await answerReadBack('Sam Lee.');
  expect(r).toMatchObject({ kind: 'reply', text: 'Call Sam Lee?', readBackId: 'k' });
  expect(drafts.get('k')?.fields).toMatchObject({ name: 'Sam Lee', to: '+441111' });

  (findContact as jest.Mock).mockResolvedValueOnce(null);
  modelSays({ answer: 'to', text: 'Nobody' });
  expect(await answerReadBack('Nobody')).toEqual({
    kind: 'reply',
    text: "I can't find Nobody in your contacts.",
  });
  expect(drafts.get('k')?.fields).toMatchObject({ name: 'Sam Lee' });
});

const mail = (id: string): Draft =>
  ({
    id,
    kind: 'email',
    title: 'Email to Sam',
    fields: { name: 'Sam', to: 'sam@example.org', subject: 'Notes', body: 'Here they are.' },
    integration: 'email',
    status: 'draft',
    at: 0,
  }) as Draft;

const event = (id: string, start: number): Draft =>
  ({
    id,
    kind: 'event',
    title: 'Add Test review',
    fields: { title: 'Test review', start, end: start + 30 * 60_000, allDay: false, location: '' },
    integration: 'calendar',
    status: 'draft',
    at: 0,
  }) as Draft;

test('a read-back answer changes the subject, the time and the place', async () => {
  jest.setSystemTime(new Date(2026, 11, 21, 10, 0));
  drafts.put(mail('m'));
  beginReadBack('m');
  modelSays({ answer: 'change', subject: 'Test invoice' });
  const r = await answerReadBack('make the subject test invoice');
  expect(r).toMatchObject({ kind: 'reply', readBackId: 'm' });
  expect(r && 'text' in r ? r.text : '').toContain('subject Test invoice');
  expect(drafts.get('m')?.fields).toMatchObject({
    subject: 'Test invoice',
    body: 'Here they are.',
  });

  // Friday 25 Dec, 14:00 for 30 minutes: "4pm" keeps the day and the length.
  drafts.put(event('e', new Date(2026, 11, 25, 14, 0).getTime()));
  beginReadBack('e');
  modelSays({ answer: 'change', time: '4pm', place: 'Room 2' });
  await answerReadBack('make it 4pm in room 2');
  expect(drafts.get('e')?.fields).toMatchObject({
    start: new Date(2026, 11, 25, 16, 0).getTime(),
    end: new Date(2026, 11, 25, 16, 30).getTime(),
    location: 'Room 2',
  });
});

test('the draft tool changes the waiting draft: person, time; never what it cannot have', async () => {
  const now = new Date(2026, 11, 21, 10, 0);
  (findContact as jest.Mock).mockResolvedValueOnce({
    name: 'Test Person',
    phones: ['+440001'],
    emails: ['test@example.org'],
  });
  drafts.put(msg('t'));
  const r = await changeOpenDraft({ to: 'Test Person', time: '6pm' }, now);
  expect(r).toMatchObject({ kind: 'reply' });
  expect(drafts.get('t')).toMatchObject({
    status: 'draft',
    scheduledAt: new Date(2026, 11, 21, 18, 0).getTime(),
    fields: { name: 'Test Person', to: '+440001' },
  });
  expect(await changeOpenDraft({ subject: 'Hello' }, now)).toEqual({
    kind: 'reply',
    text: 'Only an email has a subject.',
  });
  expect(await changeOpenDraft({ time: 'whenever' }, now)).toMatchObject({
    text: expect.stringMatching(/^I couldn’t read that time/),
  });
  // Its own person named again is no change: a send goes ahead as it is, a change says so.
  const same = { name: 'Test Person', phones: ['+440001'], emails: [] };
  (findContact as jest.Mock).mockResolvedValueOnce(same).mockResolvedValueOnce(same);
  expect(await changeOpenDraft({ to: 'Test Person' }, now, true)).toBeNull();
  expect(await changeOpenDraft({ to: 'Test Person' }, now)).toEqual({
    kind: 'reply',
    text: 'The draft already says that.',
  });
  drafts.cancel('t');
  expect(await changeOpenDraft({ time: '6pm' }, now)).toEqual({
    kind: 'reply',
    text: 'There is no draft waiting to change.',
  });
  expect(sendMessage).not.toHaveBeenCalled();
});
