/**
 * A question asked while a file stays attached is read beside a little of the file, to see whether
 * it is about it at all (docked-logic.ts): what the check is shown, and what its word means.
 */
import { aboutDocked, CHECK_PROMPTS } from '@/engine/decide';
import {
  DOCKED_SYSTEM,
  DOCKED_WHOLE_CHARS,
  dockedGist,
  dockedPrompt,
  parseDocked,
} from '@/engine/docked-logic';
import { type Attachment, fileGist } from '@/engine/shared-doc-logic';

const mockAsk = jest.fn();
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({ askLlm: (...a: unknown[]) => mockAsk(...a) }));

const filler = (n: number) =>
  Array.from({ length: n }, (_, i) => `Paragraph ${i} is about nothing in particular.`).join(
    '\n\n',
  );
const long = `Rules of the sailing club.\n\n${filler(80)}\n\nThe mooring costs 70 crowns.\n\n${filler(80)}`;

test('a short file is read whole; of a long one its beginning and the passage nearest the question', () => {
  expect(dockedGist('a.txt', 'Keys are at the "desk".', 'keys?')).toEqual({
    name: 'a.txt',
    begins: "Keys are at the 'desk'.",
    near: '',
  });
  const g = dockedGist('club.pdf', long, 'What does the mooring cost?')!;
  expect(g.begins).toContain('sailing club');
  expect(g.near).toContain('70 crowns');
  // No word in common (another language than the file's): the beginning is all there is.
  expect(dockedGist('club.pdf', long, 'いくら')!.near).toBe('');
  // Never the whole file: the check must stay short on the phone.
  for (const q of ['What does the mooring cost?', 'Paragraph nothing particular'])
    expect(dockedPrompt(q, dockedGist('club.pdf', long, q)!).length).toBeLessThan(
      2 * DOCKED_WHOLE_CHARS,
    );
});

test('a file with no words yet has nothing to read a question against', () => {
  const a = (x: Partial<Attachment>): Attachment => ({ kind: 'pdf', name: 'x', at: 0, ...x });
  expect(fileGist(a({ kind: 'audio', progress: 0.4 }), 'q')).toBeNull();
  // A photo has no words, but a general question asked beside one is told apart from it.
  expect(fileGist(a({ kind: 'image', path: '/p.jpg' }), 'q')).toMatchObject({ begins: 'A photo.' });
  expect(fileGist(a({ kind: 'image', path: '/p.jpg', error: 'x' }), 'q')).toBeNull();
  expect(fileGist(a({ text: 'Hello', error: 'damaged' }), 'q')).toBeNull();
  expect(fileGist(a({ text: 'Hello' }), 'q')?.begins).toBe('Hello');
  expect(fileGist(a({ kind: 'sheet', summary: '3 rows', text: 'a | b' }), 'q')?.begins).toBe(
    '3 rows a | b',
  );
  expect(
    fileGist(a({ kind: 'video', frameNotes: 'a harbour', text: 'mind the step' }), 'q')?.begins,
  ).toMatch(/a harbour.*mind the step/);
});

test('only its own clear word takes a question away from the file', () => {
  expect(parseDocked('world')).toBe(false);
  expect(parseDocked(' World.')).toBe(false);
  expect(parseDocked('said')).toBe(true);
  expect(parseDocked('unsaid')).toBe(true);
  for (const unclear of ['', 'worldwide', 'document', '世界', '?'])
    expect(parseDocked(unclear)).toBeNull();
});

test('one short pass, its prompt read in ahead, with what was said before it', async () => {
  mockAsk.mockResolvedValue({ text: 'world' });
  const gist = dockedGist('club.pdf', long, 'And its capital?')!;
  const before = { q: 'Where is Norway?', a: 'In the north of Europe.' };
  expect(await aboutDocked('And its capital?', gist, before)).toBe(false);
  const [prompt, , , o] = mockAsk.mock.calls[0];
  expect(prompt).toContain('In the north of Europe.');
  expect(o).toMatchObject({ system: DOCKED_SYSTEM, scratch: true, diskSystem: true });
  expect(CHECK_PROMPTS).toContain(DOCKED_SYSTEM);
});
