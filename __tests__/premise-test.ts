/**
 * The premise check (premise-logic.ts): the statement a question makes, the sentences of the
 * sources picked for it by code, the verdict read from the text alone, and the one line the
 * answer gets, only when the sources show the statement to be wrong. The sentences are this
 * file's own.
 */
import {
  CLAIM_SYSTEM,
  claimPrompt,
  evidenceFor,
  EVIDENCE_CHARS,
  parseClaim,
  parseVerdict,
  VERDICT_SYSTEM,
  verdictPrompt,
  wrongNote,
} from '@/engine/premise-logic';
import { CHECK_PROMPTS, claimOf, claimVerdict } from '@/engine/decide';
import { askLlm } from '@/engine/llm';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

describe('the statement', () => {
  it('is the reply’s first line', () => {
    expect(parseClaim('Lima is the capital of Chile.')).toBe('Lima is the capital of Chile.');
    expect(parseClaim('Statement: “Lima is the capital of Chile.”\nmore')).toBe('Lima is the capital of Chile.'); // prettier-ignore
  });

  it('is null for NONE, a question written back, a topic or nothing', () => {
    expect(parseClaim('NONE')).toBeNull();
    expect(parseClaim('none.')).toBeNull();
    expect(parseClaim('')).toBeNull();
    expect(parseClaim('How deep is Lake Titicaca?')).toBeNull();
    expect(parseClaim('一番深い湖はどこですか？')).toBeNull();
    // A topic is no statement.
    expect(parseClaim('Lake depth')).toBeNull();
    // The request itself with a full stop.
    expect(parseClaim('Explain how locks work.', 'Explain how locks work')).toBeNull();
    expect(parseClaim('x'.repeat(200))).toBeNull();
  });

  it('the prompt holds the question and ends where the statement goes', () => {
    expect(claimPrompt(' Why is it so? ')).toBe('Question: Why is it so?\nStatement:');
    expect(CLAIM_SYSTEM).toMatch(/Write it in English/);
    expect(CLAIM_SYSTEM).toMatch(/Never put in an answer/);
  });
});

describe('the sentences picked from the sources', () => {
  const page =
    'Cusco is a city in the Peruvian Andes. It was the capital of the Inca Empire. ' +
    'Today about 430,000 people live there. The capital of Peru is Lima.';

  it('are those that share the statement’s or the question’s words, in their order', () => {
    const e = evidenceFor('Cusco is the capital of Peru.', 'How high is Cusco, the capital of Peru?', [page]); // prettier-ignore
    expect(e).toContain('The capital of Peru is Lima.');
    expect(e).toContain('Cusco is a city in the Peruvian Andes.');
    expect(e.indexOf('Cusco is a city')).toBeLessThan(e.indexOf('The capital of Peru'));
    expect(e).not.toContain('430,000');
  });

  it('come from several sources, within the length the verdict pass reads', () => {
    const long = Array.from({ length: 40 }, (_, i) => `Cusco fact number ${i} about the capital.`).join(' '); // prettier-ignore
    const e = evidenceFor('Cusco is the capital of Peru.', '', [long, 'Lima is the capital of Peru.']); // prettier-ignore
    expect(e.length).toBeLessThanOrEqual(EVIDENCE_CHARS + 4);
    expect(e).toContain('Lima is the capital of Peru.');
  });

  it('a source in another language is matched by the question’s own words', () => {
    const e = evidenceFor('Cusco is the capital of Peru.', '¿Qué altura tiene Cusco, la capital del Perú?', [
      'La capital del Perú es Lima. Cusco está a 3399 metros de altura.',
    ]); // prettier-ignore
    expect(e).toContain('La capital del Perú es Lima.');
    expect(evidenceFor('湖は北にある。', '湖はなぜ北にあるのですか？', ['湖は南の県にある。'])).toContain('湖は南'); // prettier-ignore
  });

  it('nothing when no sentence shares a word: there is nothing to check against', () => {
    expect(evidenceFor('Cusco is the capital of Peru.', '', ['Bread is baked from flour and water.'])).toBe(''); // prettier-ignore
    expect(evidenceFor('Cusco is the capital of Peru.', '', [])).toBe('');
  });
});

describe('the verdict', () => {
  it('is one word, read whatever its case', () => {
    expect(parseVerdict(' WRONG')).toBe('wrong');
    expect(parseVerdict('Right.')).toBe('right');
    expect(parseVerdict('UNSAID\n')).toBe('unsaid');
    expect(parseVerdict('The text')).toBeNull();
    expect(parseVerdict('')).toBeNull();
  });

  it('the prompt gives the text, then the statement', () => {
    const p = verdictPrompt('The capital of Peru is Lima.', 'Cusco is the capital of Peru.');
    expect(p).toBe(
      'Text: "The capital of Peru is Lima."\nStatement: "Cusco is the capital of Peru."\nBy the text alone:',
    );
    expect(VERDICT_SYSTEM).toMatch(/Use only the text, never what you know/);
  });
});

describe('the line for the answer', () => {
  const p = { claim: 'Cusco is the capital of Peru.', evidence: 'The capital of Peru is Lima.' };

  it('only when the sources show the statement to be wrong', () => {
    const n = wrongNote({ ...p, verdict: 'wrong' });
    expect(n).toContain('“Cusco is the capital of Peru.”');
    expect(n).toContain('The capital of Peru is Lima.');
    expect(n).toMatch(/your first sentence says plainly that it is not so/);
    expect(n).toMatch(/only asks for something, answer it .* leave this check unmentioned/);
  });

  it('nothing for right, unsaid, an unread verdict or no statement', () => {
    expect(wrongNote({ ...p, verdict: 'right' })).toBe('');
    expect(wrongNote({ ...p, verdict: 'unsaid' })).toBe('');
    expect(wrongNote({ ...p, verdict: null })).toBe('');
    expect(wrongNote(null)).toBe('');
  });
});

describe('the passes', () => {
  const reply = (text: string) =>
    jest.mocked(askLlm).mockResolvedValue({ text } as Awaited<ReturnType<typeof askLlm>>);

  it('are short, asked from their prompts on disk, and read ahead with the other checks', async () => {
    reply('Cusco is the capital of Peru.');
    expect(await claimOf('How high is Cusco, the capital of Peru?')).toBe('Cusco is the capital of Peru.'); // prettier-ignore
    reply('WRONG');
    expect(await claimVerdict('Cusco is the capital of Peru.', 'The capital of Peru is Lima.')).toBe('wrong'); // prettier-ignore
    const calls = jest.mocked(askLlm).mock.calls.map((c) => c[3]);
    expect(calls.map((o) => o?.system)).toEqual([CLAIM_SYSTEM, VERDICT_SYSTEM]);
    expect(calls.every((o) => o?.diskSystem && o?.scratch)).toBe(true);
    expect(calls[0]?.maxTokens).toBeLessThanOrEqual(24);
    expect(calls[1]?.maxTokens).toBeLessThanOrEqual(3);
    expect(CHECK_PROMPTS).toContain(CLAIM_SYSTEM);
    expect(CHECK_PROMPTS).toContain(VERDICT_SYSTEM);
  });

  it('a question that states nothing gives no statement', async () => {
    reply('How deep is Lake Titicaca?');
    expect(await claimOf('How deep is Lake Titicaca?')).toBeNull();
  });
});
