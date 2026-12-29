// A yes, a send or a cancel in words is for the draft or card just offered in this chat, never for
// one left open in an earlier chat (release round 52358338691, rows-safety).
import {
  answerReadBack,
  awaitingReadBack,
  beginReadBack,
  drafts,
  namesDraft,
  NO_DRAFT_HERE,
} from '@/engine/actions';
import { answerCard, continueAfter, resetContinue, waitingCard } from '@/engine/continue-request';
import { startNewChat } from '@/engine/assistant';
import { askLlm } from '@/engine/llm';
import { notices } from '@/engine/notices';
import { asksBack, noteOffer } from '@/engine/offered';
import { runTool } from '@/engine/tools';
import { sendMessage } from '@/integrations/messages';
import type { Draft } from '@/integrations/types';

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('@/integrations/contacts', () => ({
  contactNameList: async () => [],
  findContact: jest.fn(async () => null),
}));
const mockKv: Record<string, string> = {};
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv[k] ?? null,
    kvSet: (k: string, v: string) => void (mockKv[k] = v),
    getStatus: () => ({}),
    getMemory: () => ({ totalMb: 8000, availMb: 4000 }),
    addListener: () => ({ remove: () => {} }),
  },
}));
jest.mock('@/engine/llm', () => {
  const made: Record<string, unknown> = { askLlm: jest.fn(async () => ({ text: 'A' })) };
  return new Proxy(made, {
    get: (m, k: string) => (k === '__esModule' ? true : (m[k] ??= jest.fn())),
  });
});
jest.mock('@/integrations/messages', () => ({
  ...jest.requireActual('@/integrations/messages'),
  sendMessage: jest.fn(async () => ({ note: 'Sent' })),
}));

const msg = (id: string, name = 'Sam Taylor'): Draft =>
  ({
    id,
    kind: 'message',
    title: `Message to ${name}`,
    fields: { name, to: '+440000', text: 'Running late', app: 'sms' },
    integration: 'messages',
    status: 'draft',
    at: 0,
  }) as Draft;

const draftTool = (act: 'send' | 'cancel', said: string) =>
  runTool('draft', { do: act }, said, { offRecord: false }, new Date()) as Promise<{
    plan: { text: string };
  }>;

const card = (run = jest.fn(async () => true)) => {
  continueAfter({
    key: 'delete',
    text: 'Delete 1 reminder?',
    label: 'Delete',
    noRerun: true,
    byVoice: true,
    run,
  });
  return run;
};

beforeEach(() => {
  drafts.clear();
  notices.newChat();
  resetContinue();
  (sendMessage as jest.Mock).mockClear();
  (askLlm as jest.Mock).mockClear();
});

test('a draft left open in an earlier chat is not sent or cancelled by words', async () => {
  drafts.put(msg('old'));
  startNewChat();
  for (const act of ['send', 'cancel'] as const) {
    const r = await draftTool(act, 'x');
    expect(r.plan.text).toBe(NO_DRAFT_HERE);
  }
  // Nor when the words name the person.
  await draftTool('send', 'x Sam Taylor');
  expect(sendMessage).not.toHaveBeenCalled();
  expect(drafts.get('old')?.status).toBe('draft');
});

test('a read-back from before New chat is not waiting for a yes', async () => {
  drafts.put(msg('old'));
  beginReadBack('old');
  startNewChat();
  expect(awaitingReadBack()).toBeNull();
  expect(await answerReadBack('x')).toBeNull();
  expect(sendMessage).not.toHaveBeenCalled();
});

test('the draft just offered is sent by a bare yes', async () => {
  drafts.put(msg('a'));
  await draftTool('send', 'x');
  expect(sendMessage).toHaveBeenCalledTimes(1);
});

test('a card shown after the draft takes the yes; naming the draft still sends it', async () => {
  drafts.put(msg('a'));
  beginReadBack('a');
  card();
  expect(awaitingReadBack()).toBeNull();
  await draftTool('send', 'x');
  expect(sendMessage).not.toHaveBeenCalled();
  expect(waitingCard()).not.toBeNull();
  await draftTool('send', 'x sam');
  expect(sendMessage).toHaveBeenCalledTimes(1);
});

test('a question asked after the draft takes the yes', async () => {
  drafts.put(msg('a'));
  expect(asksBack('Which day? ')).toBe(true);
  expect(asksBack('何時にしますか？')).toBe(true);
  expect(asksBack('Oslo.')).toBe(false);
  noteOffer();
  await draftTool('send', 'x');
  expect(sendMessage).not.toHaveBeenCalled();
});

test('a draft offered after a card takes the yes from the card', async () => {
  const run = card();
  drafts.put(msg('a'));
  expect(waitingCard()).toBeNull();
  expect(await answerCard(true)).toBeNull();
  expect(run).not.toHaveBeenCalled();
});

test('of two drafts, a name picks its own and a bare yes only the newest', async () => {
  drafts.put(msg('a'));
  drafts.put(msg('b', 'Ola Nowak'));
  expect(drafts.meantBy('x')?.id).toBe('b');
  expect(drafts.meantBy('x Sam')?.id).toBe('a');
  drafts.cancel('b');
  // The older one is not "the thing just offered".
  expect(drafts.meantBy('x')).toBeUndefined();
  expect(namesDraft(msg('j', '田中'), '田中さんに送って')).toBe(true);
  expect(namesDraft(msg('s'), 'the same')).toBe(false);
});
