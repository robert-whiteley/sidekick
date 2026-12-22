/**
 * What is going on in the app (a text read aloud, a draft, an unnamed voice, captions, a mailbox)
 * is never told to the sorter; the message is read against it after the pick (situation-logic.ts).
 */
import { tokensOf } from '@/engine/conversation';
import { CHECK_PROMPTS, decideRequest } from '@/engine/decide';
import { DECIDE_TOOLS, DELETE_SYSTEM, sortBudgetTokens, sorterSystem } from '@/engine/decide-logic';
import {
  parseSituation,
  SITUATION_SYSTEM,
  situationPrompt,
  type Situation,
} from '@/engine/situation-logic';

const mock = { sorter: 'timer', letter: 'other', kind: 'I', next: '' };
const mockSeen: { system: string; prompt: string }[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (prompt: string, _i: unknown, _t: unknown, o?: { system?: string }) => {
    const system = o?.system ?? '';
    mockSeen.push({ system, prompt });
    if (system.startsWith('You sort requests'))
      return { text: mock.next && prompt.includes('Not possible: ') ? mock.next : mock.sorter };
    if (system.startsWith('You do not answer requests. You only say what kind'))
      return { text: mock.kind };
    if (system.includes('Say which line the message is about')) return { text: mock.letter };
    if (system.startsWith('You tell whether') || system.startsWith('You check the choice'))
      return { text: 'A' };
    return { text: 'B' };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Opts = NonNullable<Parameters<typeof decideRequest>[1]>;
const DRAFT = 'Text to Ada: Lunch is off. Send it?';
const STATES: Record<Exclude<Situation, 'recent'>, Opts> = {
  mailbox: { mail: true },
  reading: { device: { reading: true } },
  name_voice: { device: { voices: true } },
  draft: { draftOpen: true, draft: DRAFT },
  captions: { device: { captions: 'Context, not the request: live captions were just open.\n' } },
};
const ALL: Opts = {
  mail: true,
  draftOpen: true,
  draft: DRAFT,
  smartHome: true,
  device: { reading: true, voices: true, captions: 'Context: live captions.\n' },
};
const WORDS: Record<keyof typeof STATES, string> = {
  mailbox: 'email',
  reading: 'reading',
  name_voice: 'voice',
  draft: 'draft',
  captions: 'captions',
};
const checks = () => mockSeen.filter((s) => s.system === SITUATION_SYSTEM);
const sorts = () => mockSeen.filter((s) => s.system.startsWith('You sort requests'));

beforeEach(() => {
  mockSeen.length = 0;
  Object.assign(mock, { sorter: 'answer', letter: 'other', kind: 'I', next: '' });
});

test('the sorter reads the bare request whatever is going on', async () => {
  await decideRequest('how tall is a giraffe?', {});
  const bare = sorts()[0].prompt;
  for (const opts of Object.values(STATES)) {
    mockSeen.length = 0;
    await decideRequest('how tall is a giraffe?', opts);
    expect(sorts()[0].prompt).toBe(bare);
  }
});

test.each(Object.keys(STATES) as (keyof typeof STATES)[])(
  'a message about %s goes there, and any other keeps its pick',
  async (s) => {
    mock.letter = WORDS[s];
    const yes = await decideRequest('x', STATES[s]);
    expect(yes.decision).toMatchObject(
      s === 'captions' ? { kind: 'answer', memory: true } : { kind: 'do', tool: s },
    );
    for (const letter of ['other', '', 'Maybe', s === 'draft' ? 'email' : 'draft']) {
      mock.letter = letter;
      mock.sorter = s === 'captions' ? 'recap' : 'missed';
      const no = await decideRequest('x', STATES[s]);
      expect(no.decision).toMatchObject({ kind: 'do', tool: mock.sorter });
    }
  },
);

test('the things from a while ago are told to the sorter only for a message that points back', async () => {
  const recent = 'Recent in this chat, newest first:\n1. photo found, 20 min ago\n';
  await decideRequest('x', { recent });
  expect(sorts()).toHaveLength(1);
  expect(sorts()[0].prompt).not.toContain('photo found');
  expect(checks()[0].prompt).toContain('photo found');
  mockSeen.length = 0;
  mock.letter = 'earlier';
  await decideRequest('x', { recent });
  expect(sorts()).toHaveLength(2);
  expect(sorts()[1].prompt).toContain('photo found');
  // With an exchange before it, the reply pass has said it: no check for the list.
  mockSeen.length = 0;
  await decideRequest('x', { recent, previous: { q: 'a', a: 'b' } });
  expect(checks()).toHaveLength(0);
});

test('"delete that" about a recent thing never offers to delete what Sidekick saved', async () => {
  const opts: Opts = {
    recent: 'Recent in this chat, newest first:\n1. photo found, 20 min ago\n',
    device: { found: true },
  };
  Object.assign(mock, { sorter: 'delete_event', letter: 'earlier' });
  // A kind with a tool of its own goes there, read with the things in the chat.
  mock.kind = 'D';
  expect((await decideRequest('x', opts)).decision).toMatchObject({ tool: 'note' });
  expect(mockSeen.find((s) => s.system === DELETE_SYSTEM)?.prompt).toContain('photo found');
  // Any other, or "what you saved": the sorter names another tool.
  for (const kind of ['I', 'G']) {
    Object.assign(mock, { kind, next: 'file_action' });
    expect((await decideRequest('x', opts)).decision).toMatchObject({ tool: 'file_action' });
    mock.next = 'app_setting';
    expect((await decideRequest('x', opts)).decision).toMatchObject({ tool: 'delete_event' });
  }
  // Without pointing back it still means what Sidekick saved.
  Object.assign(mock, { letter: 'other', kind: 'G' });
  expect((await decideRequest('x', opts)).decision).toMatchObject({ tool: 'app_setting' });
});

test('one check whatever number is there, and none with nothing there', async () => {
  await decideRequest('x', ALL);
  expect(checks()).toHaveLength(1);
  expect(checks()[0].prompt).toContain(DRAFT);
  mockSeen.length = 0;
  await decideRequest('x', {});
  expect(checks()).toHaveLength(0);
});

test('a mailbox, connected for good, costs nothing after a pick that has no part in mail', async () => {
  mock.sorter = 'timer';
  await decideRequest('x', STATES.mailbox);
  expect(checks()).toHaveLength(0);
  mock.sorter = 'missed';
  await decideRequest('x', STATES.mailbox);
  expect(checks()).toHaveLength(1);
});

test('its yes is the check of the pick: no other one is asked', async () => {
  mock.sorter = 'missed';
  mock.letter = 'email';
  await decideRequest('x', STATES.mailbox);
  expect(mockSeen).toHaveLength(2);
});

test('a request that is not about the waiting draft is checked as if none waited', async () => {
  mock.sorter = 'timer';
  await decideRequest('x', {});
  const without = mockSeen.length;
  mockSeen.length = 0;
  await decideRequest('x', STATES.draft);
  expect(mockSeen).toHaveLength(without + 1);
});

test('only a word that was offered counts', () => {
  expect(parseSituation(' Email.', ['mailbox', 'draft'])).toBe('mailbox');
  expect(parseSituation('draft', ['mailbox'])).toBeNull();
  expect(parseSituation('drafting', ['draft'])).toBeNull();
  // Another word of just one of the lines there names it too; one of two lines names neither.
  expect(parseSituation('inbox', ['mailbox', 'draft'])).toBe('mailbox');
  expect(parseSituation('inbox', ['draft'])).toBeNull();
  expect(parseSituation('message', ['mailbox', 'draft'])).toBeNull();
  expect(situationPrompt('q', ['reading'])).not.toContain('email:');
  // Its prompt is read in ahead, never in front of an answer (llm.ts setKeptPromptsSource).
  expect(CHECK_PROMPTS).toContain(SITUATION_SYSTEM);
});

test('no state of the app can make a request too long to sort', async () => {
  const long = 'a long message that goes on '.repeat(200);
  const before = { q: 'q'.repeat(900), a: 'a'.repeat(2000) };
  const everything: Opts = {
    ...ALL,
    previous: before,
    recent: 'Recent in this chat, newest first:\n' + '1. a thing\n'.repeat(60),
    device: {
      ...ALL.device,
      found: true,
      answer: true,
      screen: true,
      cameraOn: true,
      view: 'v'.repeat(1500),
    },
    heard: { line: long, voice: 'unsure', reply: true },
  };
  for (const opts of [
    everything,
    { ...everything, photo: true },
    { ...everything, file: true },
    { ...everything, heard: undefined },
    { ...everything, heard: undefined, photo: true },
  ]) {
    mockSeen.length = 0;
    // A tool that can't act now makes the sorter's longest prompt: asked again with it named.
    mock.sorter = DECIDE_TOOLS.reduce((a, t) => (t.name.length > a.length ? t.name : a), '');
    await decideRequest(long, opts);
    expect(sorts().length).toBeGreaterThan(0);
    for (const s of sorts())
      expect(tokensOf(s.prompt.length)).toBeLessThanOrEqual(
        sortBudgetTokens(sorterSystem(true).length),
      );
  }
});
