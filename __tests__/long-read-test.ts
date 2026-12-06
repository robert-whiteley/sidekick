/**
 * Reading in parts (long-read-logic.ts, long-read.ts): a long document or several things at
 * once, with the model mocked.
 */
import { readAndAnswer } from '@/engine/long-read';
import {
  joinSections,
  joinTables,
  lookupLine,
  lookupPassages,
  noteBatches,
  NOTHING_FOUND,
  parseScope,
  READ_LIMITS,
  readParts,
  SCOPE_SYSTEM,
  timeLeft,
} from '@/engine/long-read-logic';

const mockAsk = jest.fn();
let mockStopped = false;
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => mockAsk(...a),
  answerStopped: () => mockStopped,
}));

beforeEach(() => {
  mockAsk.mockReset();
  mockStopped = false;
});

const para = (word: string, n: number) =>
  Array.from({ length: n }, (_, i) => `${word} sentence number ${i} goes here.`).join(' ');
/** A text of [parts] readings, each paragraph about its own word. */
const book = (parts: number) =>
  Array.from({ length: parts * 4 }, (_, i) => para(`topic${i}`, 50)).join('\n\n');

describe('cutting into parts', () => {
  it('what fits one reading is one part, several things under their names', () => {
    expect(readParts([{ label: 'a', text: 'short' }])).toEqual({
      parts: [{ text: 'short', sections: [0] }],
      partial: false,
    });
    const two = readParts([
      { label: 'photo 1', text: 'Café 12.50' },
      { label: 'photo 2', text: '' },
      { label: 'photo 3', text: 'Books 8.00' },
    ]);
    expect(two.parts).toEqual([
      { text: '[photo 1]\nCafé 12.50\n\n[photo 3]\nBooks 8.00', sections: [0, 2] },
    ]);
    expect(readParts([{ label: 'a', text: '  ' }]).parts).toEqual([]);
  });

  it('short sections share a part; a long one is cut and each piece keeps its name', () => {
    const receipts = Array.from({ length: 30 }, (_, i) => ({
      label: `photo ${i + 1}`,
      text: para(`shop${i}`, 12),
    }));
    const { parts, partial } = readParts(receipts);
    expect(partial).toBe(false);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.length).toBeLessThan(6);
    expect(parts.every((p) => p.text.length <= READ_LIMITS.partChars)).toBe(true);
    // Every receipt is in exactly one part, whole.
    for (let i = 0; i < 30; i++)
      expect(parts.filter((p) => p.text.includes(`[photo ${i + 1}]\n`)).length).toBe(1);
    const long = readParts([
      { label: 'the contract', text: book(2) },
      { label: 'the letter', text: 'Dear Sir.' },
    ]);
    expect(long.parts[0].text.startsWith('[the contract]\n')).toBe(true);
    expect(long.parts[1].text.startsWith('[the contract, continued]\n')).toBe(true);
    expect(long.parts.at(-1)!.text).toContain('[the letter]\nDear Sir.');
  });

  it('nothing is lost: the parts hold every word, in order', () => {
    const text = book(3);
    const { parts } = readParts([{ label: 'x', text }]);
    const words = (s: string) => s.split(/\s+/).filter(Boolean);
    expect(words(parts.map((p) => p.text).join(' '))).toEqual(words(text));
  });

  it('more than the most parts: the rest is left out and said', () => {
    const huge = readParts([
      {
        label: 'x',
        text: 'Word. '.repeat((READ_LIMITS.partChars / 6) * (READ_LIMITS.maxParts + 2)),
      },
    ]);
    expect(huge.parts).toHaveLength(READ_LIMITS.maxParts);
    expect(huge.partial).toBe(true);
  });
});

