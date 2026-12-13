import { render, screen } from '@testing-library/react-native';

import type { Attachment } from '@/engine/shared-doc-logic';
import { AttachmentBar } from '@/features/ask/AttachmentBar';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('@/features/ask/copy', () => ({ copyText: jest.fn() }));

const bar = (a: Partial<Attachment>) =>
  render(
    <AttachmentBar
      attachment={{ kind: 'video', name: 'walk.mp4', at: 1, text: 'hello', ...a } as Attachment}
      busy={false}
      onAsk={jest.fn()}
      onClose={jest.fn()}
      onSave={jest.fn()}
    />,
  );

describe('the attachment bar', () => {
  it.each(['video', 'audio', 'pdf', 'sheet', 'page', 'selection'] as const)(
    'has no quick-action buttons for %s: everything is asked in the chat',
    async (kind) => {
      await bar({ kind });
      for (const label of ['Summarise', 'Transcript', 'Action points', 'Key points', 'Proofread'])
        expect(screen.queryByText(label)).toBeNull();
    },
  );
  it('keeps the one save button for an edited sheet', async () => {
    await bar({ kind: 'sheet', changed: true });
    expect(screen.getByText('Save sheet')).toBeTruthy();
  });
});
