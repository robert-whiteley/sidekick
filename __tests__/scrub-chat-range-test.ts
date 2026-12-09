import { scrubChatRange } from '@/memory/forget-scope-logic';

describe('scrubChatRange', () => {
  it('drops the turns of a deleted stretch and keeps the rest', () => {
    const turn = (q: string, at: number) => ({ q, a: 'x', at });
    const state = { summary: 's', turns: [turn('old', 100), turn('in', 5000), turn('late', 9000)] };
    expect(scrubChatRange(state, 4000, 8000).turns.map((t) => t.q)).toEqual(['old', 'late']);
    expect(scrubChatRange(state, 4000, 8000).summary).toBe('s');
  });
});
