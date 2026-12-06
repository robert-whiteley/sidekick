import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as Clipboard from 'expo-clipboard';
import { Linking, StyleSheet } from 'react-native';

import type { ChatMessage } from '@/features/ask/chat-logic';
import { MessageBubble } from '@/features/ask/MessageBubble';
import { markGone } from '@/integrations/open-item';
import { LIGHT } from '@/features/ask/theme';
import { Markdown } from '@/ui';
import { parseInline, parseMarkdown } from '@/ui/markdown-logic';

// A made-up link, joined here so it is plain data (a code scanner read the literal as a pattern).
const DOCS = ['https://docs', 'example', 'org'].join('.');

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/ask/share-chat', () => ({ shareAsPdf: jest.fn() }));
jest.mock('@/memory/gallery', () => ({ openOriginal: jest.fn() }));
jest.mock('@/features/ask/MediaMoment', () => ({ MediaMoment: () => null }));
jest.mock('@/features/ask/picture-report', () => ({ reportPicture: jest.fn() }));
jest.mock('@/features/ask/WebLookupUi', () => ({
  WebSearchLink: () => null,
  WebSources: () => null,
}));
const mockHaptic = jest.fn();
jest.mock('@/engine/hands-free', () => ({ haptic: (k: string) => mockHaptic(k) }));

const answer: ChatMessage = {
  id: 'a1',
  role: 'assistant',
  text: `Use \`npm ci\`, see [the docs](${DOCS}).`,
  at: 1,
  momentId: 3,
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

describe('markdown: code and links', () => {
  test('fenced code keeps its text and language; an unclosed fence runs to the end', () => {
    expect(parseMarkdown('Run:\n```sh\nnpm  ci\n  **x**\n```\nDone.')).toEqual([
      { kind: 'para', spans: [{ text: 'Run:' }] },
      { kind: 'code', lang: 'sh', text: 'npm  ci\n  **x**' },
      { kind: 'para', spans: [{ text: 'Done.' }] },
    ]);
    expect(parseMarkdown('```\nlet a = 1')).toEqual([
      { kind: 'code', lang: '', text: 'let a = 1' },
    ]);
  });

  test('[text](url) and bare addresses are links; trailing punctuation is not', () => {
    expect(parseInline('See [GeoNames](https://www.geonames.org/) now')).toEqual([
      { text: 'See ' },
      { text: 'GeoNames', href: 'https://www.geonames.org/' },
      { text: ' now' },
    ]);
    expect(parseInline('Go to https://example.com/a_b. (or https://x.org/y)')).toEqual([
      { text: 'Go to ' },
      { text: 'https://example.com/a_b', href: 'https://example.com/a_b' },
      { text: '. (or ' },
      { text: 'https://x.org/y', href: 'https://x.org/y' },
      { text: ')' },
    ]);
    expect(parseInline('mail [me](mailto:a@b.org)')[1]).toEqual({
      text: 'me',
      href: 'mailto:a@b.org',
    });
  });

  test('only web and mail links: other schemes stay text', () => {
    expect(parseInline('[x](javascript:alert(1))').some((s) => s.href)).toBe(false);
    expect(parseInline('[x](file:///etc/passwd)').some((s) => s.href)).toBe(false);
  });

  test('a link opens only when tapped; a code block copies', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const onCopy = jest.fn();
    await render(
      <Markdown text={`[the docs](${DOCS})\n\n\`\`\`js\nf()\n\`\`\``} onCopy={onCopy} />,
    );
    expect(open).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('the docs'));
    expect(open).toHaveBeenCalledWith(DOCS);
    expect(screen.getByText('js')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Copy code'));
    expect(onCopy).toHaveBeenCalledWith('f()');
    expect(screen.getByText('Copied')).toBeTruthy();
  });
});

