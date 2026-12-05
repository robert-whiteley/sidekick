import {
  addPhoto,
  attachmentTitle,
  composerChips,
  MAX_PHOTOS,
  photoChipIndex,
  photoPaths,
  questionForEmpty,
  removePhoto,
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

describe('several photos, one question', () => {
  const first = { path: '/c/a.jpg', at: 1, from: 'camera' as const };
  const second = { path: '/p/b.jpg', at: 2, from: 'picked' as const };
  const third = { path: '/c/c.jpg', at: 3, from: 'camera' as const };

  it('a second photo is added after the first, each with its own chip to remove', () => {
    const two = addPhoto(addPhoto(null, first).photo, second).photo;
    expect(photoPaths(two)).toEqual(['/c/a.jpg', '/p/b.jpg']);
    const chips = composerChips(two, null);
    expect(chips.map((c) => c.label)).toEqual(['Photo 1', 'Picture 2']);
    expect(chips.map((c) => photoChipIndex(c.key))).toEqual([0, 1]);
    expect(photoChipIndex('f5')).toBeNull();
    // The same photo attached twice is still one.
    expect(photoPaths(addPhoto(two, second).photo)).toHaveLength(2);
  });

  it('removing one keeps the others in order; a shutter photo that goes is deleted', () => {
    const three = addPhoto(addPhoto(first, second).photo, third).photo;
    const left = removePhoto(three, 0);
    expect(left.dropped).toBe('/c/a.jpg');
    expect(photoPaths(left.photo)).toEqual(['/p/b.jpg', '/c/c.jpg']);
    expect(left.photo?.from).toBe('picked');
    // A picked picture is the user's own file: never deleted.
    expect(removePhoto(three, 1).dropped).toBeNull();
    expect(removePhoto(first, 0)).toEqual({ photo: null, dropped: '/c/a.jpg' });
  });

  it("full: one more takes the last one's place", () => {
    let waiting = addPhoto(null, first).photo;
    for (let i = 0; i < MAX_PHOTOS + 2; i++)
      waiting = addPhoto(waiting, { path: `/c/n${i}.jpg`, at: 10 + i, from: 'camera' }).photo;
    expect(photoPaths(waiting)).toHaveLength(MAX_PHOTOS);
    expect(photoPaths(waiting).at(-1)).toBe(`/c/n${MAX_PHOTOS + 1}.jpg`);
    const full = addPhoto(waiting, second);
    expect(full.dropped).toBe(`/c/n${MAX_PHOTOS + 1}.jpg`);
  });

  it('Try again gets every photo the message went with', () => {
    const media = [
      { kind: 'photo', path: '/a.jpg', momentAt: 7 },
      { kind: 'photo', path: '/gone.jpg', momentAt: 7 },
      { kind: 'photo', path: '/b.jpg', momentAt: 7 },
    ];
    expect(photoPaths(sentPhoto(media, (p) => p !== '/gone.jpg'))).toEqual(['/a.jpg', '/b.jpg']);
    expect(sentPhoto([{ kind: 'photo', path: '/gone.jpg', momentAt: 7 }], () => false)).toBeNull();
  });
});
