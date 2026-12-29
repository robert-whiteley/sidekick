/**
 * A question about a medicine is known by the look's own letter (care-logic.ts CARE_CHECK_SYSTEM M):
 * nothing is stated of a medicine without its source (web/lookup.ts), also beside a waiting card,
 * where no other reading asks. Made-up messages.
 */
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import { decideRequest } from '@/engine/decide';
import { askLlm } from '@/engine/llm';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const asks = (look: string, sorter = 'answer') =>
  jest.mocked(askLlm).mockImplementation(async (_p, _i, _t, o) => {
    const text =
      o?.system === CARE_CHECK_SYSTEM
        ? look
        : o?.system?.includes('A: it tells the assistant to forget')
          ? 'N'
          : sorter;
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

it.each([{}, { draftOpen: true }])('the look’s M marks it as about a medicine (%j)', async (o) => {
  asks('M');
  const r = await decideRequest('Can I have two of those cough sweets at once?', o);
  expect(r.medicine).toBe(true);
});

it('any other letter, or none, does not', async () => {
  for (const letter of ['B', 'E', '']) {
    asks(letter);
    const r = await decideRequest('How long do leeks keep?', {});
    expect(r.medicine).toBeUndefined();
  }
});
