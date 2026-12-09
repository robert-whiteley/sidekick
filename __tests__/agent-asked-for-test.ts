/**
 * A plan step the request never asked for (build 28: "What's this guitar?" ran "Remember that the
 * guitar in photo 0 is a Fender…" after the answer). A step that changes something is checked
 * against the request with the model; a reading step is never checked. The model is a fake.
 */
import { askedFor } from '@/engine/agent';

let mockReply = 'no';
const mockAsk = jest.fn(async (..._a: unknown[]) => ({ text: mockReply }));
jest.mock('@/engine/llm', () => ({ askLlm: (...a: unknown[]) => mockAsk(...a) }));

beforeEach(() => mockAsk.mockClear());

describe('a planned step must be one the request asked for', () => {
  it('drops an action step the model says was not asked for', async () => {
    mockReply = 'no';
    const step = { tool: 'remember', do: 'Remember that the guitar in photo 0 is a Stratocaster' };
    expect(await askedFor("What's this guitar?", step)).toBe(false);
    expect(String(mockAsk.mock.calls[0][0])).toContain("What's this guitar?");
  });

  it('keeps an action step the model says was asked for', async () => {
    mockReply = 'yes';
    expect(
      await askedFor('Identify this guitar and remember it', {
        tool: 'remember',
        do: 'Remember {1}',
      }),
    ).toBe(true);
  });

  it('never asks about a reading step, and keeps a step when the check fails', async () => {
    expect(await askedFor('x', { tool: 'ask', do: 'What is this?' })).toBe(true);
    expect(mockAsk).not.toHaveBeenCalled();
    mockAsk.mockRejectedValueOnce(new Error('busy'));
    expect(await askedFor('x', { tool: 'remember', do: 'Remember it' })).toBe(true);
  });
});
