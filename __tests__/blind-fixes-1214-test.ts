import { writtenIn, languageLine } from '@/engine/written-language';
import {
  budgetText,
  budgetQuestion,
  isLongInput,
  longInputLine,
  ANSWER_BUDGET_CHARS,
  LONG_INPUT_CHARS,
} from '@/engine/long-input';
import {
  closeTruncated,
  fillPrompt,
  parseFillReply,
  toolByName,
  LONG_FILL_NOTE,
} from '@/engine/tools-logic';
import { phraseForOther, translatePrompt } from '@/integrations/translate';
import { systemPrompt } from '@/engine/prompts';

describe('written language (script, no word lists)', () => {
  it('reads kana as Japanese and Han alone as Chinese', () => {
    expect(writtenIn('今日は天気がいいですね')?.language).toBe('Japanese');
    expect(writtenIn('我想知道明天会不会下雨')?.language).toBe('Chinese');
  });
  it('reads Hangul as Korean and names a shared script as the script', () => {
    expect(writtenIn('배터리가 너무 빨리 닳아요')?.language).toBe('Korean');
    const c = writtenIn('Мой телефон очень медленно работает');
    expect(c?.script).toBe('Cyrillic');
    expect(c?.language).toBeUndefined();
  });
  it('leaves Latin script, short text and mixed text mostly Latin alone', () => {
    expect(writtenIn('Mi teléfono se apaga solo')).toBeNull();
    expect(writtenIn('ok')).toBeNull();
    expect(writtenIn('Please translate this word: 猫 and then tell me more about it')).toBeNull();
  });
  it('writes a prompt line only for a non-Latin script', () => {
    expect(languageLine('Hello there')).toBe('');
    expect(languageLine('Мой телефон очень медленно работает')).toContain('Cyrillic');
    expect(languageLine('배터리가 너무 빨리 닳아요')).toContain('Korean');
  });
  it('asks the model for the language of the question in the system prompt', () => {
    expect(systemPrompt('android')).toContain('another language');
  });
});

describe('long input budget', () => {
  const sentence = 'Item number one needs a decision by Friday. ';
  const long = sentence.repeat(200).trim();
  it('leaves short text whole and cuts long text to the budget with a note', () => {
    expect(budgetText('short', 100)).toBe('short');
    const out = budgetQuestion(long);
    expect(out.length).toBeLessThan(ANSWER_BUDGET_CHARS + 120);
    expect(out).toContain('characters left out');
    expect(out.startsWith('Item number one')).toBe(true);
    expect(out.endsWith('Friday.')).toBe(true);
  });
  it('knows a long message and asks for a short list of actions only for it', () => {
    expect(isLongInput('x'.repeat(LONG_INPUT_CHARS))).toBe(false);
    expect(isLongInput('x'.repeat(LONG_INPUT_CHARS + 1))).toBe(true);
    expect(longInputLine('hi')).toBe('');
    expect(longInputLine(long)).toContain('do not repeat it: say in one sentence what it is');
  });
  it('budgets the arguments prompt and tells the model to keep values short', () => {
    const spec = toolByName('note')!;
    const p = fillPrompt(long, new Date(2026, 11, 14, 9, 0), spec);
    expect(p.length).toBeLessThan(long.length / 2);
    expect(p).toContain(LONG_FILL_NOTE);
    expect(fillPrompt('short request', new Date(), spec)).not.toContain(LONG_FILL_NOTE);
  });
});

describe('a reply cut off by the token limit', () => {
  it('closes an open string and braces', () => {
    expect(JSON.parse(closeTruncated('{"text": "buy milk and eggs, then call')!)).toEqual({
      text: 'buy milk and eggs, then call',
    });
  });
  it('drops a key left without a value', () => {
    expect(JSON.parse(closeTruncated('{"a": "x", "b"')!)).toEqual({ a: 'x' });
    expect(JSON.parse(closeTruncated('{"a": "x", "b":')!)).toEqual({ a: 'x' });
  });
  it('is read as a call by parseFillReply', () => {
    const c = parseFillReply('{"text": "dentist on Monday, pay the rent', 'note');
    expect(c?.tool).toBe('note');
    expect(c?.args.text).toBe('dentist on Monday, pay the rent');
  });
  it('keeps nested objects readable', () => {
    const c = parseFillReply('{"args": {"text": "one", "to": "Greek", "x": {"y": "z', 'translate');
    expect(c?.args.to).toBe('Greek');
  });
  it('returns null when no object started', () => {
    expect(closeTruncated('no json here')).toBeNull();
    expect(parseFillReply('no json here', 'note')).toBeNull();
  });
});

describe('the phrase for the other person', () => {
  it('takes a quoted span from a whole-instruction text', () => {
    const q = 'Tell the waiter “I would like the bill, please” in Portuguese';
    expect(phraseForOther(q, q)).toBe('I would like the bill, please');
  });
  it('takes what follows a short lead-in colon', () => {
    const q = 'Say this to the pharmacist in Italian: do you have something for a sore throat?';
    expect(phraseForOther(q, q)).toBe('do you have something for a sore throat?');
  });
  it('leaves a text the model already narrowed, and plain text, alone', () => {
    const q = 'Translate where is the station into Czech';
    expect(phraseForOther(q, 'where is the station')).toBe('where is the station');
    expect(phraseForOther(q, q)).toBe(q);
    expect(phraseForOther("It's fine, I don't mind", "It's fine, I don't mind")).toBe(
      "It's fine, I don't mind",
    );
  });
  it('asks the model to translate only the phrase meant for someone else', () => {
    expect(translatePrompt('x', 'French')).toContain('only that phrase');
  });
});
