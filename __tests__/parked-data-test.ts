/** Where the car is: told facts, notes and the location track read together, newest first. */
import { parkedAnswerData } from '@/engine/parked-data';

const mockFacts = jest.fn();
jest.mock('@/memory/store', () => ({ savedFacts: () => mockFacts() }));
const mockNotes = jest.fn();
jest.mock('@/memory/notes', () => ({ listNotes: () => mockNotes() }));
const mockMark = jest.fn();
jest.mock('@/engine/location', () => ({ parkedMark: () => mockMark() }));

const at = (h: number) => new Date(2026, 11, 7, h, 0).getTime();
const NOW = new Date(2026, 11, 7, 18, 0);

beforeEach(() => {
  mockFacts.mockResolvedValue([]);
  mockNotes.mockResolvedValue([]);
  mockMark.mockResolvedValue(null);
});

test('a note saved from "I moved the car" and an older fact are both there, newest first', async () => {
  mockFacts.mockResolvedValue([
    { id: 1, text: 'I parked on level 3, bay 41', status: 'saved', at: at(9) },
  ]);
  mockNotes.mockResolvedValue([{ id: 2, text: 'I moved the car, level 5, bay 12', at: at(11) }]);
  mockMark.mockResolvedValue({ at: at(10), place: 'on Astrop Road' });
  const d = (await parkedAnswerData(NOW))!;
  expect(d.indexOf('level 5')).toBeLessThan(d.indexOf('Astrop Road'));
  expect(d.indexOf('Astrop Road')).toBeLessThan(d.indexOf('level 3'));
});

test('suggested facts are not used; nothing at all is null', async () => {
  mockFacts.mockResolvedValue([{ id: 1, text: 'maybe a car', status: 'suggested', at: at(9) }]);
  expect(await parkedAnswerData(NOW)).toBeNull();
});

test('a store that fails does not stop the mark', async () => {
  mockFacts.mockRejectedValue(new Error('db'));
  mockNotes.mockRejectedValue(new Error('db'));
  mockMark.mockResolvedValue({ at: at(10), place: 'on Astrop Road' });
  expect(await parkedAnswerData(NOW)).toContain('Astrop Road');
});
