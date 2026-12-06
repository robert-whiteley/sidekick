/** "Forget this video": the confirmation says what is kept of it before anything is deleted. */
import { deleteLines } from '@/engine/delete-plans';

const mockCount = jest.fn();
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/engine/storage-monitor', () => ({ measureUsageNow: async () => ({}) }));
jest.mock('@/memory/gallery', () => ({ galleryStats: async () => ({ photos: 0 }) }));
jest.mock('@/memory/store', () => ({ countMoments: async () => 0 }));
jest.mock('@/memory/places-store', () => ({ trackSize: async () => 0 }));
jest.mock('@/memory/sources', () => ({ countKind: async () => 0 }));
jest.mock('@/memory/timeline', () => ({ countVideo: (id: number) => mockCount(id) }));

test('it says how much was kept of the video, and that the video itself is not touched', async () => {
  mockCount.mockResolvedValue({ text: 21, frames: 1 });
  const l = await deleteLines({ kind: 'video', sourceId: 3, title: 'Sourdough in 10 minutes' });
  expect(mockCount).toHaveBeenCalledWith(3);
  expect(l.title).toBe('Forget this video?');
  expect(l.lines[0]).toBe(
    'What Sidekick kept of “Sourdough in 10 minutes” is deleted: 21 passages of what is said and 1 picture.',
  );
  expect(l.lines[1]).toContain('The video itself is not touched');
});

test('when the counts cannot be read it still says what is deleted', async () => {
  mockCount.mockRejectedValue(new Error('db'));
  const l = await deleteLines({ kind: 'video', sourceId: 3, title: 'Clip' });
  expect(l.lines[0]).toBe('What Sidekick kept of “Clip” is deleted.');
});
