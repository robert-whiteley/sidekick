import {
  anotherOne,
  captionsNote,
  clipMode,
  clipWindow,
  framesForWindow,
  linkAtTime,
  mediaLabel,
  mmss,
  passageLine,
  readingLine,
  stripCaption,
  stripLayout,
  timeLabel,
  toChatMedia,
  videoCoverage,
  youtubeId,
  type AnswerMedia,
  type ChatMedia,
  type FrameRef,
} from '@/features/media/answer-media';

const seg = (startMs: number, endMs: number) => ({ path: `${startMs}.mp4`, startMs, endMs });
const frame = (at: number, over: Partial<FrameRef> = {}): FrameRef => ({
  momentId: at,
  at,
  path: `/f/${at}.jpg`,
  thumb: `/t/${at}.jpg`,
  source: 'live',
  ...over,
});

test('a clip starts a few seconds before the moment and ends after it, never under 6 s', () => {
  expect(clipWindow(38_000, 44_000)).toEqual({ from: 35_000, to: 47_000 });
  // The permit-sign case: starts at most 3 s before 38 s, ends at or after 44 s.
  const w = clipWindow(38_000, 44_000);
  expect(38_000 - w.from).toBeLessThanOrEqual(3_000);
  expect(w.to).toBeGreaterThanOrEqual(44_000);
  expect(clipWindow(10_000)).toEqual({ from: 7_000, to: 13_000 });
});

test('video coverage and the clip mode: kept, partly kept, expired', () => {
  const segs = [seg(0, 3_000), seg(3_000, 6_000), seg(6_000, 9_000)];
  expect(videoCoverage(segs, 1_000, 7_000)).toBe(1);
  expect(videoCoverage([seg(3_000, 6_000)], 0, 6_000)).toBe(0.5);
  expect(videoCoverage([], 0, 6_000)).toBe(0);
  expect(videoCoverage(segs, 5, 5)).toBe(0);
  expect(clipMode(segs, 0, 9_000)).toBe('clip');
  expect(clipMode([seg(4_000, 9_000)], 0, 9_000)).toBe('partial');
  expect(clipMode([seg(100_000, 103_000)], 0, 9_000)).toBe('frames');
  expect(clipMode([], 0, 9_000)).toBe('frames');
});

test('the time label: today, yesterday, an older day; with and without the place', () => {
  const now = new Date(2026, 11, 5, 18, 0).getTime();
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).getTime();
  expect(timeLabel(at(5, 14, 32), null, now)).toBe('14:32');
  expect(timeLabel(at(5, 14, 32), 'Kitchen', now)).toBe('14:32, Kitchen');
  expect(timeLabel(at(5, 9, 5), '  ', now)).toBe('09:05');
  expect(timeLabel(at(4, 14, 32), 'Kitchen', now)).toBe('Yesterday 14:32, Kitchen');
  expect(timeLabel(at(2, 8, 0), null, now)).toBe('Wed 2 Dec 08:00');
});

test('mm:ss for a position in a video', () => {
  expect(mmss(0)).toBe('0:00');
  expect(mmss(52)).toBe('0:52');
  expect(mmss(760)).toBe('12:40');
  expect(mmss(3723)).toBe('1:02:03');
  expect(mmss(-4)).toBe('0:00');
  expect(mmss(12.9)).toBe('0:12');
});

