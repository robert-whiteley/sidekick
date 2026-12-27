import { fillCall } from '@/engine/fill-call';
import { parseSteps, PHONE_HELP, STEPS_SYSTEM } from '@/engine/steps-logic';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));

describe('how something is done', () => {
  const run = (letter: string, page = '{"setting":"security","on":true}', part = 'features') =>
    fillCall('zzz qqq', 'help', {
      ask: async (prompt, system) =>
        system === STEPS_SYSTEM
          ? letter
          : `${system}${prompt}`.includes('airplane')
            ? page
            : `{"about":"${part}"}`,
    });
  it('about the phone: its page opens, nothing is switched and no guide is read', async () => {
    const g = await run('B');
    expect(g).toMatchObject({ tool: 'phone_setting' });
    expect(g!.args).toEqual({ setting: 'security' });
  });
  it('about the phone with no page for it: help says it is not sure', async () => {
    expect(await run('B', '{"none":true}')).toMatchObject({
      tool: 'help',
      args: { about: PHONE_HELP },
    });
  });
  it('about Sidekick, or no reading: the guide answers', async () => {
    for (const letter of ['A', 'C', ''])
      expect(await run(letter)).toMatchObject({ tool: 'help', args: { about: 'features' } });
  });
  it("a question about the app's own state is not read", async () => {
    expect(await run('B', '', 'version')).toMatchObject({ tool: 'help', args: { about: 'version' } }); // prettier-ignore
  });
  it('reads one letter, and only that', () => {
    expect(parseSteps(' b.')).toBe('phone');
    expect(parseSteps('About')).toBeNull();
  });
});
