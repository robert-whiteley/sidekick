/**
 * A card asking to allow a tool call shows in the docked Ask bar too (AskBar.tsx). Asked from the
 * bar on a settings page, the card was only in the full chat: nobody saw it, nobody tapped, and the
 * request ended as "that took too long" (Pixel 5, 7 Dec 2026).
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { AskBar } from '@/features/ask/AskBar';
import { chatBridge, chatTail } from '@/features/ask/chat-bridge';
import { notices } from '@/engine/notices';

const mockKv = new Map<string, string | null>();
jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), dismissTo: jest.fn() },
  Stack: { Screen: () => null },
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => void mockKv.set(k, v),
  },
}));

beforeEach(() => {
  for (const n of [...notices.all]) notices.dismiss(n.key);
  chatBridge.askAbout(null);
  chatBridge.publish(chatTail([]));
});

test('the bar opens with the waiting card, and its Allow button answers it', async () => {
  await render(<AskBar />);
  expect(screen.queryByText('Allow')).toBeNull();
  const chosen: string[] = [];
  await act(async () => {
    notices.post(
      {
        key: 'approval:test',
        kind: 'decision',
        text: 'Phone setting in Phone settings\nsetting: torch on: true',
        approval: {
          tool: 'phone_setting',
          app: 'Phone settings',
          action: 'Phone setting',
          recipients: [],
          content: 'setting: torch on: true',
          attachments: [],
          risk: 'app',
        },
        actions: [
          { id: 'allow', label: 'Allow' },
          { id: 'deny', label: 'Don’t allow' },
        ],
      },
      (id) => void chosen.push(id),
    );
  });
  expect(screen.getByText('Allow')).toBeTruthy();
  await fireEvent.press(screen.getByText('Allow'));
  expect(chosen).toEqual(['allow']);
});

test('an info line is not a card: the bar stays closed', async () => {
  await render(<AskBar />);
  await act(async () => {
    notices.post({ key: 'info:test', kind: 'info', text: 'Live camera stopped.' });
  });
  expect(screen.queryByText('Live camera stopped.')).toBeNull();
});

describe('every kind of card renders in the bar (qol-bar-cards)', () => {
  const armed = Date.now() - 5000; // its short delay has passed
  test('the online consent card: Just this once and Always allow online', async () => {
    await render(<AskBar />);
    const chosen: string[] = [];
    await act(async () => {
      notices.post(
        {
          key: 'setting:online_lookup:1',
          kind: 'decision',
          text: 'The weather needs Online lookup. Go online for this? “Just this once” sends only this request.',
          group: 'approve:online_lookup',
          actions: [
            { label: 'Just this once', id: 'once' },
            { label: 'Always allow online', id: 'approve' },
          ],
          armAt: armed,
          expiresAt: Date.now() + 60_000,
        },
        (id) => void chosen.push(id),
      );
    });
    expect(screen.getByText('Always allow online')).toBeTruthy();
    expect(screen.getByText('Cancel')).toBeTruthy();
    await fireEvent.press(screen.getByText('Just this once'));
    expect(chosen).toEqual(['once']);
  });

  test('a plain Allow card and a status line with Undo', async () => {
    await render(<AskBar />);
    const chosen: string[] = [];
    await act(async () => {
      notices.post(
        {
          key: 'a',
          kind: 'decision',
          text: 'Allow calendar?',
          actions: [{ label: 'Allow', id: 'allow' }],
        },
        (id) => void chosen.push(id),
      );
      notices.post(
        {
          key: 'u',
          kind: 'info',
          text: 'Online lookup: off',
          fadeMs: 10_000,
          actions: [{ label: 'Undo', id: 'undo' }],
        },
        (id) => void chosen.push(id),
      );
    });
    expect(screen.getByText('Allow calendar?')).toBeTruthy();
    await fireEvent.press(screen.getByText('Undo'));
    expect(chosen).toEqual(['undo']);
  });
});

describe('the answer does not cover the page (qol-bar-compact)', () => {
  const msg = (id: string, role: 'user' | 'assistant', text: string) => ({ id, role, text, at: 1 });
  test('a finished answer is two lines; a tap opens it, sending closes it again', async () => {
    chatBridge.publish(
      chatTail([
        msg('q', 'user', 'what is this?'),
        msg('a', 'assistant', 'A long answer.'),
      ] as never),
    );
    await render(<AskBar />);
    // Open from a tap on the field: the compact line, not the whole exchange.
    await fireEvent(screen.getByLabelText('Ask Sidekick'), 'focus');
    expect(screen.getByLabelText('Show the whole answer')).toBeTruthy();
    expect(screen.queryByText('what is this?')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Show the whole answer'));
    expect(screen.getByText('what is this?')).toBeTruthy();
  });

  test('the keyboard goes when a question is sent from a page', () => {
    const src = jest
      .requireActual<typeof import('fs')>('fs')
      .readFileSync(`${__dirname}/../src/features/ask/AskBar.tsx`, 'utf8');
    expect(src).toContain('submitBehavior="blurAndSubmit"');
    expect(src).toContain('Keyboard.dismiss()');
    expect(
      jest
        .requireActual<typeof import('fs')>('fs')
        .readFileSync(`${__dirname}/../src/ui/Layout.tsx`, 'utf8'),
    ).toContain('keyboardDismissMode="on-drag"');
  });
});

test('a touch on the page puts the bar’s keyboard away, not other fields’ (qol-bar-compact)', async () => {
  const { dismissBarKeyboard } =
    jest.requireActual<typeof import('@/features/ask/AskBar')>('@/features/ask/AskBar');
  await render(<AskBar />);
  expect(() => dismissBarKeyboard()).not.toThrow();
  expect(
    jest
      .requireActual<typeof import('fs')>('fs')
      .readFileSync(`${__dirname}/../src/features/settings/Page.tsx`, 'utf8'),
  ).toContain('onTouchStart={dismissBarKeyboard}');
});
