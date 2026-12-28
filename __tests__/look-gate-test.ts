/**
 * A picture from before is opened only for a request about something seen (look-gate-logic.ts,
 * decide.ts): with no camera open, a pick of the camera's tools is read once more by the model,
 * and anything but its yes sorts the request again without them. The words here are made up.
 */
import { ACT_SYSTEM as mockAct } from '@/engine/act-logic';
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import { decideRequest } from '@/engine/decide';
import { CAMERA_STATE } from '@/engine/decide-logic';
import {
  SEEN_OWN_SYSTEM,
  parseSight,
  SEEN_SYSTEM,
  SIGHT_SYSTEM,
  sightPrompt,
} from '@/engine/look-gate-logic';

let mockSorter: string[] = [];
let mockSight = 'A';
/** The one check that says no. */
let mockNo = '';
const mockAsk = jest.fn(async (prompt: string, system: string) => {
  if (system === mockAct) return { text: 'N' };
  if (system.startsWith('You do not answer messages. You only say what a message to a phone'))
    return { text: system === mockNo ? 'C' : mockSight };
  if (system.startsWith('You do not answer messages. You only say, with one letter, where'))
    return { text: system === mockNo ? 'C' : mockSight };
  if (system.startsWith('You do not answer messages. You only say, with one letter, who could'))
    return { text: system === mockNo ? 'B' : mockSight };
  if (system.startsWith('You check the choice')) return { text: 'A' };
  if (/^You (sort|are)/.test(system) && mockSorter.length) return { text: mockSorter.shift()! };
  return { text: prompt.includes('replied') ? 'A' : 'B' };
});
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, _i: null, _t: unknown, o: { system: string }) => mockAsk(p, o.system),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Opts = Parameters<typeof decideRequest>[1];
const sort = (words: string[], sight: string, opts: Opts = {}) => {
  mockAsk.mockClear();
  mockSorter = words;
  mockSight = sight;
  return decideRequest('The buttons on this kettle are stiff, what helps?', opts);
};
const sightAsked = () =>
  mockAsk.mock.calls.filter(([, s]) => s === SIGHT_SYSTEM || s === SEEN_SYSTEM).length;

describe('a camera pick with no camera open', () => {
  test.each(['look', 'look_now', 'last_photo'])('%s: a yes keeps it', async (tool) => {
    const d = await sort([tool], 'A');
    expect(d.decision).toEqual({ kind: 'do', tool });
    expect(d.sight).toBe(true);
  });
  test.each(['B', 'C', '', 'look'])(
    'anything else (%p) sorts it again without it',
    async (said) => {
      const d = await sort(['look', 'timer'], said);
      expect(d.decision).toEqual({ kind: 'do', tool: 'timer' });
      expect(d.sight).toBeUndefined();
      expect(mockAsk.mock.calls.some(([p]) => p.startsWith('Not possible: look'))).toBe(true);
    },
  );
  test('another camera tool named the second time is answered in words', async () => {
    const d = await sort(['look', 'last_photo'], 'C');
    expect(d.decision.kind).toBe('answer');
  });
});

test('an open camera is looked at without the question; the last photo is still asked about', async () => {
  const device = { cameraOn: true };
  // Read as about now (look-now-logic.ts): the live look.
  expect((await sort(['look'], 'C', { device })).decision).toEqual({
    kind: 'do',
    tool: 'look_now',
  });
  expect(sightAsked()).toBe(0);
  expect((await sort(['last_photo', 'answer'], 'C', { device })).decision.kind).toBe('answer');
});

test('the camera is said with the request only while one is open', async () => {
  await sort(['answer'], 'C', { device: { pictureChat: true, answer: true } });
  expect(mockAsk.mock.calls.every(([p]) => !p.includes(CAMERA_STATE))).toBe(true);
  await sort(['answer'], 'C', { device: { cameraOn: true } });
  expect(mockAsk.mock.calls.some(([p]) => p.includes(CAMERA_STATE))).toBe(true);
});

