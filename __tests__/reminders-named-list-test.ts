/**
 * "What is on my shopping list?" right after "Add eggs to my shopping list" (phone, 30 Nov: "I
 * do not have access to your shopping list"): the items marked for that list are read out.
 */
import { addItems, remindersTool } from '@/engine/reminders-tool';
import {
  addedThings,
  namedList,
  namesItem,
  onList,
  splitListItems,
  withListMark,
} from '@/integrations/reminders-logic';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/integrations/apple-reminders', () => ({}));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, href }),
}));
const mockItems = jest.fn();
const mockAdded = jest.fn(async (_f: unknown) => {});
jest.mock('@/memory/followups', () => ({
  listFollowups: () => mockItems(),
  addFollowup: (f: unknown) => mockAdded(f),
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
  it('reads back only that list, exactly as kept, without the model rewording it', async () => {
    mockItems.mockResolvedValue([
      item(1, 'Test apples (shopping list)'),
      item(2, 'Call the bank'),
      item(3, 'Test bread (shopping list)'),
      item(4, 'Test cheese (shopping list)'),
    ]);
    const ask = jest.fn(async () => 'You have testing cheese.');
    const out = await remindersTool(
      { do: 'show', when: '', title: '' },
      'What is on my shopping list',
      ask,
      NOW,
    );
    expect(out).toMatchObject({
      kind: 'reply',
      text: 'On your shopping list: Test apples, Test bread and Test cheese.',
    });
    expect(ask).not.toHaveBeenCalled();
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

describe('several things in one add (phone, vc13: only "Test cheese" was kept)', () => {
  it('splits a list of things; a plain "and" stays one thing', () => {
    expect(splitListItems('test apples, test bread and test cheese')).toEqual([
      'test apples',
      'test bread',
      'test cheese',
    ]);
    expect(splitListItems('eggs, milk, and bread')).toEqual(['eggs', 'milk', 'bread']);
    expect(splitListItems('salt and pepper')).toEqual(['salt and pepper']);
    expect(splitListItems('stamps')).toEqual(['stamps']);
    expect(splitListItems('')).toEqual([]);
  });
  it("takes the request's own list when the model gave only one of its things", () => {
    const q = 'Add test apples, test bread and test cheese to my shopping list';
    expect(addedThings('test cheese', q, NOW)).toEqual([
      'Test apples',
      'test bread',
      'test cheese',
    ]);
    expect(addedThings('test apples, test bread, test cheese', q, NOW)).toHaveLength(3);
    // Something else than the request lists: the model's words stand.
    expect(addedThings('stamps', q, NOW)).toEqual(['stamps']);
    expect(addedThings('stamps', 'Put stamps on my to-do list', NOW)).toEqual(['stamps']);
  });
  it('adds each one to the named list and says them back exactly', async () => {
    mockAdded.mockClear();
    const out = await addItems(['test apples', 'test bread', 'test cheese'], 'shopping', '', NOW);
    expect(mockAdded.mock.calls.map((c) => (c[0] as { title: string }).title)).toEqual([
      'Test apples (shopping list)',
      'Test bread (shopping list)',
      'Test cheese (shopping list)',
    ]);
    expect(out).toMatchObject({
      kind: 'reply',
      text: 'Added to your shopping list: Test apples, Test bread and Test cheese.',
      done: true,
    });
  });
});

describe('which item a request names', () => {
  it('matches exactly or nearly, never another item that shares a word', () => {
    expect(namesItem('test bread', 'Test cheese (shopping list)', 'shopping')).toBe(false);
    expect(namesItem('test bread', 'Test bread (shopping list)', 'shopping')).toBe(true);
    expect(namesItem('the milk', 'Milk (shopping list)', 'shopping')).toBe(true);
    expect(namesItem('apple', 'Test apples (shopping list)', 'shopping')).toBe(true);
    expect(namesItem('chese', 'Cheese')).toBe(true); // one letter off
    expect(namesItem('bred', 'Bread')).toBe(false); // too short to be one letter off
    expect(namesItem('tomatos', 'Tomatoes')).toBe(true);
    expect(namesItem('dentist reminder', 'Call the dentist')).toBe(true);
    // Names no thing (all of them, a time): the request's own pick stands.
    expect(namesItem('all of them', 'Milk')).toBeNull();
    expect(namesItem('my 5pm one', 'Call Jo')).toBeNull();
  });
  it('"Remove test bread" with only Test cheese on the list: says it is not there', async () => {
    const { continueAfter } = jest.requireMock('@/engine/continue-request') as {
      continueAfter: jest.Mock;
    };
    continueAfter.mockClear();
    mockItems.mockResolvedValue([item(4, 'Test cheese (shopping list)')]);
    const ask = jest.fn(async () => '{"items":[1]}'); // the model picks the only item
    const out = await remindersTool(
      { do: 'delete', when: '', title: 'test bread' },
      'Remove test bread',
      ask,
      NOW,
    );
    expect(out).toMatchObject({
      text: '“test bread” isn’t on your Sidekick to-dos, so nothing was deleted.',
    });
    expect(continueAfter).not.toHaveBeenCalled();
  });
  it('a close match the model missed is the one offered', async () => {
    const { continueAfter } = jest.requireMock('@/engine/continue-request') as {
      continueAfter: jest.Mock;
    };
    continueAfter.mockClear();
    mockItems.mockResolvedValue([
      item(3, 'Test bread (shopping list)'),
      item(4, 'Test cheese (shopping list)'),
    ]);
    const ask = jest.fn(async () => '{"items":[2]}');
    const out = await remindersTool(
      { do: 'delete', when: '', title: 'test bread' },
      'Remove test bread from my shopping list',
      ask,
      NOW,
    );
    expect(out).toMatchObject({ text: expect.stringMatching(/“Test bread \(shopping list\)”/) });
    expect(continueAfter).toHaveBeenCalledTimes(1);
  });
  it('a delete with no exact match but one close item goes to the confirm card', async () => {
    const { continueAfter } = jest.requireMock('@/engine/continue-request') as {
      continueAfter: jest.Mock;
    };
    continueAfter.mockClear();
    mockItems.mockResolvedValue([item(5, 'Water the test plants'), item(6, 'Buy potting soil')]);
    const ask = jest.fn(async () => '{"items":[1]}');
    const out = await remindersTool(
      { do: 'delete', when: '', title: 'to-do about the test plants' },
      'Delete my to-do about the test plants',
      ask,
      NOW,
    );
    expect(out).toMatchObject({ text: expect.stringMatching(/Water the test plants/) });
    expect(continueAfter).toHaveBeenCalledTimes(1);
  });
  it('several close items: the one sharing the most words goes to the confirm card', async () => {
    const { continueAfter } = jest.requireMock('@/engine/continue-request') as {
      continueAfter: jest.Mock;
    };
    continueAfter.mockClear();
    mockItems.mockResolvedValue([
      item(5, 'Water the test plants'),
      item(6, 'Test plants arrive'),
      item(7, 'Water the garden test bed'),
    ]);
    const ask = jest.fn(async () => '{"items":[]}');
    const out = await remindersTool(
      { do: 'delete', when: '', title: 'to water the test plan' },
      'Delete my to-do to water the test plan',
      ask,
      NOW,
    );
    expect(out).toMatchObject({ text: expect.stringMatching(/Water the test plants/) });
    expect(continueAfter).toHaveBeenCalledTimes(1);
  });
  it('several equally close items: asks which, never says it is not there', async () => {
    mockItems.mockResolvedValue([
      item(5, 'Water the test plants'),
      item(6, 'Water the test plants'),
      item(7, 'Buy potting soil'),
    ]);
    const ask = jest.fn(async () => '{"items":[]}');
    const out = await remindersTool(
      { do: 'delete', when: '', title: 'to water the test plan' },
      'Delete my to-do to water the test plan',
      ask,
      NOW,
    );
    expect(out).toMatchObject({
      text: 'Which one should I delete: “Water the test plants” or “Water the test plants”?',
    });
  });
  it('a list named in the request: only its items, and plainly when the thing is not on it', async () => {
    mockItems.mockResolvedValue([item(2, 'Buy bread'), item(4, 'Test cheese (shopping list)')]);
    const ask = jest.fn(async () => '{"items":[]}');
    const out = await remindersTool(
      { do: 'done', when: '', title: 'bread' },
      'Tick off bread on my shopping list',
      ask,
      NOW,
    );
    expect(out).toMatchObject({
      text: '“bread” isn’t on your shopping list, so nothing was ticked off.',
    });
  });
});
