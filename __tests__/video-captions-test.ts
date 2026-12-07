import {
  chunkCues,
  chunksFromText,
  chunksText,
  clockMs,
  dedupeCues,
  parseCues,
  timestampMs,
} from '@/video/captions';
import { captionLadder } from '@/video/ladder';
import { linkAt, openAtLink, timeNamed, youtubeId } from '@/video/links';

// SK-WALK-01's captions (the plan's ground truth): the times are what the answers must name.
const SRT = `1
00:00:03,000 --> 00:00:06,500
Okay, I am turning left, past the school.

2
00:00:26,000 --> 00:00:29,000
That is a lovely old oak tree over there.

3
00:00:52,000 --> 00:00:57,000
Remember to buy oat milk, and call Priya at five o'clock.

4
00:01:06,000 --> 00:01:09,500
I think the dentist is just ahead on the right.
`;

describe('caption files become cues with their times', () => {
  test('SRT and WebVTT', () => {
    const c = parseCues(SRT);
    expect(c.map((x) => x.startMs)).toEqual([3000, 26000, 52000, 66000]);
    expect(c[2]).toEqual({
      startMs: 52000,
      endMs: 57000,
      text: 'Remember to buy oat milk, and call Priya at five o’clock.'.replace('’', "'"),
    });
    const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.500 align:start\n<c.x>Hello</c> &amp; hi\n';
    expect(parseCues(vtt)).toEqual([{ startMs: 1000, endMs: 2500, text: 'Hello & hi' }]);
  });

  test('YouTube JSON3 and XML', () => {
    const j = JSON.stringify({
      events: [
        { tStartMs: 1500, dDurationMs: 2000, segs: [{ utf8: 'oat ' }, { utf8: 'milk' }] },
        { tStartMs: 4000 },
        { tStartMs: 5000, dDurationMs: 1000, segs: [{ utf8: '\n' }] },
      ],
    });
    expect(parseCues(j)).toEqual([{ startMs: 1500, endMs: 3500, text: 'oat milk' }]);
    const x = '<transcript><text start="12.5" dur="3">it&amp;#39;s here</text></transcript>';
    expect(parseCues(x)).toEqual([{ startMs: 12500, endMs: 15500, text: "it's here" }]);
    const p = '<timedtext><body><p t="2000" d="1500">Hi <s>there</s></p></body></timedtext>';
    expect(parseCues(p)).toEqual([{ startMs: 2000, endMs: 3500, text: 'Hi there' }]);
  });

  test('nothing that is not a caption gives cues', () => {
    expect(parseCues('')).toEqual([]);
    expect(parseCues('<html>Sign in</html>')).toEqual([]);
    expect(parseCues('{"nope":1}')).toEqual([]);
    expect(parseCues('{broken')).toEqual([]);
  });

  test('rolling captions keep each new word once, in time order', () => {
    const rolled = dedupeCues([
      { startMs: 2000, endMs: 3000, text: 'we add the flour and then' },
      { startMs: 0, endMs: 2000, text: 'we add the flour' },
      { startMs: 2000, endMs: 3000, text: 'we add the flour and then' },
    ]);
    expect(rolled.map((c) => c.text)).toEqual(['we add the flour', 'and then']);
  });

  test('times read and print', () => {
    expect(timestampMs('01:02:03.500')).toBe(3_723_500);
    expect(timestampMs('02:03,250')).toBe(123_250);
    expect(clockMs(52_000)).toBe('0:52');
    expect(clockMs(760_000)).toBe('12:40');
    expect(clockMs(3_723_000)).toBe('1:02:03');
  });
});

