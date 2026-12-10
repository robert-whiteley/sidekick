import { AUTO_SEND_MS, autoSend, draftSummary, drafts, planLens, titleFor } from '@/engine/actions';
import { editedFields, readBackText } from '@/engine/readback-logic';
import { photoMime, sendToLens } from '@/integrations/lens';
import { LENS_UPLOAD_URL } from '@/web/search-engine';
import { LENS_TOOL, validateCall } from '@/engine/tools-logic';
import { PHOTO_CLUES_LINE } from '@/engine/prompts';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn() }));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/integrations/google-tasks', () => ({ syncGoogleTasks: async () => 0 }));
jest.mock('@/memory/followups', () => ({ onFollowupsChange: () => () => {} }));
jest.mock('@/integrations/native', () => ({
  integrationsNative: () => null,
  messageThreads: () => [],
  nowPlaying: () => null,
}));
jest.mock('@/integrations/lens', () => ({
  ...jest.requireActual('@/integrations/lens'),
  sendToLens: jest.fn(async () => ({ ok: true, note: 'x' })),
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ actionSend: 'instant' }) }));

describe('the Google Lens card', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    drafts.clear();
  });
  afterEach(() => jest.useRealTimers());

  it('shows a card that names Google Lens and waits for the tap, whatever the sending setting', async () => {
    const plan = planLens('file:///photos/train.jpg', new Date(0));
    if (plan.kind !== 'draft') throw new Error('expected a card');
    const d = plan.draft;
    expect(d.kind).toBe('lens');
    expect(titleFor(d)).toMatch(/Google Lens/);
    expect(draftSummary(d, 'instant')).toMatch(/sends the photo to Google Lens/);
    autoSend(d.id, 'instant');
    autoSend(d.id, 'countdown');
    await jest.advanceTimersByTimeAsync(AUTO_SEND_MS * 2);
    expect(drafts.get(d.id)?.status).toBe('draft');
    expect(readBackText(d)).toMatch(/Google Lens/);
    expect(editedFields(d, { kind: 'replace', text: 'x' })).toBeNull();
  });

  it('is a tool with no arguments', () => {
    expect(validateCall({ tool: 'lens_search', args: {} })).toEqual({ ok: true, args: {} });
  });
});

describe('handing the photo to Google Lens', () => {
  const real = jest.requireActual<typeof import('@/integrations/lens')>('@/integrations/lens');

  it('uses the share sheet, with the photo’s own type', async () => {
    const share = jest.fn(async () => true);
    const open = jest.fn(async () => {});
    const r = await real.sendToLens('file:///a/b.png', share, open);
    expect(share).toHaveBeenCalledWith('file:///a/b.png', 'image/png');
    expect(open).not.toHaveBeenCalled();
    expect(r.ok).toBe(true);
  });

  it('opens Google’s Lens page when there is no share sheet, and says so when nothing opens', async () => {
    const open = jest.fn(async () => {});
    expect((await real.sendToLens('file:///a.jpg', async () => false, open)).ok).toBe(true);
    expect(open).toHaveBeenCalledWith(LENS_UPLOAD_URL);
    const none = await real.sendToLens(
      'file:///a.jpg',
      async () => {
        throw new Error('x');
      },
      async () => {
        throw new Error('y');
      },
    );
    expect(none.ok).toBe(false);
  });

  it('guesses a photo’s type from its name', () => {
    expect(photoMime('file:///x.JPG?v=1')).toBe('image/jpeg');
    expect(photoMime('file:///x.webp')).toBe('image/webp');
    expect(photoMime('file:///x')).toBe('image/jpeg');
    expect(sendToLens).toBeDefined();
  });
});

describe('the Android hand-off goes to the Google app first', () => {
  const real = jest.requireActual<typeof import('@/integrations/lens')>('@/integrations/lens');

  it('uses the Google app when it takes the photo, and tells the person where', async () => {
    const share = jest.fn(async () => true);
    const open = jest.fn(async () => {});
    const r = await real.sendToLens('file:///a.jpg', share, open, async () => 'google');
    expect(r).toEqual({ ok: true, note: real.LENS_NOTES.google });
    expect(share).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it('falls back to the phone’s share sheet, then the browser, never failing loudly', async () => {
    const open = jest.fn(async () => {});
    expect(
      (
        await real.sendToLens(
          'file:///a.jpg',
          async () => true,
          open,
          async () => 'sheet',
        )
      ).note,
    ).toBe(real.LENS_NOTES.sheet);
    const viaSheet = jest.fn(async () => true);
    await real.sendToLens('file:///a.jpg', viaSheet, open, async () => false);
    expect(viaSheet).toHaveBeenCalled();
    const thrown = await real.sendToLens(
      'file:///a.jpg',
      async () => false,
      open,
      async () => {
        throw new Error('no native');
      },
    );
    expect(thrown.note).toBe(real.LENS_NOTES.browser);
    expect(open).toHaveBeenCalledWith(LENS_UPLOAD_URL);
  });
});

describe('a photo of a place it cannot name', () => {
  it('is answered from its visible clues and offers Google Lens; the tool covers the place too', async () => {
    expect(PHOTO_CLUES_LINE).toMatch(/signs and their language, buildings/);
    expect(PHOTO_CLUES_LINE).toMatch(/name the clues/);
    expect(PHOTO_CLUES_LINE).toMatch(/Google Lens can search the photo/);
    expect(LENS_TOOL.desc).toMatch(/place in it/);
    expect(LENS_TOOL.desc).toMatch(/reverse image search/);
    expect(draftSummary(planLensDraft(), 'instant')).toMatch(
      /DuckDuckGo has no reverse image search/,
    );
    // The app uploads nothing itself: the card says the photo goes out only on the tap.
    expect(draftSummary(planLensDraft(), 'instant')).toMatch(/Tap Search with Google Lens/);
  });
});

function planLensDraft() {
  const plan = planLens('file:///photos/street.jpg', new Date(0));
  if (plan.kind !== 'draft') throw new Error('expected a card');
  return plan.draft;
}
