import { followsChatPhoto } from '../src/engine/chat-photo-follow';
import { asksToSee, clockText } from '../src/memory/recall-logic';
import { viewLine } from '../src/engine/recent-view-logic';

describe('show me what was seen', () => {
  test.each([
    'Can you show me the image of it',
    'send me the picture',
    'what did it look like',
    'let me see the towel',
    'Show me the video',
  ])('%s asks to see', (q) => expect(asksToSee(q)).toBe(true));
  test.each(['what colour was the towel', 'what is this', 'set a timer'])('%s does not', (q) =>
    expect(asksToSee(q)).toBe(false),
  );
  const base = {
    continuesChat: true,
    usedPicture: true,
    pictureKept: true,
    photoNow: false,
    liveCamera: false,
    isolated: false,
  };
  test('a reply about the last picture stays on it', () => expect(followsChatPhoto(base)).toBe(true));
  test('asking to see searches the kept frames instead', () =>
    expect(followsChatPhoto({ ...base, asksToSee: true })).toBe(false));
});

describe('clock text', () => {
  test('always two digits, never "1:0"', () => {
    const at = new Date(2026, 11, 10, 1, 0).getTime();
    expect(clockText(at)).toBe('01:00');
    expect(viewLine({ at, path: 'x', role: 'feed' })).toContain('from 01:00');
  });
});

import { lookArgs, lookPlan } from '../src/memory/recall-logic';

describe('one path for what was seen, now or long ago', () => {
  test('show me the towel searches the kept frames, newest first', () => {
    const a = lookArgs({ thing: 'towel', earlier: true });
    expect(lookPlan(a, false)).toEqual(['search', 'verify']);
    expect(a.order).toBe('newest');
  });
  test('the same words a day on take the same steps', () => {
    const a = lookArgs({ thing: 'towel', earlier: true, when: 'yesterday' });
    expect(lookPlan(a, true)).toEqual(['search', 'verify']);
  });
});