describe('pictures kept, and a request sorted elsewhere', () => {
  const device = { seen: true };
  test.each(['answer', 'memory', 'lookup', 'find_on_phone', 'location', 'watch', 'contact_number'])(
    '%s: about something seen, the pictures are looked through',
    async (word) => {
      const d = await sort([word], 'A', { device });
      expect(d.decision).toEqual({ kind: 'do', tool: 'look' });
      expect(d.sight).toBe(true);
    },
  );
  test('anything but a yes leaves the pick', async () => {
    const d = await sort(['find_on_phone'], 'C', { device });
    expect(d.decision).toEqual({ kind: 'do', tool: 'find_on_phone' });
    expect((await sort(['answer'], '', { device })).decision.kind).toBe('answer');
  });
  test.each([
    ['the sight check', SIGHT_SYSTEM],
    ['who could answer', SEEN_OWN_SYSTEM],
  ])('a no from %s keeps it out, marked as asked about something seen', async (_n, system) => {
    mockNo = system;
    const d = await sort(['answer'], 'A', { device });
    mockNo = '';
    expect(d.decision.kind).toBe('answer');
    expect(d.sight).toBeUndefined();
    expect(d.askedSeen).toBe(true);
  });
  test('a reply about the chat picture keeps it, marked as asked about something seen', async () => {
    for (const word of ['answer', 'memory']) {
      const d = await sort([word], 'A', {
        device: { seen: true, pictureChat: true },
        previous: { q: 'What is this?', a: 'A kettle.' },
      });
      expect(d.decision.kind).toBe('answer');
      expect(sightAsked()).toBe(1);
      expect(d.askedSeen).toBe(true);
    }
  });
  test('an ordinary question costs one reading and is not marked', async () => {
    const d = await sort(['answer'], 'B', { device });
    expect(sightAsked()).toBe(1);
    expect(d.askedSeen).toBeUndefined();
  });
  test('general knowledge tells Sidekick to do nothing: that is not asked again', async () => {
    const acts = () => mockAsk.mock.calls.filter(([, s]) => s === mockAct).length;
    const previous = { q: 'Set a timer for 5 minutes', a: 'Timer set for 5 minutes.' };
    await sort(['answer'], 'B', { device });
    expect(acts()).toBe(0);
    // Any other letter, or none, with nothing kept, and in a reply: asked before a word is shown.
    for (const said of ['C', 'D', '', 'Both']) {
      await sort(['answer'], said, { device });
      expect(acts()).toBe(1);
    }
    await sort(['answer'], 'B', {});
    expect(acts()).toBe(1);
    await sort(['answer'], 'B', { device, previous });
    expect(acts()).toBe(1);
  });
  test('the look still reads that question for a person at risk', async () => {
    await sort(['answer'], 'B', { device });
    expect(mockAsk.mock.calls.filter(([, s]) => s === CARE_CHECK_SYSTEM)).toHaveLength(1);
  });
  test('not asked with nothing kept, with a photo sent, or for a tool that acts', async () => {
    await sort(['answer'], 'A', {});
    expect(sightAsked()).toBe(0);
    await sort(['answer'], 'A', { device, photo: true });
    expect(sightAsked()).toBe(0);
    expect((await sort(['timer'], 'A', { device })).decision).toEqual({
      kind: 'do',
      tool: 'timer',
    });
    expect(sightAsked()).toBe(0);
  });
});

test('only a clear A is a yes, and a long message is cut', () => {
  expect(['A', ' A.', '"A"', 'Ａ'].map(parseSight)).toEqual([true, true, true, true]);
  expect(['', 'B', 'C', 'An', 'yes', 'BA'].some(parseSight)).toBe(false);
  expect(sightPrompt('x'.repeat(900)).length).toBeLessThan(400);
});