describe('chunks of about half a minute', () => {
  test('cut by time and by length, with the start of each', () => {
    const cues = parseCues(SRT);
    const chunks = chunkCues(cues);
    // 3 s and 26 s share a chunk, and the second keeps its own mark.
    expect(chunks.map((c) => c.startMs)).toEqual([3000, 52000]);
    expect(chunks[0].text).toContain('[0:26] That is a lovely old oak tree');
    const dense = Array.from({ length: 70 }, (_, i) => ({
      startMs: i * 1000,
      endMs: i * 1000 + 900,
      text: `line ${i}`,
    }));
    const d = chunkCues(dense);
    expect(d.map((c) => c.startMs)).toEqual([0, 30000, 60000]);
    expect(chunkCues([], 30000)).toEqual([]);
    const long = chunkCues([
      { startMs: 0, endMs: 1, text: 'a'.repeat(300) },
      { startMs: 1000, endMs: 2, text: 'b'.repeat(300) },
    ]);
    expect(long).toHaveLength(2);
  });

  test('saved as marked lines and read back', () => {
    const chunks = chunkCues(parseCues(SRT));
    const text = chunksText(chunks);
    expect(text.split('\n')[1]).toBe(
      "[0:52] Remember to buy oat milk, and call Priya at five o'clock. [1:06] I think the dentist is just ahead on the right.",
    );
    expect(chunksFromText(text).map((c) => c.startMs)).toEqual([3000, 52000]);
    expect(chunksFromText('no marks here')).toEqual([]);
  });
});

describe('the caption ladder', () => {
  const logs: string[] = [];
  beforeEach(() => {
    logs.length = 0;
    jest.spyOn(console, 'log').mockImplementation((l: string) => void logs.push(l));
  });
  afterEach(() => jest.restoreAllMocks());

  test('falls through in order, a step that throws or is empty counts as nothing', async () => {
    const order: string[] = [];
    const step = (name: string, v: string | null | Error) => ({
      name,
      run: async () => {
        order.push(name);
        if (v instanceof Error) throw v;
        return v;
      },
    });
    const r = await captionLadder([
      step('player', ''),
      step('transcript', new Error('x')),
      step('file', SRT),
      step('late', SRT),
    ]);
    expect(order).toEqual(['player', 'transcript', 'file']);
    expect(r.via).toBe('file');
    expect(r.cues).toHaveLength(4);
    expect(logs[0]).toMatch(/^\[video\] captions via=file lines=4 in \d+ ms$/);
  });

  test('no step gives captions: none, logged', async () => {
    const r = await captionLadder([{ name: 'player', run: async () => '<html></html>' }]);
    expect(r).toEqual({ via: 'none', cues: [] });
    expect(logs[0]).toMatch(/via=none lines=0/);
  });
});

