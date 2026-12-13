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
  test('a reply about the last picture stays on it', () =>
    expect(followsChatPhoto(base)).toBe(true));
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

import { chatMedia, noteClipShown } from '../src/memory/recall-logic';

describe('show me returns the match inline, once', () => {
  const top = { id: 7, at: 1_000, path: '/f/7.jpg', place: null };
  test('one matching frame is one bubble, the other candidates ride inside it', () => {
    const chat = chatMedia({
      top,
      clip: false,
      alternates: [
        { id: 8, at: 900, path: '/f/8.jpg', place: null },
        { id: 9, at: 800, path: '/f/9.jpg', place: null },
      ],
      evidence: [],
    });
    expect(chat).toHaveLength(1);
    expect(chat[0].path).toBe('/f/7.jpg');
  });
  test('a clip asked for is one clip bubble', () => {
    const chat = chatMedia({ top, clip: true, alternates: [], evidence: [] });
    expect(chat).toHaveLength(1);
    expect(chat[0].kind).toBe('video');
  });
  test('the clip of a note the answer drew on is not added when the camera match is shown', () => {
    expect(noteClipShown(true, false)).toBe(false);
    expect(noteClipShown(false, true)).toBe(false);
    expect(noteClipShown(false, false)).toBe(true);
  });
});
