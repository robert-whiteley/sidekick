/**
 * Clearer answer layout (ui/Markdown.tsx): headings are marked as headings for a screen reader,
 * steps are numbered in order, a line across is hidden from a screen reader, and a table of many
 * columns scrolls sideways instead of squeezing its cells.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import { Markdown } from '@/ui/Markdown';

describe('an answer laid out', () => {
  it('marks headings as headings and numbers the steps in order', async () => {
    await render(
      <Markdown text={'## Reset the router\n1. Unplug it.\n1. Wait.\n1. Plug it in.'} />,
    );
    expect(screen.getByRole('header')).toBeTruthy();
    expect(screen.getByText('Reset the router')).toBeTruthy();
    expect(screen.getByText('3.')).toBeTruthy();
  });
  it('keeps a small table in the bubble and scrolls a wide one sideways', async () => {
    const narrow = await render(<Markdown text={'| A | B |\n|---|---|\n| 1 | 2 |'} />);
    expect(JSON.stringify(narrow.toJSON())).not.toContain('"horizontal":true');
    await narrow.unmount();
    const wide = await render(
      <Markdown text={'| A | B | C | D | E |\n|---|---|---|---|---|\n| 1 | 2 | 3 | 4 | 5 |'} />,
    );
    expect(JSON.stringify(wide.toJSON())).toContain('"horizontal":true');
    expect(screen.getByText('E')).toBeTruthy();
  });
  it('draws a line across that a screen reader skips', async () => {
    const { toJSON } = await render(<Markdown text={'One\n\n---\n\nTwo'} />);
    expect(JSON.stringify(toJSON())).toContain('"importantForAccessibility":"no-hide-descendants"');
    expect(screen.queryByText('---')).toBeNull();
  });
  it('reads each table row as one item that names its columns, empty cells left out', async () => {
    await render(
      <Markdown
        text={'| Plan | Data | Price |\n|---|---|---|\n| Basic |  | £5 |\n| Plus | 10 GB | £9 |'}
      />,
    );
    expect(screen.getByLabelText('Plan: Basic, Price: £5').props.accessible).toBe(true);
    expect(screen.getByLabelText('Plan: Plus, Data: 10 GB, Price: £9')).toBeTruthy();
  });
  it('keeps the links in a table row reachable', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(
      <Markdown
        text={'| Site | Help |\n|---|---|\n| [One](https://one.example) | https://two.example |'}
      />,
    );
    const row = screen.getByLabelText('Site: One, Help: https://two.example');
    expect(row.props.accessibilityActions).toEqual([
      { name: 'link0', label: 'One' },
      { name: 'link1', label: 'https://two.example' },
    ]);
    await fireEvent(row, 'accessibilityAction', { nativeEvent: { actionName: 'link1' } });
    expect(open).toHaveBeenCalledWith('https://two.example');
    expect(screen.getAllByRole('link')).toHaveLength(2);
    open.mockRestore();
  });
});
