import { handOffPage, takePageHandoff, watchPageHandoff } from '@/engine/browser-handoff';
import { sharedKind } from '@/engine/share-in';
import { attachmentFor } from '@/engine/shared-doc';

jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));

const page = { url: 'https://example.org/a', title: 'A page', text: 'Some text of the page.' };

describe('from the browser to the chat', () => {
  it('a page waits until the chat takes it, once', () => {
    handOffPage({ ...page, question: 'q' });
    expect(takePageHandoff()?.question).toBe('q');
    expect(takePageHandoff()).toBeNull();
  });
  it('the chat watching gets it at once and a waiting one on start', () => {
    handOffPage({ ...page, question: 'waiting' });
    const got: string[] = [];
    const stop = watchPageHandoff((p) => got.push(p.question));
    handOffPage({ ...page, question: 'live' });
    stop();
    handOffPage({ ...page, question: 'later' });
    expect(got).toEqual(['waiting', 'live']);
    takePageHandoff();
  });
  it('becomes the chat’s web page attachment with its text already read', async () => {
    const item = { page, question: 'how big?', at: 5 };
    expect(sharedKind(item)).toBe('link');
    const a = await attachmentFor(item);
    expect(a).toMatchObject({
      kind: 'page',
      name: 'A page',
      url: 'https://example.org/a',
      text: 'Some text of the page.',
    });
  });
});