describe('links that open a video at a time', () => {
  test('YouTube addresses of every kind give one id', () => {
    for (const u of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5',
      'https://youtu.be/dQw4w9WgXcQ?si=x',
      'https://m.youtube.com/shorts/dQw4w9WgXcQ',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ',
    ])
      expect(youtubeId(u)).toBe('dQw4w9WgXcQ');
    expect(youtubeId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(youtubeId('https://example.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(youtubeId('not a url')).toBeNull();
  });

  test('the link at a second', () => {
    expect(linkAt('https://www.youtube.com/watch?v=dQw4w9WgXcQ', 760)).toBe(
      'https://youtu.be/dQw4w9WgXcQ?t=760',
    );
    expect(linkAt('https://youtu.be/dQw4w9WgXcQ', 0)).toBe('https://youtu.be/dQw4w9WgXcQ');
    expect(linkAt('https://cdn.example.com/walk.mp4', 52.9)).toBe(
      'https://cdn.example.com/walk.mp4#t=52',
    );
    expect(linkAt('https://vimeo.com/12345', 61)).toBe('https://vimeo.com/12345#t=61s');
    expect(linkAt('https://example.com/post/video', 61)).toBe('https://example.com/post/video');
    expect(linkAt('mailto:a@b.c', 5)).toBe('mailto:a@b.c');
  });

  test('the time an answer names', () => {
    expect(timeNamed('They say it at [0:52].')).toBe(52);
    expect(timeNamed('around 12:40 and again at 20:05')).toBe(760);
    expect(timeNamed('at 1:02:03 exactly')).toBe(3723);
    expect(timeNamed('at 5 o’clock, 10:75 is no time')).toBeNull();
    expect(timeNamed('The ratio was 3:1:2')).toBeNull();
    expect(timeNamed('no time')).toBeNull();
  });

  test('"Open at" for an answer about a video', () => {
    expect(openAtLink('Priya is mentioned at [0:52].', 'https://youtu.be/dQw4w9WgXcQ')).toEqual({
      label: 'Open at 0:52',
      href: 'https://youtu.be/dQw4w9WgXcQ?t=52',
    });
    expect(openAtLink('Nothing about that.', 'https://youtu.be/dQw4w9WgXcQ')).toBeNull();
  });
});

describe('a picture every few seconds, read for the text on screen', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { sampleTimes, screenTextLines } = require('@/video/timeline');

  test('times: every 5 s, wider spread for a long video, none for an unknown length', () => {
    expect(sampleTimes(90_000)).toHaveLength(18);
    expect(sampleTimes(90_000)[0]).toBe(2500);
    expect(sampleTimes(3 * 3600_000)).toHaveLength(48);
    expect(sampleTimes(3 * 3600_000).at(-1)).toBeLessThan(3 * 3600_000);
    expect(sampleTimes(2000)).toEqual([1000]);
    expect(sampleTimes(0)).toEqual([]);
    expect(sampleTimes(NaN)).toEqual([]);
  });

  test('a sign that stays on screen is listed once, with the time it first appears', () => {
    const t = screenTextLines([
      { atMs: 42_500, text: 'PERMIT HOLDERS ONLY\n8AM - 6PM MON - SAT' },
      { atMs: 12_500, text: 'OAKWOOD PRIMARY SCHOOL' },
      { atMs: 17_500, text: 'Oakwood  Primary school' },
      { atMs: 22_500, text: null },
      { atMs: 27_500, text: 'OAKWOOD PRIMARY SCHOOL' },
    ]);
    expect(t.split('\n')).toEqual([
      '[0:12] OAKWOOD PRIMARY SCHOOL',
      '[0:27] OAKWOOD PRIMARY SCHOOL',
      '[0:42] PERMIT HOLDERS ONLY 8AM - 6PM MON - SAT',
    ]);
  });
});

test('a video as text puts the on-screen text between the pictures and the speech', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { videoText } = require('@/engine/shared-doc-logic');
  const t = videoText({
    frameNotes: '[0:10] a path',
    screenText: '[0:12] OAKWOOD PRIMARY SCHOOL',
    text: '[0:03] Speaker 1: hello',
    noSpeech: false,
  });
  expect(t.indexOf('Text on screen')).toBeGreaterThan(t.indexOf('What is seen'));
  expect(t.indexOf('Text on screen')).toBeLessThan(t.indexOf('What is said'));
  expect(videoText({ noSpeech: true })).toContain("can't be read");
});

describe('a video link as text', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { videoLinkText, NO_WORDS_NOTE } = require('@/video/link-video');

  test('the page, then what is said with its times, then the text on screen', () => {
    const t = videoLinkText({
      base: 'Video: Walk\nBy: A',
      cues: parseCues(SRT),
      screen: [{ atMs: 12_500, text: 'OAKWOOD PRIMARY SCHOOL' }],
    });
    expect(t.indexOf('Video: Walk')).toBe(0);
    expect(t.indexOf('[0:03] Okay')).toBeGreaterThan(t.indexOf('Video: Walk'));
    expect(t).toContain("[0:52] Remember to buy oat milk, and call Priya at five o'clock.");
    expect(t.indexOf('Text on screen')).toBeGreaterThan(t.indexOf('[0:52]'));
    expect(t).toContain('[0:12] OAKWOOD PRIMARY SCHOOL');
    expect(videoLinkText({ base: 'Video: Walk', cues: [], screen: [] })).toBe('Video: Walk');
    expect(NO_WORDS_NOTE).toMatch(/could not get the words/);
  });
});
