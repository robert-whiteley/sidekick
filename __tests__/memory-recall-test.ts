/**
 * Memory across time, the pure side: a fact told again replaces the one it corrects, and "what do
 * you know about me?" lists everything kept (fact-extraction.ts, about-you.ts, search-logic.ts).
 */
import { aboutYou, FACTS_LISTED } from '@/memory/about-you';
import {
  parseSensitive,
  replaceCandidates,
  replacedBy,
  replacePrompt,
  sameThing,
} from '@/memory/fact-extraction';
import { askedPart, exchangeText } from '@/memory/search-logic';

const SAVED = [
  'The bins go out on Monday',
  "My sister's birthday is 4 March",
  'My door code is 4512',
  'I like oat milk',
];

describe('a fact told again', () => {
  it('offers the model only saved facts that share words with it', () => {
    expect(replaceCandidates('The bins go out on Tuesday', SAVED)).toEqual([
      'The bins go out on Monday',
    ]);
    expect(replaceCandidates('My dentist is Dr Shah', SAVED)).toEqual([]);
    // Already said by a saved fact: nothing to replace.
    expect(replaceCandidates('My door code is 4512', SAVED)).toEqual([]);
    const p = replacePrompt('The bins go out on Tuesday', ['The bins go out on Monday']);
    expect(p).toContain('"The bins go out on Tuesday"');
    expect(p).toMatch(/1\. The bins go out on Monday$/);
  });

  it('replaces a fact it contradicts word for word with no model', () => {
    expect(replacedBy('My door code is 9921', ['My door code is 4512'], null)).toEqual([
      'My door code is 4512',
    ]);
  });

  it('replaces the model’s pick only when both are about the same thing', () => {
    const c = ['The bins go out on Monday', "My sister's birthday is 4 March"];
    expect(replacedBy('The bins go out on Tuesday', c, parseSensitive('1', 2))).toEqual([c[0]]);
    // A pick about something else stays saved.
    expect(replacedBy("My brother's birthday is 9 May", [c[1]], parseSensitive('1', 1))).toEqual(
      [],
    );
    // NONE, or a reply that can't be read: nothing is replaced, both are kept.
    expect(replacedBy('The bins go out on Tuesday', c, parseSensitive('NONE', 2))).toEqual([]);
    expect(replacedBy('The bins go out on Tuesday', c, parseSensitive('hmm', 2))).toEqual([]);
    expect(sameThing('I like oat milk', 'I like oat milk in coffee')).toBe(true);
    expect(sameThing('My car is red', 'My door code is 4512')).toBe(false);
  });
});

describe('what the owner typed, from a saved exchange', () => {
  it('is the question side', () => {
    expect(askedPart(exchangeText('my code is 2468\nkeep it', 'Noted.\nA: x'))).toBe(
      'my code is 2468\nkeep it',
    );
    expect(askedPart('no marker')).toBe('no marker');
  });
});

describe('what do you know about me', () => {
  it('lists every saved fact, what waits, what else is kept and how to remove it', () => {
    const t = aboutYou({
      saved: ['My door code is 4512', 'I like oat milk'],
      suggested: 1,
      people: 3,
      todos: 2,
      notes: 0,
      moments: 120,
    });
    expect(t).toContain('Facts I have saved about you (2):\n- My door code is 4512\n- I like oat');
    expect(t).toContain('1 suggested fact from what you said waits for your yes');
    expect(t).toContain('Also kept on this phone: 3 people, 2 to-dos, 120 memories');
    expect(t).not.toContain('0 notes');
    expect(t).toContain('say “forget …”');
  });

  it('says so when nothing is saved, and points to Memory for a long list', () => {
    const none = aboutYou({ saved: [], suggested: 0, people: 0, todos: 0, notes: 0, moments: 0 });
    expect(none).toContain('I have no facts saved about you yet');
    expect(none).not.toContain('Also kept');
    const many = aboutYou({
      saved: Array.from({ length: FACTS_LISTED + 4 }, (_, i) => `Fact ${i}`),
      suggested: 0,
      people: 0,
      todos: 0,
      notes: 0,
      moments: 0,
    });
    expect(many).toContain('and 4 more in Memory');
  });
});
