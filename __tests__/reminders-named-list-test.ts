/**
 * "What is on my shopping list?" right after "Add eggs to my shopping list" (phone, 30 Nov: "I
 * do not have access to your shopping list"): the items marked for that list are read out.
 */
import { remindersTool } from '@/engine/reminders-tool';
import { namedList, onList, withListMark } from '@/integrations/reminders-logic';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/integrations/apple-reminders', () => ({}));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, href }),
}));
const mockItems = jest.fn();
jest.mock('@/memory/followups', () => ({
  listFollowups: () => mockItems(),
  deleteFollowup: jest.fn(),
  updateFollowup: jest.fn(),
}));
jest.mock('@/engine/access', () => ({ needAccess: jest.fn() }));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));
jest.mock('@/engine/continue-request', () => ({ continueAfter: jest.fn() }));
jest.mock('@/engine/notices', () => ({ notices: { post: jest.fn() } }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const NOW = new Date(2026, 10, 30, 9, 0);
const item = (id: number, title: string) => ({
  id,
  title,
  status: 'approved',
  dueAt: null,
  allDay: false,
});

describe('namedList', () => {
  it('reads a list of its own from the request', () => {
    expect(namedList('What is on my shopping list')).toBe('shopping');
    expect(namedList('Add tinsel to the Christmas gift list')).toBe('christmas gift');
    expect(namedList('Add eggs to my to-do list')).toBeNull();
    expect(namedList('what is on my to do list')).toBeNull();
    expect(namedList('read my reminders list')).toBeNull();
    expect(namedList('what is on my list')).toBeNull();
  });
  it('marks an item once', () => {
    expect(withListMark('Eggs', 'shopping')).toBe('Eggs (shopping list)');
    expect(withListMark('Eggs (shopping list)', 'shopping')).toBe('Eggs (shopping list)');
    expect(onList('Eggs (Shopping list)', 'shopping')).toBe(true);
  });
});

describe('reading a named list', () => {
  it('gives the model only that list, named, to answer from', async () => {
    mockItems.mockResolvedValue([item(1, 'Eggs (shopping list)'), item(2, 'Call the bank')]);
    const ask = jest.fn(async (_p: string, _s: string, _n: number) => 'Eggs.');
    const out = await remindersTool(
      { do: 'show', when: '', title: '' },
      'What is on my shopping list',
      ask,
      NOW,
    );
    expect(out).toMatchObject({ kind: 'reply', text: 'Eggs.' });
    const prompt = ask.mock.calls[0][0];
    expect(prompt).toMatch(/The user's shopping list \(kept in your Sidekick to-dos\)/);
    expect(prompt).toMatch(/Eggs \(no time/);
    expect(prompt).not.toMatch(/Call the bank/);
  });
  it('says plainly when nothing is on it', async () => {
    mockItems.mockResolvedValue([item(2, 'Call the bank')]);
    const ask = jest.fn(async () => 'x');
    const out = await remindersTool(
      { do: 'show', when: '', title: '' },
      "What's on my shopping list?",
      ask,
      NOW,
    );
    expect(out).toMatchObject({
      text: 'Nothing is on your shopping list in your Sidekick to-dos yet. There is 1 other item in your Sidekick to-dos.',
    });
    expect(ask).not.toHaveBeenCalled();
  });
});
