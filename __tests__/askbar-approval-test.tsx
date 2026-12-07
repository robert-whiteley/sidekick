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