describe('joining what the parts gave', () => {
  it('table rows are joined by code: one header, every row, text around them dropped', () => {
    const joined = joinTables([
      'Here you go:\n| Question | Answer |\n|---|---|\n| Capital of Peru? | Lima |',
      'NONE',
      '| question | answer |\n|---|---|\n| Capital of Chile? | Santiago |\n| A or B? | A \\| B |',
      '| Capital of Cuba? | Havana |',
    ]);
    expect(joined.split('\n')).toEqual([
      '| Question | Answer |',
      '| --- | --- |',
      '| Capital of Peru? | Lima |',
      '| Capital of Chile? | Santiago |',
      '| A or B? | A \\| B |',
      '| Capital of Cuba? | Havana |',
    ]);
    expect(joinTables(['NONE', 'nothing here'])).toBe('');
  });

  it('notes are batched to fit one reading', () => {
    const notes = Array.from({ length: 100 }, (_, i) => `Part ${i + 1}: ${'x'.repeat(390)}`);
    const batches = noteBatches(notes);
    expect(batches.flat()).toEqual(notes);
    expect(batches.every((b) => b.join('\n').length <= READ_LIMITS.partChars)).toBe(true);
    expect(batches.length).toBeGreaterThan(4);
  });

  it('time left is from the parts read so far', () => {
    expect(timeLeft(0, 10, 0)).toBe('');
    expect(timeLeft(2, 10, 60_000)).toBe(' (about 4 min left)');
    expect(timeLeft(9, 10, 90_000)).toBe(' (about a minute left)');
    expect(timeLeft(10, 10, 90_000)).toBe('');
  });
});

