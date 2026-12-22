import { Conversation } from '@/engine/conversation';
import { questionPart, SYSTEM_PROMPT } from '@/engine/prompts';
import { forSpeech } from '@/engine/sentences';
import { type ChatMessage, lastExchange, withoutExchange } from '@/features/ask/chat-logic';
import {
  factPrompt,
  parseSensitive,
  sensitiveCheckPrompt,
  unmarked,
} from '@/memory/fact-extraction';
import { parseInline, parseMarkdown, plainText } from '@/ui/markdown-logic';

// --- Edit and Try again: the last exchange only ---

const q = (id: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  role: 'user',
  text: 'How do I make pancakes?',
  at: 1,
  ...extra,
});
const a = (id: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({
  id,
  role: 'assistant',
  text: 'Mix flour, eggs and milk.',
  at: 1,
  momentId: 7,
  ...extra,
});

test('the last saved model answer and its question can be redone', () => {
  const msgs = [q('u1'), a('a1', { momentId: 3 }), q('u2'), a('a2')];
  const x = lastExchange(msgs);
  expect(x?.question.id).toBe('u2');
  expect(x?.reply.id).toBe('a2');
  expect(withoutExchange(msgs, x!).map((m) => m.id)).toEqual(['u1', 'a1']);
});

test.each<[string, ChatMessage[]]>([
  ['still being written', [q('u'), a('a', { pending: true })]],
  ['a rule reply (nothing saved)', [q('u'), a('a', { momentId: undefined })]],
  ['a draft card', [q('u'), a('a', { draftId: 'd1' })]],
  ['off the record', [q('u', { offRecord: true }), a('a', { offRecord: true })]],
  [
    'a photo question',
    [q('u', { media: [{ momentAt: 1, kind: 'photo', path: '/p.jpg' }] }), a('a')],
  ],
  ['an answer that is not last', [q('u'), a('a'), { ...a('in'), role: 'assistant' }, q('u2')]],
  ['empty chat', []],
])('no Edit / Try again for %s', (_, msgs) => {
  expect(lastExchange(msgs)).toBeNull();
});

test('taking back the last turn: gone from the chat, and the model starts a fresh chat', () => {
  const c = new Conversation({ summary: '', turns: [] });
  c.record('first', 'one', 100, 1000);
  c.started(400);
  c.record('second', 'two', 100, 2000);
  expect(c.keepHistory()).toBe(true);
  expect(c.dropLast('two')).toBe(true);
  expect(c.state.turns.map((t) => t.q)).toEqual(['first']);
  expect(c.keepHistory()).toBe(false); // the old answer is not in the next model chat
  expect(c.idleFor(3000)).toBe(2000);
});

test('a different last answer is left alone (the chat still restarts)', () => {
  const c = new Conversation({ summary: '', turns: [{ q: 'x', a: 'y', at: 1 }] });
  c.started(100);
  expect(c.dropLast('something else')).toBe(false);
  expect(c.state.turns).toHaveLength(1);
  expect(c.keepHistory()).toBe(false);
});

// --- Answer length ---

test('a length the user asks for beats the usual short answer (phone check: 100 words gave 40–58)', () => {
  // The model reads the length from the request: no word list or number rule in code.
  expect(SYSTEM_PROMPT).toMatch(/one to three short sentences, unless asked for[^.]*a set length/);
  expect(SYSTEM_PROMPT).toContain('at that length');
});

// --- Formatted answers ---

test('typed answers may use markdown; spoken ones are marked plain', () => {
  expect(SYSTEM_PROMPT).toContain('markdown');
  expect(SYSTEM_PROMPT).not.toContain('no lists or markdown');
  const now = new Date(2026, 10, 26, 12);
  expect(questionPart('a recipe for scones', now)).toMatch(/\nQuestion: a recipe for scones$/);
  expect(questionPart('a recipe for scones', now, true)).toMatch(
    /\nQuestion \(spoken\): a recipe for scones$/,
  );
});

test('a recipe: heading, steps, bullets and bold', () => {
  const b = parseMarkdown(
    '## Scones\n\nYou need:\n- 225 g **self-raising** flour\n- 55 g butter\n\n1. Heat the oven.\n2. Rub in the butter.',
  );
  expect(b.map((x) => x.kind)).toEqual(['heading', 'para', 'item', 'item', 'item', 'item']);
  expect(b[2]).toEqual({
    kind: 'item',
    marker: '•',
    indent: 0,
    spans: [{ text: '225 g ' }, { text: 'self-raising', bold: true }, { text: ' flour' }],
  });
  expect(b[5]).toMatchObject({ marker: '2.', spans: [{ text: 'Rub in the butter.' }] });
});

test('a small table', () => {
  const b = parseMarkdown('| Plan | Price |\n|---|---:|\n| Basic | £5 |\n| Pro | £9 |\nDone.');
  expect(b[0]).toEqual({
    kind: 'table',
    header: [[{ text: 'Plan' }], [{ text: 'Price' }]],
    rows: [
      [[{ text: 'Basic' }], [{ text: '£5' }]],
      [[{ text: 'Pro' }], [{ text: '£9' }]],
    ],
    align: ['left', 'right'],
  });
  expect(b[1]).toEqual({ kind: 'para', spans: [{ text: 'Done.' }] });
});

test('steps: a lazily numbered list is drawn in order, and its lines that go on stay in it', () => {
  const b = parseMarkdown(
    '1. Unplug it.\n1. Wait ten\n   seconds.\n1. Plug it in.\n   - check the light\n1. Try again.\n\nThen:\n\n1. Ring support.',
  );
  expect(b.filter((x) => x.kind === 'item').map((x) => x.kind === 'item' && x.marker)).toEqual([
    '1.',
    '2.',
    '3.',
    '•',
    '4.',
    '1.',
  ]);
  expect(b[1]).toMatchObject({ spans: [{ text: 'Wait ten seconds.' }] });
  // A list that says where it starts keeps its numbers.
  const later = parseMarkdown('3. Three\n4. Four');
  expect(later.map((x) => x.kind === 'item' && x.marker)).toEqual(['3.', '4.']);
  // Words after a step with no indent are a paragraph of their own.
  expect(parseMarkdown('1. Step\nAfter.').map((x) => x.kind)).toEqual(['item', 'para']);
});

test('headings keep their level; an underlined line is a heading; a line across is a rule', () => {
  expect(parseMarkdown('# A\n### C')).toMatchObject([
    { kind: 'heading', level: 1 },
    { kind: 'heading', level: 3 },
  ]);
  expect(parseMarkdown('Packing list\n===\n- socks')).toMatchObject([
    { kind: 'heading', level: 1, spans: [{ text: 'Packing list' }] },
    { kind: 'item' },
  ]);
  expect(parseMarkdown('Before\n\n---\n\nAfter').map((x) => x.kind)).toEqual([
    'para',
    'rule',
    'para',
  ]);
  expect(parseMarkdown('Title\n---').map((x) => x.kind)).toEqual(['heading']);
  expect(parseMarkdown('***').map((x) => x.kind)).toEqual(['rule']);
  expect(plainText('One\n\n---\n\nTwo')).toBe('One\nTwo');
});

test('tables: alignment from the rule, figures to the right, rows fitted to the header', () => {
  const [t] = parseMarkdown(
    '| Item | Qty | Note |\n|:--|---|:--:|\n| Rice | 2 kg | dry |\n| Eggs | 12 |\n| Milk | 1 | x | extra |',
  );
  expect(t).toMatchObject({ kind: 'table', align: ['left', 'right', 'center'] });
  if (t.kind !== 'table') throw new Error('not a table');
  expect(t.rows.map((r) => r.length)).toEqual([3, 3, 3]);
  expect(parseMarkdown('| Day | Plan |\n|---|---|\n| Mon | gym |')[0]).toMatchObject({
    align: ['left', 'left'],
  });
});

test('a table is read row by row with its column names', () => {
  expect(plainText('| Plan | Price |\n|---|---|\n| Basic | £5 |\n| Pro | |')).toBe(
    'Plan: Basic, Price: £5\nPlan: Pro',
  );
  // Still streaming, no rows yet: the column names.
  expect(plainText('| Plan | Price |\n|---|---|')).toBe('Plan, Price');
});

test('plain answers stay one paragraph; pipes without a rule line are text', () => {
  expect(parseMarkdown('It is 12 degrees.\nTake a coat.')).toEqual([
    { kind: 'para', spans: [{ text: 'It is 12 degrees.\nTake a coat.' }] },
  ]);
  expect(parseMarkdown('a | b')[0].kind).toBe('para');
});

test('inline marks; unfinished marks while streaming are hidden, not shown as stars', () => {
  expect(parseInline('a *b* and `c`')).toEqual([
    { text: 'a ' },
    { text: 'b', italic: true },
    { text: ' and ' },
    { text: 'c', code: true },
  ]);
  expect(parseInline('Step **one')).toEqual([{ text: 'Step one' }]);
  expect(parseInline('3 * 4 = 12')).toEqual([{ text: '3 * 4 = 12' }]);
  expect(parseInline('snake_case_name')).toEqual([{ text: 'snake_case_name' }]);
});

test('read aloud: list bullets and table pipes are not spoken', () => {
  expect(forSpeech('- 225 g **flour**')).toBe('225 g flour');
  expect(forSpeech('1. Heat the oven.')).toBe('1. Heat the oven.');
  expect(forSpeech('| Basic | £5 |')).toBe('Basic, £5');
  expect(forSpeech('|---|---:|')).toBe('');
  expect(forSpeech('Rice\n---\n***\nEggs\n===')).toBe('Rice Eggs');
});

// --- Private facts are not suggested ---

test('owner facts: private topics are left out unless allowed', () => {
  expect(factPrompt(['my code is 4512'])).toContain(
    'Leave out anything about health, religion or beliefs, sexuality, politics or money.',
  );
  expect(factPrompt(['my code is 4512'], true)).not.toContain('Leave out');
});

test('owner facts the check marks private are dropped; an unclear check drops all', () => {
  const facts = ['My locker code is 4512.', 'My diagnosis is type 2 diabetes.'];
  expect(unmarked(facts, parseSensitive('2', 2))).toEqual(['My locker code is 4512.']);
  expect(unmarked(facts, parseSensitive('NONE', 2))).toEqual(facts);
  expect(unmarked(facts, parseSensitive('not sure', 2))).toEqual([]);
});

test('person facts: the model says which lines are private', () => {
  const p = sensitiveCheckPrompt(['I live in Leeds', 'I am diabetic']);
  expect(p).toContain('1. I live in Leeds\n2. I am diabetic');
  expect(parseSensitive('2', 2)).toEqual(new Set([1]));
  expect(parseSensitive('1, 2.', 2)).toEqual(new Set([0, 1]));
  expect(parseSensitive('NONE', 2)).toEqual(new Set());
  expect(parseSensitive('None of them.', 2)).toEqual(new Set());
  // Out of range or no answer: unclear, so every line counts as private.
  expect(parseSensitive('7', 2)).toBeNull();
  expect(parseSensitive('I am not sure', 2)).toBeNull();
});
