/**
 * The article's picture under an answer (LeadPictureView, MessageBubble): one element for the
 * picture with its title, and the credit as a link to the picture's own page.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import type { ChatMessage } from '@/features/ask/chat-logic';
import { MessageBubble } from '@/features/ask/MessageBubble';
import { LIGHT } from '@/features/ask/theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/ask/share-chat', () => ({ shareAsPdf: jest.fn() }));
jest.mock('@/memory/gallery', () => ({ openOriginal: jest.fn() }));
jest.mock('@/features/ask/MediaMoment', () => ({ MediaMoment: () => null }));
jest.mock('@/features/ask/picture-report', () => ({ reportPicture: jest.fn() }));
jest.mock('@/features/ask/WebLookupUi', () => ({ WebSearchLink: () => null }));
jest.mock('@/engine/hands-free', () => ({ haptic: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ webLookup: true }) }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
jest.mock('@/integrations/open-item', () => ({
  goneSnapshot: () => 0,
  hrefOf: () => null,
  isGone: () => false,
  onGone: () => () => {},
  openItem: jest.fn(),
}));

const m: ChatMessage = {
  id: 'a1',
  role: 'assistant',
  text: 'The lighthouse stood on Pharos island.',
  at: 1,
  leadPicture: {
    path: '/cache/pictures/lead-1.jpg',
    title: 'Lighthouse of Alexandria',
    author: 'Ana',
    licence: 'CC BY 2.0',
    page: 'https://commons.wikimedia.org/wiki/File:Pharos.jpg',
  },
};

describe('the article’s picture under an answer', () => {
  it('is named by its title and credits its author and licence, with a link to its page', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<MessageBubble m={m} theme={LIGHT} />);
    expect(screen.getByLabelText('Picture: Lighthouse of Alexandria')).toBeTruthy();
    expect(screen.getByText('Ana · CC BY 2.0 · Wikimedia Commons')).toBeTruthy();
    await fireEvent.press(
      screen.getByLabelText('Picture credit: Ana · CC BY 2.0 · Wikimedia Commons. Opens its page'),
    );
    expect(open).toHaveBeenCalledWith('https://commons.wikimedia.org/wiki/File:Pharos.jpg');
  });
  it('is not drawn while the answer is still being written, nor without one', async () => {
    await render(<MessageBubble m={{ ...m, pending: true }} theme={LIGHT} />);
    expect(screen.queryByLabelText('Picture: Lighthouse of Alexandria')).toBeNull();
    await render(<MessageBubble m={{ ...m, leadPicture: undefined }} theme={LIGHT} />);
    expect(screen.queryByText(/Wikimedia Commons/)).toBeNull();
  });
});
