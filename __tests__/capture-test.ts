/**
 * The capture inbox ("Remember this"): how a capture is stored and read back, what the follow-up
 * pass sees of it, what a share offers to keep, and the note tool's `keep` (off the record,
 * clipboard switch, pictures sent in the chat).
 */
import {
  captureForFollowups,
  captureText,
  CAPTURE_MAX_CHARS,
  hasContent,
  parseCapture,
  sameCapture,
} from '@/memory/capture-logic';
import { followupLineText } from '@/memory/followup-logic';
import { keepableShare } from '@/engine/share-in';
import { keepThis, savedReply } from '@/engine/capture-tool';
import { toolByName, validateCall } from '@/engine/tools-logic';

const mockSave = jest.fn();
jest.mock('@/memory/capture', () => ({ saveCapture: (c: unknown) => mockSave(c) }));
let mockClip: string | null = 'copied words';
let mockSwitch = true;
jest.mock('@/integrations/prefs', () => ({ isOn: () => mockSwitch }));
jest.mock('@/integrations/native', () => ({
  integrationsNative: () => ({ clipboardText: () => mockClip }),
}));

beforeEach(() => {
  mockSave.mockReset();
  mockSave.mockResolvedValue({ ok: true, id: 7, again: false });
  mockClip = 'copied words';
  mockSwitch = true;
});

describe('capture text', () => {
  it('names where it came from, then the note, the link and the words', () => {
    const t = captureText({
      source: 'share',
      text: 'Table for four at Nori on Friday 7pm https://nori.example/book',
      note: 'Sam’s birthday',
    });
    expect(t.split('\n')).toEqual([
      'Saved (shared)',
      'Sam’s birthday',
      'Table for four at Nori on Friday 7pm https://nori.example/book',
    ]);
  });
  it('puts a link that is not in the words on its own line', () => {
    expect(captureText({ source: 'share', text: 'good read', url: 'https://a.example/x' })).toBe(
      'Saved (shared)\nhttps://a.example/x\ngood read',
    );
  });
  it('keeps a bounded amount of text', () => {
    const t = captureText({ source: 'clipboard', text: 'x'.repeat(CAPTURE_MAX_CHARS * 2) });
    expect(t.length).toBeLessThan(CAPTURE_MAX_CHARS + 40);
  });
  it('has content with words, a note, a link or a picture, and not otherwise', () => {
    expect(hasContent({ source: 'typed', text: '  ' })).toBe(false);
    expect(hasContent({ source: 'typed' })).toBe(false);
    expect(hasContent({ source: 'screenshot', imagePath: '/c/a.jpg' })).toBe(true);
    expect(hasContent({ source: 'typed', note: 'x' })).toBe(true);
  });
  it('reads back what it wrote, with a picture’s own words', () => {
    const p = parseCapture(
      captureText({ source: 'screenshot', note: 'Flight' }) + '\nRead: "BA 245 departs 07:50"',
    );
    expect(p.source).toBe('screenshot');
    expect(p.title).toBe('Flight');
    expect(p.body).toContain('BA 245');
    const bare = parseCapture('Saved (shared)\nRead: "Open Tue to Sun"');
    expect(bare.title).toBe('Open Tue to Sun');
    expect(parseCapture('Saved (voice note)\nbuy milk').source).toBe('voice');
  });
  it('treats the same words twice as the same capture', () => {
    expect(sameCapture('A  b', 'a B')).toBe(true);
    expect(sameCapture('a', 'b')).toBe(false);
  });
});

describe('reminders from a capture', () => {
  it('the follow-up pass reads the words, not the line saying where they came from', () => {
    const t = captureText({ source: 'share', text: 'Parents evening is on Thursday at 5' });
    expect(captureForFollowups(t)).toBe('Parents evening is on Thursday at 5');
    expect(followupLineText('capture', t)).toBe('Parents evening is on Thursday at 5');
  });
  it('has nothing to read in a picture with no words yet', () => {
    expect(followupLineText('capture', 'Saved (screenshot)')).toBeNull();
  });
});

describe('what a share offers to keep', () => {
  const at = 1;
  it('keeps text, a link, a selection and a picture; not a file or a recording', () => {
    expect(keepableShare({ text: 'hello', at })).toEqual({ source: 'share', text: 'hello' });
    expect(keepableShare({ text: 'https://x.example/a', subject: 'A page', at })).toEqual({
      source: 'share',
      text: 'A page\nhttps://x.example/a',
    });
    expect(keepableShare({ selection: 'chosen words', at })).toEqual({
      source: 'share',
      text: 'chosen words',
    });
    expect(keepableShare({ imagePath: '/cache/a.jpg', at })).toMatchObject({
      source: 'share',
      imagePath: '/cache/a.jpg',
    });
    expect(keepableShare({ filePath: '/cache/a.pdf', mime: 'application/pdf', at })).toBeNull();
    expect(keepableShare({ fileError: 'big.zip', at })).toBeNull();
  });
});

describe('the note tool keeps what was sent, shared or copied', () => {
  it('is a choice of the note tool, with what is kept', () => {
    const tool = toolByName('note')!;
    expect(tool.args.do.values).toContain('keep');
    expect(tool.args.of.values).toEqual(['said', 'attached', 'copied']);
    const v = validateCall({ tool: 'note', args: { do: 'keep', of: 'copied' } });
    expect(v.ok).toBe(true);
  });
  it('keeps the words it is given', async () => {
    const r = await keepThis(
      { text: 'locker 14 is mine', title: '', of: 'said' },
      undefined,
      false,
    );
    expect(mockSave).toHaveBeenCalledWith({ source: 'typed', text: 'locker 14 is mine', note: '' });
    expect(r.done).toBe(true);
    expect(r.links?.[0].open).toBe('href:/memory?tab=inbox');
  });
  it('keeps the picture sent in the chat', async () => {
    await keepThis(
      { text: '', title: 'receipt', of: 'attached' },
      { photo: '/cache/p.jpg' },
      false,
    );
    expect(mockSave).toHaveBeenCalledWith({
      source: 'share',
      imagePath: '/cache/p.jpg',
      text: '',
      note: 'receipt',
    });
  });
  it('keeps the clipboard only when the clipboard switch is on', async () => {
    await keepThis({ text: '', title: '', of: 'copied' }, undefined, false);
    expect(mockSave).toHaveBeenCalledWith({ source: 'clipboard', text: 'copied words', note: '' });
    mockSave.mockClear();
    mockSwitch = false;
    const off = await keepThis({ text: '', title: '', of: 'copied' }, undefined, false);
    expect(off.text).toMatch(/clipboard is off/i);
    expect(mockSave).not.toHaveBeenCalled();
    mockSwitch = true;
    mockClip = '  ';
    expect((await keepThis({ text: '', title: '', of: 'copied' }, undefined, false)).text).toMatch(
      /nothing copied/i,
    );
  });
  it('keeps nothing off the record', async () => {
    const r = await keepThis({ text: 'secret', title: '', of: 'said' }, undefined, true);
    expect(mockSave).not.toHaveBeenCalled();
    expect(r.text).toMatch(/off the record/i);
  });
  it('says plainly when the store refuses', () => {
    expect(savedReply({ ok: false, why: 'storage-full' }).text).toMatch(/out of space/);
    expect(savedReply({ ok: false, why: 'empty' }).text).toMatch(/What should I keep/);
    expect(savedReply({ ok: true, id: 1, again: true }).text).toMatch(/already/);
  });
});
