/**
 * "Forget my test locker code" (phone, vc13): a plain answer said it had forgotten while nothing
 * was removed. Forgetting is the remember tool's (do: forget): the facts it means go only after
 * a card that says exactly what, and nothing is said to be forgotten before that.
 */
import { FORGET_FACT_SYSTEM } from '@/engine/forget-fact-logic';
import { forgetTool } from '@/engine/forget-tool';
import { validateCall } from '@/engine/tools-logic';
import { forgetCard, forgottenLine, forgottenNote } from '@/integrations/forget-logic';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, href }),
}));
const mockFacts = jest.fn();
const mockDelete = jest.fn(async (_id: number) => {});
jest.mock('@/memory/store', () => ({
  savedFacts: () => mockFacts(),
  deleteFact: (id: number) => mockDelete(id),
  saveFact: jest.fn(),
}));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));
const mockContinue = jest.fn();
jest.mock('@/engine/continue-request', () => ({
  continueAfter: (c: unknown) => mockContinue(c),
}));
jest.mock('@/engine/notices', () => ({ notices: { post: jest.fn() } }));

const FACTS = [
  { id: 1, text: 'My test locker code is 4512', status: 'saved' },
  { id: 2, text: 'My bike lock combination is 2580', status: 'saved' },
];

/** The model: yes to the forget question, [pick] for a pick from a list. */
const model = (pick: string) =>
  jest.fn(async (_p: string, system: string) => (system === FORGET_FACT_SYSTEM ? 'yes' : pick));

beforeEach(() => {
  mockContinue.mockClear();
  mockDelete.mockClear();
  mockFacts.mockResolvedValue(FACTS);
});

test('the catalog sends forgetting to the remember tool, with the choice in words', () => {
  const v = validateCall({
    tool: 'remember',
    args: { do: 'forget', fact: 'my test locker code' },
  });
  expect(v).toMatchObject({ ok: true, args: { do: 'forget' } });
  // Phone, vc18: with an optional flag, a forget filled without it was saved as a new fact.
  // The choice is now required, so a reply without it is asked again.
  expect(validateCall({ tool: 'remember', args: { fact: 'test locker code' } })).toMatchObject({
    ok: false,
    error: 'do missing',
  });
  expect(
    validateCall({ tool: 'remember', args: { do: 'keep', fact: 'test locker code' } }),
  ).toMatchObject({ ok: false });
  // The old shape, a flag on its own, is still read as the choice.
  expect(
    validateCall({ tool: 'remember', args: { forget: true, fact: 'my test locker code' } }),
  ).toMatchObject({ ok: true, args: { do: 'forget' } });
});

test('asks on a card first and says nothing is forgotten yet', async () => {
  const ask = model('{"items":[1]}');
  const out = await forgetTool('my test locker code', 'Forget my test locker code', ask);
  expect(out).toMatchObject({
    kind: 'reply',
    text: 'That is 1 saved fact: “My test locker code is 4512”. Tap Forget below to remove it.',
  });
  expect(mockDelete).not.toHaveBeenCalled();
  expect(forgottenNote(Date.now())).toBe('');
  const c = mockContinue.mock.calls[0][0] as { text: string; run: () => Promise<boolean> };
  expect(c.text).toBe(forgetCard(['My test locker code is 4512']).card);
  await c.run();
  expect(mockDelete).toHaveBeenCalledWith(1);
  // The next answers know something is gone, never what (phone, vc17).
  expect(forgottenNote(Date.now())).not.toBe('');
  expect(forgottenNote(Date.now())).not.toMatch(/locker|4512/);
});

test('a wrong pick or nothing saved about it: said plainly, nothing forgotten', async () => {
  const ask = model('{"items":[2]}'); // the bike lock, not the locker
  const out = await forgetTool('my test locker code', 'Forget my test locker code', ask);
  expect(out).toMatchObject({ text: expect.stringMatching(/“My test locker code is 4512”/) });
  const none = await forgetTool('my passport number', 'Forget my passport number', ask);
  expect(none).toMatchObject({
    text: expect.stringMatching(
      /^I have no saved fact about “my passport number”, so nothing was forgotten/,
    ),
  });
  mockFacts.mockResolvedValue([]);
  expect(await forgetTool('x code', 'Forget x code', ask)).toMatchObject({
    text: expect.stringMatching(/nothing was forgotten/),
  });
  expect(forgottenLine(0, 0)).toBe('Nothing was forgotten.');
});

test("the model's pick stands when the words share enough with it (phone, vc18)", async () => {
  mockFacts.mockResolvedValue([
    { id: 3, text: 'my test locker code is 2468', status: 'saved' },
    { id: 2, text: 'My bike lock combination is 2580', status: 'saved' },
  ]);
  const ask = model('{"items":[1]}');
  const out = await forgetTool(
    'the test locker code I told you',
    'Please forget the test locker code I told you.',
    ask,
  );
  expect(out).toMatchObject({
    text: 'That is 1 saved fact: “my test locker code is 2468”. Tap Forget below to remove it.',
  });
  // Sharing only a word that names nothing ("is") is not enough: said plainly.
  const wifi = await forgetTool('what my wifi password is', 'Forget what my wifi password is', ask);
  expect(wifi).toMatchObject({ text: expect.stringMatching(/^I have no saved fact about/) });
});
