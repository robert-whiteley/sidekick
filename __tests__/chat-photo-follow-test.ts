import { followsChatPhoto, supersededByPhoto } from '@/engine/chat-photo-follow';
import { cutOffAnswer, CUT_OFF_MARK } from '@/engine/cut-off';
import { uniquePictures } from '@/memory/recall-logic';

const base = {
  continuesChat: true,
  usedPicture: true,
  pictureKept: true,
  photoNow: false,
  liveCamera: false,
  isolated: false,
};

describe('a reply about the photo just posted', () => {
  it('"Is there a red one, and what colours are they?" stays with that photo, no recall', () => {
    expect(followsChatPhoto(base)).toBe(true);
  });
  it('is not taken when it is a new request, there is no picture, or the camera is live', () => {
    expect(followsChatPhoto({ ...base, continuesChat: false })).toBe(false);
    expect(followsChatPhoto({ ...base, usedPicture: false })).toBe(false);
    expect(followsChatPhoto({ ...base, pictureKept: false })).toBe(false);
    expect(followsChatPhoto({ ...base, photoNow: true })).toBe(false);
    expect(followsChatPhoto({ ...base, liveCamera: true })).toBe(false);
    expect(followsChatPhoto({ ...base, isolated: true })).toBe(false);
  });
});

describe('recalled pictures', () => {
  it('each picture is shown once', () => {
    expect(uniquePictures(['/a.jpg', '/a.jpg', '/b.jpg', '/a.jpg', ''])).toEqual([
      '/a.jpg',
      '/b.jpg',
    ]);
  });
});

describe('an answer talked over', () => {
  it('is kept with what was said, marked as cut off', () => {
    expect(cutOffAnswer('The bridge was built in ')).toBe(`The bridge was built in${CUT_OFF_MARK}`);
    expect(cutOffAnswer('  ')).toBe('');
  });
});

// The same rule for every kind of thing posted in the chat (photos, files, documents, audio,
// video, links): while it is attached, a question about it is never sent to the phone's
// memory or search tools, and each kind is named for the model.
describe('every attachment kind stays the subject of its follow-ups', () => {
  const kinds = [
    'pdf',
    'text',
    'sheet',
    'audio',
    'video',
    'image',
    'file',
    'page',
    'selection',
    'set',
  ] as const;
  it.each(kinds)('%s: named for the model, and memory tools are not offered with it', (kind) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { docLabel } =
      require('@/engine/shared-doc-logic') as typeof import('@/engine/shared-doc-logic');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { NOT_WITH_FILE } =
      require('@/engine/decide-logic') as typeof import('@/engine/decide-logic');
    expect(docLabel({ kind, name: 'x', at: 1 }).length).toBeGreaterThan(3);
    for (const tool of ['find_on_phone', 'look', 'last_photo', 'recap'])
      expect(NOT_WITH_FILE.has(tool)).toBe(true);
  });
});

describe('supersededByPhoto', () => {
  const set = { kind: 'set', at: 100, photos: ['a', 'b'], sections: [{}, {}] };
  it('a photo-only set is not the subject once a newer photo is sent', () => {
    expect(supersededByPhoto(set, 200)).toBe(true);
    expect(supersededByPhoto({ kind: 'image', at: 100 }, 200)).toBe(true);
  });
  it('a photo sent before the set leaves it', () => {
    expect(supersededByPhoto(set, 50)).toBe(false);
    expect(supersededByPhoto(null, 200)).toBe(false);
  });
  it('a set with a file in it, and every other kind, stays until closed', () => {
    expect(supersededByPhoto({ ...set, sections: [{}, {}, {}] }, 200)).toBe(false);
    for (const kind of ['pdf', 'text', 'sheet', 'audio', 'video', 'file', 'page', 'selection'])
      expect(supersededByPhoto({ kind, at: 100 }, 200)).toBe(false);
  });
});
