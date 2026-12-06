import {
  attachmentTitle,
  composerChips,
  questionForEmpty,
  sentFile,
  sentPhoto,
} from '@/features/ask/composer-attachments';
import type { Attachment } from '@/engine/shared-doc-logic';

const pdf: Attachment = { kind: 'pdf', name: 'notes.pdf', at: 5, text: 'The notes.' };
const Q = { camera: 'What am I looking at?', picked: "What's in this picture?", file: 'Summarise' };

describe('what waits in the composer until Send', () => {
  it('a photo is a thumbnail chip; a file a chip with its kind and name', () => {
    expect(composerChips({ path: '/c/a.jpg', at: 1, from: 'camera' }, null)).toEqual([
      { key: 'p1', kind: 'photo', label: 'Photo', path: '/c/a.jpg' },
    ]);
    expect(composerChips(null, pdf)).toEqual([
      { key: 'f5', kind: 'file', label: 'PDF · notes.pdf', detail: undefined },
    ]);
    expect(composerChips(null, null)).toEqual([]);
  });

  it('one at a time: a waiting photo is the chip, not a file beside it', () => {
    expect(composerChips({ path: '/c/a.jpg', at: 1, from: 'picked' }, pdf)).toHaveLength(1);
  });

  it('a recording still being read shows its progress; a file that failed, why', () => {
    const rec: Attachment = {
      kind: 'audio',
      name: 'talk.m4a',
      at: 2,
      recordingId: 'r',
      progress: 0.42,
    };
    expect(composerChips(null, rec)[0]).toMatchObject({
      label: 'Recording · talk.m4a',
      detail: 'Reading… 42%',
    });
    expect(composerChips(null, { ...pdf, error: "Couldn't read it." })[0].detail).toBe(
      "Couldn't read it.",
    );
  });

  it('Send with no words asks the plain question for what is attached, else nothing', () => {
    expect(questionForEmpty({ path: 'x', at: 1, from: 'camera' }, null, Q)).toBe(Q.camera);
    expect(questionForEmpty({ path: 'x', at: 1, from: 'picked' }, pdf, Q)).toBe(Q.picked);
    expect(questionForEmpty(null, pdf, Q)).toBe(Q.file);
    expect(questionForEmpty(null, null, Q)).toBe('');
  });

  it('a sent file keeps a chip with its kind and name', () => {
    expect(sentFile(pdf)).toEqual({ kind: 'pdf', name: 'notes.pdf', label: 'PDF · notes.pdf' });
    expect(
      attachmentTitle({ kind: 'sheet', name: 'a.xlsx', at: 1, typeLabel: 'Spreadsheet' }),
    ).toBe('Spreadsheet · a.xlsx');
  });
});

describe('Try again with a photo', () => {
  it("the question's photo goes with it again, while its file is there", () => {
    const media = [
      { momentAt: 3, kind: 'video' as const, path: '/v.mp4' },
      { momentAt: 7, kind: 'photo' as const, path: '/c/receipt.jpg' },
    ];
    expect(sentPhoto(media, () => true)).toEqual({
      path: '/c/receipt.jpg',
      at: 7,
      from: 'picked',
    });
    expect(sentPhoto(media, () => false)).toBeNull();
    expect(sentPhoto(undefined, () => true)).toBeNull();
    expect(sentPhoto([{ momentAt: 1, kind: 'photo' }], () => true)).toBeNull();
  });
});
