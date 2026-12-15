/**
 * A question about the phone's own screen goes to screen_text, not the camera, and a screenshot
 * from the assist key is read, not edited or noted (decide.ts). The state decides, never words.
 */
import { decideRequest } from '@/engine/decide';
import { DECIDE_TOOLS, screenNotCamera } from '@/engine/decide-logic';

const mockAsk = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) =>
    (a[3] as { system?: string } | undefined)?.system?.startsWith('You check the choice')
      ? mockChecked(...a)
      : mockAsk(...a),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Opts = Parameters<typeof decideRequest>[1];
const pick = async (q: string, word: string, opts: Opts) => {
  mockAsk.mockClear();
  mockAsk.mockResolvedValueOnce({ text: word });
  return (await decideRequest(q, opts)).decision;
};
const request = () => mockAsk.mock.calls[0][0] as string;

describe('the phone screen readable (accessibility service), no screenshot', () => {
  const device = { screen: true };
  test('a camera pick is the screen when no camera is open', async () => {
    const d = await pick('Tell me what the page I am on says', 'look_now', { device });
    expect(d).toEqual({ kind: 'do', tool: 'screen_text' });
  });
  test('a view kept from an earlier look is not an open camera', async () => {
    const d = await pick('Summarise what is shown here', 'look_now', {
      device: { screen: true, cameraOn: true, cameraLive: false },
    });
    expect(d).toEqual({ kind: 'do', tool: 'screen_text' });
    expect(request()).toContain('is screen_text');
  });
  test('with the live camera open the pick stands and the request names both', async () => {
    const d = await pick('What does the sign say?', 'look_now', {
      device: { screen: true, cameraOn: true, cameraLive: true },
    });
    expect(d).toEqual({ kind: 'do', tool: 'look_now' });
    expect(request()).toContain('in front of the camera is look');
  });
  test('with no camera open the camera pick is the screen, a reply to the last exchange too', async () => {
    expect(
      screenNotCamera(
        { kind: 'do', tool: 'look_now' },
        { screenReadable: true, cameraLive: false },
      ),
    ).toEqual({ kind: 'do', tool: 'screen_text' });
    // A view kept from an earlier look is still the camera's.
    expect(
      screenNotCamera({ kind: 'do', tool: 'look' }, { screenReadable: true, cameraLive: false }),
    ).toEqual({ kind: 'do', tool: 'look' });
  });
  test('the state is not said without the screen', async () => {
    await pick('What is this?', 'answer', {});
    expect(request()).not.toContain('screen_text');
  });
});

describe('a screenshot from the assist key', () => {
  const opts: Opts = { photo: true, device: { screen: true } };
  test('the request says a question about it is screen_text', async () => {
    await pick('What does this say?', 'screen_text', opts);
    expect(request()).toContain('a question about it, or reading it out, is screen_text');
  });
  test('photo editing or a note picked for a question is read from the screen', async () => {
    for (const word of ['edit_photo', 'note']) {
      mockChecked.mockResolvedValueOnce({ text: 'B' });
      expect(await pick('Who is this message from?', word, opts)).toEqual({
        kind: 'do',
        tool: 'screen_text',
      });
    }
  });
  test('an edit or a save that is asked for stands', async () => {
    expect(await pick('Crop this to the top half', 'edit_photo', opts)).toMatchObject({
      tool: 'edit_photo',
    });
  });
  test('a photo that is not a screenshot is untouched', async () => {
    expect(await pick('Make the sky blue', 'edit_photo', { photo: true })).toMatchObject({
      tool: 'edit_photo',
    });
  });
});

test('look_now and look lines do not claim the phone screen', () => {
  const line = (n: string) => DECIDE_TOOLS.find((t) => t.name === n)!.desc;
  expect(line('look_now')).toContain('not the phone');
  expect(line('look')).not.toMatch(/screen/);
});
