/** "Add a note" / "Remember this" from Siri keep the given words without the model. */
import { keepFromIntent } from '@/engine/intent-keep';

const mockSaveNote = jest.fn(async (_t: string, _b: string): Promise<number | null> => 4);
const mockSaveFact = jest.fn(async (_f: string) => {});
jest.mock('@/memory/notes', () => ({ saveNote: (t: string, b: string) => mockSaveNote(t, b) }));
jest.mock('@/memory/store', () => ({ saveFact: (f: string) => mockSaveFact(f) }));

beforeEach(() => {
  mockSaveNote.mockClear();
  mockSaveFact.mockClear();
});

describe('keepFromIntent', () => {
  it('saves a note exactly as given', async () => {
    expect(await keepFromIntent('note', ' milk\neggs ', false)).toBe(
      'Saved to your notes in Sidekick.',
    );
    expect(mockSaveNote).toHaveBeenCalledWith('', 'milk\neggs');
  });
  it('saves a fact without its closing full stop', async () => {
    expect(await keepFromIntent('remember', 'my locker code is 2468.', false)).toBe(
      "Got it, I'll remember that.",
    );
    expect(mockSaveFact).toHaveBeenCalledWith('my locker code is 2468');
  });
  it('does not keep a fact while off the record, but still keeps a note asked for', async () => {
    expect(await keepFromIntent('remember', 'x', true)).toMatch(/off the record/);
    expect(mockSaveFact).not.toHaveBeenCalled();
    await keepFromIntent('note', 'x', true);
    expect(mockSaveNote).toHaveBeenCalled();
  });
  it('says so when there are no words', async () => {
    expect(await keepFromIntent('note', '  ', false)).toBe('There was nothing to keep.');
    mockSaveNote.mockResolvedValueOnce(null);
    expect(await keepFromIntent('note', 'a', false)).toBe('There was nothing to keep.');
  });
});
