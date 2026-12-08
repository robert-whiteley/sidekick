import { newestShown } from '@/features/ask/live-frame-logic';

test('a frame from before the view came back is not shown', () => {
  expect(newestShown({ at: 1000, path: '/a.jpg' }, 5000)).toBeNull();
  expect(newestShown({ at: 5000, path: '/b.jpg' }, 5000)).toBe('/b.jpg');
  expect(newestShown({ at: 7000, path: '/c.jpg' }, 5000)).toBe('/c.jpg');
  expect(newestShown(null, 5000)).toBeNull();
});