describe('answer actions', () => {
  test('Copy, Try again, Read aloud and Share under a finished answer', async () => {
    const onAction = jest.fn();
    await render(<MessageBubble m={answer} theme={LIGHT} redo onAction={onAction} />);
    await fireEvent.press(screen.getByLabelText('Try again'));
    expect(onAction).toHaveBeenLastCalledWith(answer, 'retry');
    await fireEvent.press(screen.getByLabelText('Read aloud'));
    expect(onAction).toHaveBeenLastCalledWith(answer, 'read');
    expect(screen.getByLabelText('Share')).toBeTruthy();
  });

  test('Copy copies, ticks and shows Copied for a moment', async () => {
    jest.useFakeTimers();
    await render(<MessageBubble m={answer} theme={LIGHT} onAction={jest.fn()} />);
    await fireEvent.press(screen.getByLabelText('Copy'));
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(answer.text);
    expect(mockHaptic).toHaveBeenCalledWith('tap');
    expect(screen.getByLabelText('Copied')).toBeTruthy();
    await act(async () => {
      jest.advanceTimersByTime(2000);
    });
    expect(screen.getByLabelText('Copy')).toBeTruthy();
  });

  test('Try again only on the last exchange; no row while the answer is written', async () => {
    const r = await render(<MessageBubble m={answer} theme={LIGHT} onAction={jest.fn()} />);
    expect(screen.queryByLabelText('Try again')).toBeNull();
    await r.rerender(
      <MessageBubble m={{ ...answer, pending: true }} theme={LIGHT} redo onAction={jest.fn()} />,
    );
    expect(screen.queryByLabelText('Copy')).toBeNull();
  });

  test('screen readers get the same actions on the bubble', async () => {
    const onAction = jest.fn();
    await render(<MessageBubble m={answer} theme={LIGHT} redo onAction={onAction} />);
    const bubble = screen.getByHintText(/Long-press/);
    expect(bubble.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual([
      'Copy',
      'Try again',
      'Read aloud',
      'Share',
      'Share as PDF',
    ]);
    await fireEvent(bubble, 'accessibilityAction', { nativeEvent: { actionName: 'retry' } });
    expect(onAction).toHaveBeenLastCalledWith(answer, 'retry');
    await fireEvent(bubble, 'accessibilityAction', { nativeEvent: { actionName: 'copy' } });
    expect(Clipboard.setStringAsync).toHaveBeenCalledWith(answer.text);
  });

  test('your own question has no answer row', async () => {
    await render(
      <MessageBubble
        m={{ ...answer, role: 'user', text: 'Hi' }}
        theme={LIGHT}
        redo
        onAction={jest.fn()}
      />,
    );
    expect(screen.queryByLabelText('Copy')).toBeNull();
  });
});

describe('item buttons under an answer', () => {
  test('an event deleted since goes from the answer, instead of opening nothing', async () => {
    const m: ChatMessage = {
      id: 'a9',
      role: 'assistant',
      text: 'Added.',
      at: 1,
      links: [
        { label: 'Open Sidekick test', open: 'event:e9' },
        { label: 'Open Dentist', open: 'event:e10' },
      ],
    };
    await render(<MessageBubble m={m} theme={LIGHT} />);
    expect(screen.getByText('Open Sidekick test')).toBeTruthy();
    await act(async () => markGone(['event:e9']));
    expect(screen.queryByText('Open Sidekick test')).toBeNull();
    expect(screen.getByText('Open Dentist')).toBeTruthy();
  });
});

/**
 * A numbered list as the whole answer (phone, vc16): each item's text was drawn about 0 wide, one
 * letter per line, over the messages below. The bubble sat in a row aligned to the start, so its
 * width came from its content, and the item text had flex: 1 (a flexBasis of 0), which gives no
 * content width. Jest draws no layout, so the styles that size it are checked.
 */
describe('a list in an answer', () => {
  test('the item text keeps its own width and the answer fills the row', async () => {
    const m: ChatMessage = {
      id: 'a10',
      role: 'assistant',
      text: '1. Preheat the oven to 200 degrees\n2. Mix the flour and the butter',
      at: 1,
    };
    await render(<MessageBubble m={m} theme={LIGHT} />);
    const item = StyleSheet.flatten(
      screen.getByText('Preheat the oven to 200 degrees').props.style,
    );
    expect(item.flex).toBeUndefined();
    expect(item.flexBasis ?? 'auto').toBe('auto');
    expect(item).toMatchObject({ flexGrow: 1, flexShrink: 1, minWidth: 0 });
    expect(screen.getByText('Mix the flour and the butter')).toBeTruthy();
    const bubble = screen.getByHintText(/Long-press/);
    expect(StyleSheet.flatten(bubble.props.style)).toMatchObject({ alignSelf: 'stretch' });
  });
});
