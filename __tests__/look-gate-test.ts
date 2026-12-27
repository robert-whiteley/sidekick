/**
 * A picture from before is opened only for a request about something seen (look-gate-logic.ts,
 * decide.ts): with no camera open, a pick of the camera's tools is read once more by the model,
 * and anything but its yes sorts the request again without them. The words here are made up.
 */
import { decideRequest } from '@/engine/decide';
import { CAMERA_STATE } from '@/engine/decide-logic';
import { parseSight, SIGHT_SYSTEM, sightPrompt } from '@/engine/look-gate-logic';

let mockSorter: string[] = [];
let mockSight = 'A';
const mockAsk = jest.fn(async (prompt: string, system: string) => {
  if (system.startsWith('You do not answer messages. You only say what a message to a phone'))
    return { text: mockSight };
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
const sightAsked = () => mockAsk.mock.calls.filter(([, s]) => s === SIGHT_SYSTEM).length;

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

test('only a clear A is a yes, and a long message is cut', () => {
  expect(['A', ' A.', '"A"', 'Ａ'].map(parseSight)).toEqual([true, true, true, true]);
  expect(['', 'B', 'C', 'An', 'yes', 'BA'].some(parseSight)).toBe(false);
  expect(sightPrompt('x'.repeat(900)).length).toBeLessThan(400);
});
