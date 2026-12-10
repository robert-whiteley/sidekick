import { fireEvent, render, screen } from '@testing-library/react-native';

import { AttachmentBar } from '@/features/ask/AttachmentBar';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { MessageBubble } from '@/features/ask/MessageBubble';
import { LIGHT } from '@/features/ask/theme';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/ask/share-chat', () => ({ shareAsPdf: jest.fn() }));
jest.mock('@/memory/gallery', () => ({ openOriginal: jest.fn() }));
jest.mock('@/features/ask/MediaMoment', () => ({ MediaMoment: () => null }));
jest.mock('@/features/ask/picture-report', () => ({ reportPicture: jest.fn() }));
jest.mock('@/features/ask/TaskChip', () => ({ TaskChip: () => null }));
jest.mock('@/features/ask/WebLookupUi', () => ({
  WebSearchLink: () => null,
  WebSources: () => null,
}));
jest.mock('@/engine/hands-free', () => ({ haptic: jest.fn() }));

const answer: ChatMessage = { id: 'a1', role: 'assistant', text: 'The kettle is on.', at: 1 };
const mine: ChatMessage = { id: 'u1', role: 'user', text: 'Where is the kettle?', at: 1 };
const photos = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    momentAt: 1000 + i,
    kind: 'photo' as const,
    path: `/f/${i}.jpg`,
  }));

describe('16. long press selects text, it opens no menu', () => {
  test('the message text is selectable and a long press does nothing of its own', async () => {
    await render(<MessageBubble m={answer} theme={LIGHT} onAction={jest.fn()} />);
    const text = screen.getByText('The kettle is on.');
    expect(text.props.selectable).toBe(true);
    await fireEvent(text, 'longPress');
    expect(screen.queryByText('Copy')).toBeNull();
    expect(screen.queryByText('Delete exchange')).toBeNull();
    expect(screen.queryByText('Done selecting')).toBeNull();
  });
  test('a user bubble is selectable and has no action row', async () => {
    await render(<MessageBubble m={mine} theme={LIGHT} onAction={jest.fn()} />);
    expect(screen.getByText('Where is the kettle?').props.selectable).toBe(true);
    expect(screen.queryByLabelText('Copy')).toBeNull();
    expect(screen.queryByLabelText('Read aloud')).toBeNull();
  });
});

describe('17. several photos are one grouped element', () => {
  test('two or more photos give one group, the "2 photos" chip is gone', async () => {
    const m: ChatMessage = {
      ...mine,
      text: 'Look',
      media: photos(3),
      file: { name: '3 photos', kind: 'photo' } as never,
    };
    await render(<MessageBubble m={m} theme={LIGHT} onAction={jest.fn()} />);
    expect(screen.getAllByLabelText('3 photos')).toHaveLength(1);
    expect(screen.queryByText('3 photos')).toBeNull();
    await fireEvent.press(screen.getAllByLabelText(/Photo 1 of 3/)[0]);
    expect(screen.getByText('1/3')).toBeTruthy();
  });
});

describe('18 and 19. no Save to Pictures, Other folder or Summarise chips', () => {
  test('the attachment bar offers only close, and saving the sheet when it changed', async () => {
    const a = { kind: 'file', name: 'menu.pdf', text: 'x', changed: false } as never;
    await render(
      <AttachmentBar attachment={a} busy={false} onClose={jest.fn()} onSave={jest.fn()} />,
    );
    expect(screen.queryByText(/Summari[sz]e/)).toBeNull();
    expect(screen.queryByText('Other folder')).toBeNull();
    expect(screen.queryByText(/Save to Pictures/)).toBeNull();
  });
});
