import { nextStep } from '@/engine/agent';
import { askLlm } from '@/engine/llm';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@/engine/prompts', () => ({ SYSTEM_PROMPT: 'sys' }));

const reply = (text: string) =>
  ({ text, stats: { totalMs: 0, ttftMs: 0 } }) as unknown as Awaited<ReturnType<typeof askLlm>>;
const doneStep = {
  step: { tool: 'links', do: 'A hotel in Rome' },
  text: '**Hotels in Rome:** [x](https://a.org)',
  items: [],
};

describe('the loop does not stop before the sorter’s parts are done', () => {
  beforeEach(() => jest.mocked(askLlm).mockReset());

  it('a DONE with parts left is asked again, begun as a step', async () => {
    jest
      .mocked(askLlm)
      .mockResolvedValueOnce(reply('DONE'))
      .mockResolvedValueOnce(reply('links","do":"A pizza place in Rome"}'));
    const r = await nextStep('hotel in Rome and pizza', null, ['links', 'links'], [doneStep]);
    expect(r.next.kind).toBe('step');
    expect(r.next.kind === 'step' && r.next.step.do).toBe('A pizza place in Rome');
    const second = jest.mocked(askLlm).mock.calls[1][0];
    expect(second).toContain('The request has 2 parts; 1 done.');
    expect(second.endsWith('{"tool":"')).toBe(true);
  });

  it('all parts done: DONE is taken, with no second question', async () => {
    jest.mocked(askLlm).mockResolvedValueOnce(reply('DONE'));
    const r = await nextStep('hotel in Rome', null, ['links'], [doneStep]);
    expect(r.next.kind).toBe('done');
    expect(askLlm).toHaveBeenCalledTimes(1);
  });

  it('a second reply that is not a step still ends the run', async () => {
    jest
      .mocked(askLlm)
      .mockResolvedValueOnce(reply('DONE'))
      .mockResolvedValueOnce(reply('nothing'));
    const r = await nextStep('hotel in Rome and pizza', null, ['links', 'links'], [doneStep]);
    expect(r.next.kind).toBe('done');
  });
});
