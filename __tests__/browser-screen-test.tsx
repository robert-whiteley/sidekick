import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { BrowserScreen } from '@/features/browser/BrowserScreen';
import { takePageHandoff } from '@/engine/browser-handoff';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  router: { back: (...a: unknown[]) => mockBack(...a), canGoBack: () => true, replace: jest.fn() },
  Stack: { Screen: () => null },
}));

let mockProps: Record<string, any> = {};
const mockInject = jest.fn();
jest.mock('react-native-webview', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { forwardRef, useImperativeHandle } = require('react');
  const { View } = require('react-native');
  /* eslint-enable @typescript-eslint/no-require-imports */
  return {
    WebView: forwardRef(function FakeWebView(props: Record<string, any>, ref: unknown) {
      mockProps = props;
      useImperativeHandle(ref, () => ({
        injectJavaScript: mockInject,
        goBack: jest.fn(),
        goForward: jest.fn(),
        reload: jest.fn(),
        clearCache: jest.fn(),
        clearHistory: jest.fn(),
      }));
      return <View testID="web" />;
    }),
  };
});

const nav = (url: string) =>
  act(async () => {
    mockProps.onNavigationStateChange({
      url,
      canGoBack: true,
      canGoForward: false,
      loading: false,
    });
  });

beforeEach(() => {
  mockInject.mockClear();
  mockBack.mockClear();
});

test('opens on the search, private, web addresses only; no ask button on the results', async () => {
  await render(<BrowserScreen query="otter facts" question="Tell me about otters" />);
  expect(mockProps.source.uri).toBe('https://www.google.com/search?q=otter%20facts');
  expect(mockProps.incognito).toBe(true);
  expect(mockProps.sharedCookiesEnabled).toBe(false);
  expect(mockProps.onShouldStartLoadWithRequest({ url: 'file:///x' })).toBe(false);
  expect(mockProps.onShouldStartLoadWithRequest({ url: 'https://en.wikipedia.org/' })).toBe(true);
  await nav('https://www.google.com/search?q=otter%20facts');
  expect(screen.queryByText('Ask Sidekick about this page')).toBeNull();
  expect(screen.getByText('Tap a result and I will read it for you.')).toBeTruthy();
});

test('on another page the button reads that page and hands it to the chat with the question', async () => {
  await render(<BrowserScreen query="otter facts" question="Tell me about otters" />);
  await nav('https://en.wikipedia.org/wiki/Otter');
  await act(async () => fireEvent.press(screen.getByText('Ask Sidekick about this page')));
  expect(mockInject).toHaveBeenCalledTimes(1);
  const nonce = /nonce:"([^"]+)"/.exec(mockInject.mock.calls[0][0])![1];
  // A page answering with the wrong code is ignored.
  await act(async () =>
    mockProps.onMessage({
      nativeEvent: { data: JSON.stringify({ nonce: 'x', url: 'https://a.b/' }) },
    }),
  );
  expect(takePageHandoff()).toBeNull();
  await act(async () =>
    mockProps.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          nonce,
          url: 'https://en.wikipedia.org/wiki/Otter',
          title: 'Otter',
          html: `<main><p>${'Otters are semiaquatic mammals. '.repeat(20)}</p></main>`,
          body: '',
        }),
      },
    }),
  );
  const p = takePageHandoff();
  expect(p?.question).toBe('Tell me about otters');
  expect(p?.url).toBe('https://en.wikipedia.org/wiki/Otter');
  expect(p?.text).toContain('semiaquatic');
  expect(mockBack).toHaveBeenCalled();
});

test('a new question typed here replaces the one from the chat', async () => {
  await render(<BrowserScreen query="otter facts" question="Tell me about otters" />);
  await nav('https://example.com/a');
  await fireEvent.changeText(
    screen.getByLabelText('Your question about this page'),
    'How long do they live?',
  );
  await act(async () => fireEvent.press(screen.getByText('Ask Sidekick about this page')));
  const nonce = /nonce:"([^"]+)"/.exec(mockInject.mock.calls[0][0])![1];
  await act(async () =>
    mockProps.onMessage({
      nativeEvent: {
        data: JSON.stringify({
          nonce,
          url: 'https://example.com/a',
          title: 'A',
          html: '',
          body: 'Otters live about twelve years in the wild.',
        }),
      },
    }),
  );
  expect(takePageHandoff()?.question).toBe('How long do they live?');
});

test('a result opened from the results page is read by itself, once it has loaded; the results are not', async () => {
  jest.useFakeTimers();
  try {
    await render(<BrowserScreen query="otter facts" question="Tell me about otters" />);
    await nav('https://www.google.com/search?q=otter%20facts');
    await act(async () => jest.advanceTimersByTime(5000));
    expect(mockInject).not.toHaveBeenCalled();
    // Google's redirect on the way to the result is not a page to read.
    await nav('https://www.google.com/url?q=https://en.wikipedia.org/wiki/Otter');
    await act(async () => jest.advanceTimersByTime(5000));
    expect(mockInject).not.toHaveBeenCalled();
    await nav('https://en.wikipedia.org/wiki/Otter');
    expect(mockInject).not.toHaveBeenCalled();
    await act(async () => jest.advanceTimersByTime(2000));
    expect(mockInject).toHaveBeenCalledTimes(1);
    // The next page the person opens is not read until they tap the button.
    await nav('https://en.wikipedia.org/wiki/Beaver');
    await act(async () => jest.advanceTimersByTime(5000));
    expect(mockInject).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

const SEARCH = 'https://www.google.com/search?q=otter%20facts';
const SORRY = 'https://www.google.com/sorry/index?continue=x';
const OWN_CHECK = /You can complete it here yourself, or close this window/;
const GO_BACK = 'This page asks for a check. Go back and open another result.';

test('a check in place of the search page does not say to go back', async () => {
  await render(<BrowserScreen query="otter facts" question="Tell me about otters" />);
  await nav(SEARCH);
  await nav(SORRY);
  expect(screen.getByText(OWN_CHECK)).toBeTruthy();
  expect(screen.queryByText(GO_BACK)).toBeNull();
  expect(mockInject).not.toHaveBeenCalled();
});

test.each([
  ['a page', 'https://en.wikipedia.org/wiki/Otter'],
  ['the redirect to a result', 'https://www.google.com/url?q=x'],
])('a check after %s says to go back; on the search again it does not', async (_, result) => {
  await render(<BrowserScreen query="otter facts" />);
  await nav(SEARCH);
  await nav(result);
  await nav('https://consent.google.com/ml');
  expect(screen.getByText(GO_BACK)).toBeTruthy();
  await nav(SEARCH);
  await nav(SORRY);
  expect(screen.getByText(OWN_CHECK)).toBeTruthy();
});
