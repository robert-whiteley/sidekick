/**
 * Phone run 1221b: a request for the phone to do something, sorted to a tool it is not for. The
 * narrow question says there is something to do and the pick check says the pick is not asked
 * for: the request is sorted again without that pick. Made-up sentences.
 */
import { decideRequest } from '@/engine/decide';

const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockTold = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You tell whether one message')) return mockTold(...a);
    if (system.startsWith('You read one message')) return Promise.resolve({ text: 'B' });
    return mockSorter(...a);
  },
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
  undoLastTurn: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const Q = 'Hold back what the chess app sends me until after lunch';
const chosen = (a: unknown[]) => /^Chosen: (\w+)/m.exec(String(a[0]))?.[1];

beforeEach(() => {
  mockSorter.mockReset();
  mockChecked.mockReset();
  mockTold.mockReset();
});

describe('something to do, but not the tool picked', () => {
  test('sorted again without the pick; the next pick is checked and taken', async () => {
    mockSorter.mockResolvedValueOnce({ text: 'routine' }).mockResolvedValueOnce({ text: 'missed' });
    mockTold.mockResolvedValue({ text: 'A' });
    mockChecked.mockImplementation(async (...a) => ({
      text: chosen(a) === 'routine' ? 'B' : 'A',
    }));
    const d = await decideRequest(Q, {});
    expect(d.decision).toEqual({ kind: 'do', tool: 'missed' });
    expect(d.reply).toContain('other tool');
    expect(mockSorter).toHaveBeenCalledTimes(2);
  });

  test('no other tool is asked for either: answered in words, as before', async () => {
    mockSorter.mockResolvedValue({ text: 'routine' });
    mockTold.mockResolvedValue({ text: 'A' });
    mockChecked.mockResolvedValue({ text: 'B' });
    const d = await decideRequest(Q, {});
    expect(d.decision.kind).toBe('answer');
    expect(d.decision).not.toHaveProperty('cannot');
    expect(d.reply).toContain('not asked');
  });

  test('the phone settings pick has a line of limits, so its check is asked and C sorts again', async () => {
    mockSorter
      .mockResolvedValueOnce({ text: 'phone_setting' })
      .mockResolvedValueOnce({ text: 'missed' });
    mockTold.mockResolvedValue({ text: 'A' });
    mockChecked.mockImplementation(async (...a) => ({
      text: chosen(a) === 'phone_setting' ? 'C' : 'A',
    }));
    const d = await decideRequest(Q, {});
    expect(d.decision).toEqual({ kind: 'do', tool: 'missed' });
    expect(d.reply).toContain('cannot');
  });
});