test('YouTube links open at the second as youtu.be/ID?t=N, whatever form was pasted', () => {
  const id = 'dQw4w9WgXcQ';
  expect(youtubeId(`https://www.youtube.com/watch?v=${id}&feature=share`)).toBe(id);
  expect(youtubeId(`https://youtu.be/${id}?si=abc`)).toBe(id);
  expect(youtubeId(`https://m.youtube.com/shorts/${id}`)).toBe(id);
  expect(youtubeId('https://www.youtube.com/watch?v=short')).toBeNull();
  expect(youtubeId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
  expect(youtubeId('not a url')).toBeNull();
  expect(linkAtTime(`https://www.youtube.com/watch?v=${id}`, 52)).toBe(
    `https://youtu.be/${id}?t=52`,
  );
  expect(linkAtTime(`https://youtu.be/${id}?si=abc`, 760.9)).toBe(`https://youtu.be/${id}?t=760`);
  expect(linkAtTime(`https://youtu.be/${id}`, 0)).toBe(`https://youtu.be/${id}`);
});

test('other sites: a direct file or Vimeo takes a time fragment, any other page stays as it is', () => {
  expect(linkAtTime('https://example.org/media/walk.mp4?x=1', 52)).toBe(
    'https://example.org/media/walk.mp4?x=1#t=52',
  );
  expect(linkAtTime('https://vimeo.com/12345', 90)).toBe('https://vimeo.com/12345#t=90s');
  expect(linkAtTime('https://example.org/talk', 90)).toBe('https://example.org/talk');
  expect(linkAtTime('https://example.org/walk.mp4', 0)).toBe('https://example.org/walk.mp4');
  expect(linkAtTime('garbage', 5)).toBe('garbage');
});

test('a passage is trimmed to fit a card, at a word', () => {
  expect(passageLine('  Remember   to buy\noat milk ')).toBe('Remember to buy oat milk');
  expect(passageLine(undefined)).toBe('');
  const long = passageLine('word '.repeat(100), 60);
  expect(long.endsWith('…')).toBe(true);
  expect(long.length).toBeLessThanOrEqual(61);
  expect(long).not.toMatch(/wo…$/);
});

test('captions notes say plainly where the words came from', () => {
  expect(captionsNote('none')).toMatch(/no captions/);
  expect(captionsNote('auto')).toMatch(/automatic/);
  expect(captionsNote('speech')).toMatch(/speech heard/);
  expect(captionsNote('official')).toBeNull();
  expect(captionsNote(undefined)).toBeNull();
  expect(readingLine(0.4)).toBe('Reading the video… 40%');
  expect(readingLine(1)).toBeNull();
  expect(readingLine(undefined)).toBeNull();
});

test('recall output becomes what the chat keeps: photo, clip, strip, link', () => {
  const photo: AnswerMedia = { kind: 'photo', at: 5_000, frames: [frame(5_000)] };
  expect(toChatMedia(photo, { place: 'Kitchen' })).toEqual({
    momentAt: 5_000,
    momentId: 5_000,
    place: 'Kitchen',
    alternates: undefined,
    kind: 'photo',
    path: '/f/5000.jpg',
  });
  // No full picture kept: the small one stands in.
  const thumbOnly: AnswerMedia = { kind: 'photo', at: 1, frames: [frame(1, { path: null })] };
  expect(toChatMedia(thumbOnly).path).toBe('/t/1.jpg');

  const clip = toChatMedia({ kind: 'clip', at: 38_000, endAt: 44_000, frames: [frame(38_000)] });
  expect(clip).toMatchObject({ kind: 'video', startAt: 35_000, endAt: 47_000, momentAt: 38_000 });

  const strip = toChatMedia({
    kind: 'strip',
    at: 3,
    frames: [frame(30), frame(10), frame(20, { path: null, thumb: null })],
  });
  expect(strip.kind).toBe('strip');
  expect(strip.frames?.map((f) => f.at)).toEqual([10, 30]);

  const link = toChatMedia({
    kind: 'photo',
    at: 9,
    sourceUrl: 'https://youtu.be/dQw4w9WgXcQ',
    tSec: 52,
    frames: [frame(9, { source: 'video', caption: 'Remember to buy oat milk' })],
  });
  expect(link.kind).toBe('link');
  expect(link.link).toMatchObject({ tSec: 52, passage: 'Remember to buy oat milk' });
});

test('"Not this one" moves to the next candidate and keeps the rest; none left gives null', () => {
  const c: ChatMedia = { momentAt: 3, kind: 'photo', path: 'c' };
  const b: ChatMedia = { momentAt: 2, kind: 'photo', path: 'b' };
  const a: ChatMedia = { momentAt: 1, kind: 'photo', path: 'a', place: 'Hall', alternates: [b, c] };
  const one = anotherOne(a)!;
  expect(one.path).toBe('b');
  expect(one.place).toBe('Hall');
  expect(one.alternates).toEqual([c]);
  const two = anotherOne(one)!;
  expect(two.path).toBe('c');
  expect(two.alternates).toBeUndefined();
  expect(anotherOne(two)).toBeNull();
});

test('strip caption and the screen-reader sentence', () => {
  const at = (h: number, m: number) => new Date(2026, 11, 5, h, m).getTime();
  const frames = [at(12, 1), at(12, 5), at(12, 9)].map((t) => ({ at: t, path: 'p' }));
  expect(stripCaption(frames)).toBe('3 pictures, 12:01 to 12:09');
  expect(stripCaption([frames[0]])).toBe('1 picture, 12:01');
  expect(stripCaption([])).toBe('');
  const now = at(18, 0);
  expect(mediaLabel({ momentAt: at(14, 32), kind: 'photo', place: 'Kitchen' }, now)).toBe(
    'Photo from 14:32, Kitchen',
  );
  expect(mediaLabel({ momentAt: at(14, 32), kind: 'video' }, now)).toBe('Clip from 14:32');
  expect(mediaLabel({ momentAt: 0, kind: 'strip', frames }, now)).toBe(
    'Pictures from 3 pictures, 12:01 to 12:09',
  );
  expect(
    mediaLabel({ momentAt: 0, kind: 'link', link: { url: 'u', tSec: 760, title: 'Walk' } }, now),
  ).toBe('Video passage, Walk, at 12:40');
});

test('expired video: the pictures inside the window, else the nearest, thinned evenly', () => {
  const stored = [10, 20, 30, 40, 50].map((at) => ({ at, path: `${at}` }));
  expect(framesForWindow(stored, 15, 45).map((f) => f.at)).toEqual([20, 30, 40]);
  // Nothing inside: the three nearest the middle, oldest first.
  expect(framesForWindow(stored, 100, 110).map((f) => f.at)).toEqual([30, 40, 50]);
  expect(framesForWindow([], 0, 10)).toEqual([]);
  const many = Array.from({ length: 40 }, (_, i) => ({ at: i, path: `${i}` }));
  const thin = framesForWindow(many, 0, 40, 8);
  expect(thin).toHaveLength(8);
  expect(thin[0].at).toBe(0);
  expect(thin[7].at).toBe(39);
});

test('a few pictures are a row oldest first; many are a grid newest first, a page at a time', () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ at: i * 10, path: `${i}` }));
  const few = stripLayout([...mk(5)].reverse());
  expect(few.layout).toBe('row');
  expect(few.shown.map((f) => f.at)).toEqual([0, 10, 20, 30, 40]);
  expect(stripLayout(mk(8)).layout).toBe('row');
  const many = stripLayout(mk(30));
  expect(many.layout).toBe('grid');
  expect(many.shown).toHaveLength(12);
  expect(many.shown[0].at).toBe(290);
  expect(many.more).toBe(18);
  expect(stripLayout(mk(30), 3)).toMatchObject({ more: 0 });
  expect(stripLayout(mk(30), 3).shown).toHaveLength(30);
});
