/**
 * A question about what is in front of the open camera is looked at without the look tool's
 * arguments (look-now-logic.ts, decide.ts); one about the past keeps them. The words are made up.
 */
import { decideRequest } from '@/engine/decide';
import { SHOW_SYSTEM } from '@/engine/chat-photo-follow';
import { fillCall } from '@/engine/fill-call';
import { LOOK_NOW_SYSTEM, lookNowPrompt, namesTime, parseLookNow } from '@/engine/look-now-logic';

let mockSorter = 'look';
let mockWhen = 'B';
let mockReply = 'B';
let mockShow = 'B';
let mockShowAfter = 'A';
/** The same letter asked beside the exchange before, when it differs. */
let mockBeside = '';
const mockAsk = jest.fn(async (prompt: string, system: string) => {
  if (system.includes('say, with one letter, when a message is about'))
    return { text: (prompt.includes('Which jugs did I pass?') && mockBeside) || mockWhen };
  if (system.includes('to be shown that picture itself'))
    return { text: prompt.includes('said right after') ? mockShowAfter : mockShow };
  if (system.startsWith('You check the choice')) return { text: 'A' };
  if (/^You (sort|are)/.test(system)) return { text: mockSorter };
  return { text: prompt.includes('replied') ? mockReply : 'B' };
});
jest.mock('@/engine/llm', () => ({
  askLlm: (p: string, _i: null, _t: unknown, o: { system: string }) => mockAsk(p, o.system),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Opts = NonNullable<Parameters<typeof decideRequest>[1]>;
const live: Opts = { device: { cameraOn: true } };
const asked = () => mockAsk.mock.calls.filter(([, s]) => s === LOOK_NOW_SYSTEM).length;
const pick = async (question: string, opts: Opts = live, when = 'B', sorter = 'look') => {
  mockAsk.mockClear();
  mockWhen = when;
  mockSorter = sorter;
  return (await decideRequest(question, opts)).decision;
};

describe('a look with the camera on', () => {
  test.each(['Is this jug cracked?', 'Ist dieser Krug kaputt?', 'この瓶は割れてる？'])(
    'about now (%s): the live look, which has no arguments to fill',
    async (q) => {
      expect(await pick(q)).toEqual({ kind: 'do', tool: 'look_now' });
      expect(asked()).toBe(1);
      const ask = jest.fn(async () => '');
      expect(await fillCall(q, 'look_now', { ask })).toMatchObject({ args: {}, ms: 0 });
      expect(ask).not.toHaveBeenCalled();
    },
  );
  test.each(['A', '', 'C', 'look'])('anything but a clear now (%p) is filled', async (when) => {
    expect(await pick('Who knocked over the jug?', live, when)).toEqual({ kind: 'do', tool: 'look' }); // prettier-ignore
  });
  test.each(['How many jugs were sold this morning?', 'Wie viele Krüge standen gestern hier?'])(
    'a time in the request (%s): filled without asking',
    async (q) => {
      expect(await pick(q)).toEqual({ kind: 'do', tool: 'look' });
      expect(asked()).toBe(0);
    },
  );
  test('one part of a request is filled', async () => {
    expect(await pick('Is this jug cracked?', { ...live, part: true })).toMatchObject({ tool: 'look' }); // prettier-ignore
    expect(asked()).toBe(0);
  });
  describe('in a running chat, read as a reply to the exchange before', () => {
    const previous = { q: 'Which jugs did I pass?', a: 'Two brown ones.' };
    const viewed = { device: { cameraOn: true, viewChat: true }, previous };
    beforeEach(() => (mockReply = 'A'));
    afterEach(() => (mockReply = 'B'));
    test('after a live look: a question about now is one too, one about before is not', async () => {
      expect(await pick('Is this jug cracked?', viewed)).toMatchObject({ tool: 'look_now' });
      expect(asked()).toBe(1);
      expect(await pick('Who put this jug here?', viewed, 'A')).toMatchObject({ tool: 'look' });
    });
    test('after anything else: only when it is about now beside that exchange too', async () => {
      const opts = { ...live, previous };
      expect(await pick('Is this jug cracked?', opts)).toMatchObject({ tool: 'look_now' });
      expect(asked()).toBe(2);
      mockBeside = 'A';
      expect(await pick('And the blue one?', opts)).toMatchObject({ tool: 'look' });
      mockBeside = '';
    });
  });
  test('any other pick is not asked about', async () => {
    expect(await pick('Set a timer for the jug', live, 'B', 'timer')).toMatchObject({ tool: 'timer' }); // prettier-ignore
    expect(asked()).toBe(0);
  });
});

describe('right after an answer about a picture', () => {
  const previous = { q: 'What is on the wall?', a: 'A jug on a hook.' };
  const about = { device: { cameraOn: true, viewChat: true, pictureChat: true }, previous };
  const show = async (letter: string, opts: Opts, sorter = 'look') => {
    mockShow = letter;
    mockSorter = sorter;
    mockAsk.mockClear();
    return decideRequest('Das Bild bitte', opts);
  };
  beforeEach(() => (mockReply = 'A'));
  afterEach(() => (mockReply = 'B'));
  test('asked to see it: that picture, whatever the pick', async () => {
    for (const sorter of ['look', 'last_photo', 'find_on_phone'])
      expect(await show('A', about, sorter)).toMatchObject({ showPicture: true });
  });
  test('a question about it that the second reading calls one is answered', async () => {
    mockShowAfter = 'B';
    expect(await show('A', about)).not.toHaveProperty('showPicture');
    mockShowAfter = 'A';
  });
  test('anything else, or no such answer before: as sorted', async () => {
    expect(await show('B', about)).not.toHaveProperty('showPicture');
    expect(await show('A', { ...live, previous })).not.toHaveProperty('showPicture');
    expect(mockAsk.mock.calls.some(([, s]) => s === SHOW_SYSTEM)).toBe(false);
    expect(await show('A', about, 'timer')).not.toHaveProperty('showPicture');
  });
});

test('with no camera open the pick stays a look at what was kept', async () => {
  await pick('Is this jug cracked?', {});
  expect(asked()).toBe(0);
});

test('only a clear B is now, and a long question is cut', () => {
  expect(['B', ' B.', '"B"', 'Ｂ'].map(parseLookNow)).toEqual([true, true, true, true]);
  expect(['', 'A', 'BA', 'both', 'C'].some(parseLookNow)).toBe(false);
  expect(lookNowPrompt('x'.repeat(900)).length).toBeLessThan(400);
});

test("a time is known in each of the app's languages", () => {
  const now = new Date(2026, 10, 28, 10, 0);
  for (const said of [
    'yesterday',
    'gestern',
    'ayer',
    'hier',
    'ieri',
    '昨日',
    'gisteren',
    'wczoraj',
    'ontem',
    'vor fünf Minuten',
    'hace diez minutos',
    'at 15:00',
  ])
    // prettier-ignore
    expect([said, namesTime(`X ${said} Y?`, now)]).toEqual([said, true]);
  for (const q of ['Is this jug cracked?', 'Ist dieser Krug kaputt?', 'この瓶は割れてる？'])
    expect([q, namesTime(q, now)]).toEqual([q, false]);
});

describe("a look's time copied from the prompt's clock", () => {
  const now = new Date(2026, 10, 28, 10, 0);
  const fill = async (question: string, replies: string[]) => {
    const ask = jest.fn(async () => replies.shift() ?? '');
    return { g: await fillCall(question, 'look', { now, ask }), asks: ask.mock.calls.length };
  };
  const copied = '{"thing":"jug","earlier":true,"when":"Sat Nov 28 2026 10:00"}';
  test('is left out with no second pass when the request names no time', async () => {
    const { g, asks } = await fill('Who knocked over the jug?', [copied]);
    expect(asks).toBe(1);
    expect(g?.args).toEqual({ thing: 'jug', earlier: true });
    expect(g?.retry).toBeUndefined();
  });
  test('is asked again when the request names one', async () => {
    const right = '{"thing":"jug","earlier":true,"when":"yesterday"}';
    const { g, asks } = await fill('Who knocked over the jug yesterday?', [copied, right]);
    expect(asks).toBe(2);
    expect(g?.args).toMatchObject({ when: 'yesterday' });
  });
});