describe('looking up', () => {
  const text = book(3);

  it('the passages that match best, as many as fit one reading, in the text’s order', () => {
    const found = lookupPassages(
      [{ label: 'x', text }],
      'What does it say about topic7 and topic2?',
    );
    expect(found).not.toBeNull();
    expect(found!.text.length).toBeLessThanOrEqual(READ_LIMITS.singleChars);
    expect(found!.text).toContain('topic7 sentence');
    expect(found!.text.indexOf('topic2 sentence')).toBeLessThan(
      found!.text.indexOf('topic7 sentence'),
    );
    expect(found!.used).toBeLessThan(found!.of);
    expect(lookupLine(found!.used, found!.of)).toMatch(
      /^\(From the \d+ passages that best match, of \d+\./,
    );
  });

  it('no word in common: nothing to rank by, so all of it is read', () => {
    expect(lookupPassages([{ label: 'x', text }], 'Wie hoch ist die Kaution?')).toBeNull();
  });

  it('the scope letter: only a clear B looks up', () => {
    expect(parseScope('B')).toBe('lookup');
    expect(parseScope(' b.')).toBe('all');
    expect(parseScope('A')).toBe('all');
    expect(parseScope('')).toBe('all');
    expect(SCOPE_SYSTEM.length).toBeLessThan(800);
  });
});

describe('reading with the model', () => {
  const doc = { what: 'the document "book.epub"', sections: [{ label: 'x', text: book(3) }] };
  const isScope = (p: unknown) => String(p).startsWith('Request: ');

  it('a short text: one pass, no scope pass', async () => {
    mockAsk.mockResolvedValue({ text: ' Lima. ' });
    const r = await readAndAnswer(
      {
        what: 'the document "a.txt"',
        sections: [{ label: 'a', text: 'Lima is the capital.' }],
        question: 'Capital?',
      },
      () => {},
    );
    expect(r).toMatchObject({ text: 'Lima.', read: 1, of: 1 });
    expect(mockAsk).toHaveBeenCalledTimes(1);
  });

  it('all of a long text: every part read with progress, then the answer from the notes', async () => {
    mockAsk.mockImplementation(async (p: string) => ({
      text: isScope(p) ? 'A' : p.startsWith('Part ') ? 'a note' : 'The summary.',
    }));
    const steps: string[] = [];
    const r = await readAndAnswer(
      { ...doc, question: 'Summarise this.' },
      () => {},
      (s) => steps.push(s),
    );
    expect(r.text).toBe('The summary.');
    expect(r.read).toBe(r.of);
    expect(r.of).toBeGreaterThan(2);
    const parts = mockAsk.mock.calls.filter(([p]) => String(p).startsWith('Part '));
    expect(parts).toHaveLength(r.of);
    expect(steps).toContain(`Reading part 1 of ${r.of}…`);
    expect(steps.some((s) => /^Reading part 2 of \d+ \(about .* left\)…$/.test(s))).toBe(true);
    expect(steps.at(-1)).toBe('Writing the answer…');
    const last = String(mockAsk.mock.calls.at(-1)![0]);
    expect(last).toContain('Part 1: a note');
    expect(last).toContain('Summarise this.');
  });

  it('a look-up: one pass over the matching passages, and the answer says what it is from', async () => {
    mockAsk.mockImplementation(async (p: string) => ({ text: isScope(p) ? 'B' : 'It says X.' }));
    const r = await readAndAnswer({ ...doc, question: 'What does it say about topic5?' }, () => {});
    expect(mockAsk).toHaveBeenCalledTimes(2);
    expect(String(mockAsk.mock.calls[1][0])).toContain('topic5 sentence');
    expect(r.text).toMatch(/^It says X\.\n\n\(From the \d+ passages that best match/);
  });

  it('asked to read all of it: no scope pass', async () => {
    mockAsk.mockImplementation(async (p: string) => ({
      text: p.startsWith('Part ') ? 'NONE' : 'x',
    }));
    const r = await readAndAnswer({ ...doc, question: 'Anything on topic5?', all: true }, () => {});
    expect(mockAsk.mock.calls.some(([p]) => isScope(p))).toBe(false);
    expect(r.text).toBe(NOTHING_FOUND);
  });

  it('a table asked for: each part gives rows, code joins them, no combining pass', async () => {
    let n = 0;
    mockAsk.mockImplementation(async (p: string) => ({
      text: isScope(p) ? 'A' : `| Q | A |\n|---|---|\n| q${++n} | a${n} |`,
    }));
    const r = await readAndAnswer(
      {
        ...doc,
        question: 'Make flashcards from this as a CSV',
        shape: 'Reply with only a Markdown table.',
        rows: true,
      },
      () => {},
    );
    expect(r.text.split('\n')).toHaveLength(2 + r.of);
    expect(r.text).toContain('| q1 | a1 |');
    expect(r.text).toContain(`| q${r.of} | a${r.of} |`);
    expect(mockAsk).toHaveBeenCalledTimes(1 + r.of);
    const part = String(mockAsk.mock.calls[1][0]);
    expect(part).toContain(
      'Make flashcards from this as a CSV\nReply with only a Markdown table.\nOnly from this part.',
    );
  });

  it('Stop between parts ends the reading and says how far it got', async () => {
    let read = 0;
    mockAsk.mockImplementation(async (p: string) => {
      if (String(p).startsWith('Part ') && ++read === 2) mockStopped = true;
      return { text: isScope(p) ? 'A' : 'a note' };
    });
    const r = await readAndAnswer({ ...doc, question: 'Summarise this.' }, () => {});
    expect(r.stopped).toBe(true);
    expect(r.text).toBe(`Stopped after reading 2 of ${r.of} parts.`);
    expect(read).toBe(2);
  });

  it('notes of very many parts are written shorter in batches before the answer', async () => {
    mockAsk.mockImplementation(async (p: string) => ({
      text: isScope(p)
        ? 'A'
        : p.startsWith('Part ')
          ? 'n'.repeat(420)
          : p.includes('Write these notes shorter')
            ? 'short'
            : 'Done.',
    }));
    const steps: string[] = [];
    const r = await readAndAnswer(
      { what: 'the book', sections: [{ label: 'x', text: book(30) }], question: 'Summarise this.' },
      () => {},
      (s) => steps.push(s),
    );
    expect(r.text).toBe('Done.');
    expect(steps.some((s) => s.startsWith('Putting the notes together (1 of '))).toBe(true);
    const last = String(mockAsk.mock.calls.at(-1)![0]);
    expect(last.length).toBeLessThan(READ_LIMITS.partChars + 600);
    expect(last).toContain('short');
  });

  it('several things: the model is told which is which', async () => {
    mockAsk.mockResolvedValue({ text: 'The second is cheaper.' });
    await readAndAnswer(
      {
        what: 'the 2 files sent with the request',
        sections: [
          { label: 'the document "offer-a.txt"', text: 'Price: 100' },
          { label: 'the document "offer-b.txt"', text: 'Price: 90' },
        ],
        question: 'Which is cheaper?',
      },
      () => {},
    );
    const prompt = String(mockAsk.mock.calls[0][0]);
    expect(prompt).toContain(
      joinSections([
        { label: 'the document "offer-a.txt"', text: 'Price: 100' },
        { label: 'the document "offer-b.txt"', text: 'Price: 90' },
      ]),
    );
    expect(prompt).toContain('[the document "offer-b.txt"]\nPrice: 90');
  });
});
