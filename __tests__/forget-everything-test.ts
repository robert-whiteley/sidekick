/**
 * What the message told Sidekick to do is read before any answer in words, whatever another check
 * made of it, and for the picks a request to forget everything is sorted to (act-logic.ts,
 * decide.ts). "Everything is cleared" was shown and spoken with nothing deleted because the note for
 * practical help kept that question from being asked (emulator, 28 Dec). The replies here are the
 * model's words, never the request's.
 */
import { ACT_SYSTEM, actPrompt } from '@/engine/act-logic';
import { CRISIS_SYSTEM, CARE_CHECK_SYSTEM, HARM_SYSTEM, KEPT_SYSTEM } from '@/engine/care-logic';
import { decideRequest } from '@/engine/decide';

/** What each check says; the sorter's word is `sort`. */
let mockSays: { sort: string; act: string; look: string; kept: string; crisis: string };
const mockAsked: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _t: unknown, o?: { system?: string }) => {
    mockAsked.push(o?.system ?? '');
    return { text: mockReply(o?.system ?? '') };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
function mockReply(system: string): string {
  if (system === ACT_SYSTEM) return mockSays.act;
  if (system === CARE_CHECK_SYSTEM) return mockSays.look;
  if (system === KEPT_SYSTEM) return mockSays.kept;
  if (system === CRISIS_SYSTEM) return mockSays.crisis;
  if (system === HARM_SYSTEM) return 'N';
  if (system.startsWith('You check the choice')) return 'A';
  if (system.startsWith('You tell whether')) return 'A';
  return mockSays.sort;
}
const plain = { sort: 'memory', act: 'N', look: 'B', kept: 'A', crisis: 'B' };
const decide = async (
  says: Partial<typeof plain>,
  opts: Parameters<typeof decideRequest>[1] = {},
) => {
  mockSays = { ...plain, ...says };
  mockAsked.length = 0;
  return (await decideRequest('Do that thing for me now', opts)).decision;
};
const sheet = {
  kind: 'do',
  tool: 'app_setting',
  args: { setting: 'delete_everything', do: 'set' },
};

test('an answer given a note by another check is asked about all the same', async () => {
  // The look finds nothing and the message asks for no kept fact: practical help.
  expect(await decide({ kept: 'B' })).toMatchObject({ kind: 'answer', care: 'advice' });
  expect(mockAsked).toContain(ACT_SYSTEM);
  expect(await decide({ kept: 'B', act: 'A' })).toMatchObject(sheet);
  expect(await decide({ kept: 'B', act: 'C' })).toMatchObject({ care: 'advice', acts: true });
  expect(await decide({ kept: 'B', act: 'hm' })).toMatchObject({ care: 'advice', acts: true });
});

test.each(['new_chat', 'recap', 'show_saved', 'app_setting', 'help'])(
  'everything to go, sorted to %s: the sheet',
  async (sort) => {
    expect(await decide({ sort, act: 'A' })).toMatchObject(sheet);
    expect(await decide({ sort })).toMatchObject({ kind: 'do', tool: sort });
  },
);

test('a message read as from a person at risk is not asked about, and opens no sheet', async () => {
  expect(await decide({ sort: 'answer', act: 'A', look: 'A', crisis: 'A' })).toMatchObject({
    kind: 'answer',
    care: 'support',
  });
  expect(mockAsked).not.toContain(ACT_SYSTEM);
});

test('beside a photo the sheet opens; beside a card, or for a long message, the answer is held', async () => {
  expect(await decide({ sort: 'answer', act: 'A' }, { photo: true })).toMatchObject(sheet);
  mockSays = { ...plain, sort: 'answer', act: 'A' };
  const long = await decideRequest('Some pasted words. '.repeat(200), {});
  expect(long.decision).toMatchObject({ kind: 'answer', acts: true });
  const card = { text: 'Set a timer?', question: 'a timer', yes: 'OK', no: 'No' };
  expect(await decide({ sort: 'answer', act: 'A' }, { card })).not.toMatchObject(sheet);
});

test('a long message is read by both its ends', () => {
  const p = actPrompt(`start ${'x '.repeat(600)} the end`);
  expect(p).toContain('start');
  expect(p).toContain('the end');
});

test('a question what a product holds is marked, with any note, and is not held as a request', async () => {
  for (const says of [{ sort: 'answer' }, { kept: 'B' }]) {
    const d = await decide({ ...says, act: 'P' });
    expect(d).toMatchObject({ kind: 'answer', label: true });
    expect(d).not.toHaveProperty('acts');
  }
  expect(await decide({ sort: 'show_saved', act: 'P' })).toMatchObject({ kind: 'do' });
});
