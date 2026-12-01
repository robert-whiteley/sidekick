import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { DraftCard } from '@/features/ask/DraftCard';
import { markGone } from '@/integrations/open-item';
import { LIGHT } from '@/features/ask/theme';

const mockRun = jest.fn();
const mockCancel = jest.fn();
const draft = {
  id: 'd1',
  kind: 'message',
  title: 'Message to Sam (WhatsApp)',
  fields: { name: 'Sam', to: '+440000', text: "I'm running late", app: 'whatsapp' },
  integration: 'messages',
  status: 'draft',
  at: 0,
};
jest.mock('@/engine/actions', () => ({
  drafts: {
    get: () => draft,
    subscribe: () => () => {},
    update: jest.fn(),
    cancel: (id: string) => mockCancel(id),
  },
  runAction: (id: string) => mockRun(id),
}));

test('a draft is only sent when Send is tapped', async () => {
  await render(<DraftCard id="d1" theme={LIGHT} />);
  expect(screen.getByText("I'm running late")).toBeTruthy();
  expect(mockRun).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Send'));
  expect(mockRun).toHaveBeenCalledWith('d1');
  await fireEvent.press(screen.getByText('Cancel'));
  expect(mockCancel).toHaveBeenCalledWith('d1');
});

test('an added event deleted since loses its "Open in Calendar" button (phone, vc16)', async () => {
  const before = { ...draft };
  Object.assign(draft, {
    kind: 'event',
    title: 'Dentist',
    fields: { title: 'Dentist', start: 0, end: 0, calendar: 'Home' },
    status: 'sent',
    link: { label: 'Open in Calendar', open: 'event:42' },
  });
  try {
    await render(<DraftCard id="d1" theme={LIGHT} />);
    expect(screen.getByText('Open in Calendar')).toBeTruthy();
    await act(async () => markGone(['event:42']));
    expect(screen.queryByText('Open in Calendar')).toBeNull();
  } finally {
    Object.assign(draft, before, { link: undefined });
  }
});
