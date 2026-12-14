import { requestParts } from '@/engine/agent-logic';
import { begin, nextStep } from '@/engine/agent';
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

describe('requestParts', () => {
  it('counts the pieces of a request that each begin with something to do', () => {
    expect(
      requestParts('Book a table for two tonight and find where I can stream Dune afterwards'),
    ).toBe(2);
    expect(
      requestParts(
        'Post a parcel on High Street, then collect Sam from Euston, then get to Heathrow',
      ),
    ).toBe(3);
    expect(
      requestParts('Compare prices for a Dyson V15 and find me a recipe for roast chicken'),
    ).toBe(2);
  });
  it('reads past "I need to" and "first" before a thing to do', () => {
    expect(
      requestParts(
        'I need to drop off a parcel on Mill Road, then collect Sam from the station, then get to the airport',
      ),
    ).toBe(3);
    expect(requestParts('First find a hotel in Bath and then book a table for two')).toBe(2);
  });
  it('counts one for one request, however many nouns it joins', () => {
    expect(requestParts('Find me a hotel and a flight to Rome')).toBe(1);
    expect(requestParts('What is the capital of France')).toBe(0);
  });
});

describe('begin', () => {
  it('does not prefix a reply that is a whole step already', () => {
    expect(begin('{"tool":"', '{"tool":"links","do":"x"}\n')).toBe('{"tool":"links","do":"x"}');
    expect(begin('{"tool":"', 'links","do":"x"}')).toBe('{"tool":"links","do":"x"}');
  });
});
