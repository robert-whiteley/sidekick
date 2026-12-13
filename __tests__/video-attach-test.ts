import { composerChips, sentFile, attachmentTitle } from '@/features/ask/composer-attachments';
import type { Attachment } from '@/engine/shared-doc-logic';
import {
  durationLabel,
  LONG_VIDEO_MS,
  thumbnailAt,
  VERY_LONG_VIDEO_MS,
  videoPlan,
  videoSummary,
} from '@/engine/video-attach-logic';

const video: Attachment = {
  kind: 'video',
  name: 'dog.mp4',
  at: 5,
  durationMs: 125_000,
  thumbPath: '/c/thumb.jpg',
  playPath: '/c/dog.mp4',
  recordingId: 'rec5',
  progress: 0.4,
};

describe('a video waiting in the composer', () => {
  test('is a still with its length and the reading progress', () => {
    const [chip] = composerChips(null, video);
    expect(chip).toMatchObject({
      kind: 'video',
      path: '/c/thumb.jpg',
      duration: '2:05',
      detail: 'Reading… 40%',
      label: 'Video · dog.mp4',
    });
  });
  test('without a still it is a plain file chip', () => {
    const [chip] = composerChips(null, { ...video, thumbPath: undefined });
    expect(chip.kind).toBe('file');
  });
  test('a video that failed to open shows its error as a file', () => {
    const [chip] = composerChips(null, { ...video, error: 'no' });
    expect(chip).toMatchObject({ kind: 'file', detail: 'no' });
  });
  test('one of several keeps its still too', () => {
    const chips = composerChips(null, null, [
      { key: 'x1', input: { kind: 'file', attachment: video } },
    ]);
    expect(chips[0].kind).toBe('video');
  });
});

describe('a video sent', () => {
  test('keeps what the bubble needs to show and play it', () => {
    expect(sentFile(video)).toEqual({
      kind: 'video',
      name: 'dog.mp4',
      label: attachmentTitle(video),
      thumbPath: '/c/thumb.jpg',
      durationMs: 125_000,
      playPath: '/c/dog.mp4',
    });
  });
  test('a document keeps only its words', () => {
    expect(sentFile({ kind: 'pdf', name: 'a.pdf', at: 1 })).toEqual({
      kind: 'pdf',
      name: 'a.pdf',
      label: 'PDF · a.pdf',
    });
  });
});

describe('how much of a video is looked at on a phone', () => {
  test('a short video gets the full set', () => {
    expect(videoPlan(60_000)).toEqual({ screenMax: 48, pictureMax: 90, long: false });
  });
  test('a long video gets fewer, and a very long one a handful', () => {
    expect(videoPlan(LONG_VIDEO_MS)).toEqual({ screenMax: 24, pictureMax: 0, long: true });
    expect(videoPlan(VERY_LONG_VIDEO_MS)).toEqual({ screenMax: 8, pictureMax: 0, long: true });
  });
  test('an unknown length is treated as short', () => {
    expect(videoPlan(0).long).toBe(false);
  });
  test('lengths are m:ss and the thumbnail is a moment in', () => {
    expect(durationLabel(125_000)).toBe('2:05');
    expect(durationLabel(3_725_000)).toBe('1:02:05');
    expect(thumbnailAt(10_000)).toBe(1000);
    expect(thumbnailAt(1500)).toBe(750);
    expect(thumbnailAt(0)).toBe(0);
  });
});

describe('the summary kept per video', () => {
  test('has its length, what is seen, the text on screen and how the speech starts and ends', () => {
    const lines = Array.from({ length: 8 }, (_, i) => `[0:${10 + i}] Speaker 1: line ${i}`).join(
      '\n',
    );
    const s = videoSummary({
      name: 'dog.mp4',
      durationMs: 125_000,
      frameNotes: 'A dog runs on a beach.',
      screenText: '[0:38] PERMIT HOLDERS ONLY',
      text: lines,
    });
    expect(s).toContain('Video "dog.mp4" (2:05 long).');
    expect(s).toContain('Seen: A dog runs on a beach.');
    expect(s).toContain('Text on screen: [0:38] PERMIT HOLDERS ONLY');
    expect(s).toContain('[0:10] Speaker 1: line 0');
    expect(s).toContain('line 7');
    expect(s).not.toContain('line 4');
  });
  test('says so when nobody speaks, and stays short for a long transcript', () => {
    expect(videoSummary({ name: 'x.mp4' })).toContain('Nobody speaks');
    const long = Array.from({ length: 500 }, (_, i) => `[${i}:00] A: ${'word '.repeat(30)}`).join(
      '\n',
    );
    expect(
      videoSummary({ name: 'x', text: long, frameNotes: 'z'.repeat(5000) }).length,
    ).toBeLessThan(1700);
  });
});
