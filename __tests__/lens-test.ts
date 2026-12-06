import { AUTO_SEND_MS, autoSend, draftSummary, drafts, planLens, titleFor } from '@/engine/actions';
import { editedFields, readBackText } from '@/engine/readback-logic';
import { photoMime, sendToLens } from '@/integrations/lens';
import { LENS_UPLOAD_URL } from '@/web/search-engine';
import { validateCall } from '@/engine/tools-logic';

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
