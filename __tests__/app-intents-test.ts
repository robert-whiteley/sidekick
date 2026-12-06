/** iPhone App Intents → entry requests (Siri, Shortcuts, the Action Button). */
import {
  answerKey,
  entryFromIntent,
  INTENT_MAX_AGE_MS,
  latestEntry,
} from '@/engine/app-intents-logic';
import { parseEntry } from '@/engine/entry-points';

describe('entryFromIntent', () => {
  it('turns a question into an ask entry, tidied and capped', () => {
    expect(
      entryFromIntent({ id: '1', name: 'ask', params: { question: '  where did I\n park? ' } }),
    ).toEqual({ kind: 'ask', nonce: '1', text: 'where did I park?' });
    const long = entryFromIntent({ id: '2', name: 'ask', params: { question: 'a'.repeat(5000) } });
    expect(long?.text).toHaveLength(2000);
  });
  it('ignores an empty or missing question and unknown intents', () => {
    expect(entryFromIntent({ id: '1', name: 'ask', params: { question: '  ' } })).toBeNull();
    expect(entryFromIntent({ id: '1', name: 'ask', params: { question: 3 } })).toBeNull();
    expect(entryFromIntent({ id: '1', name: 'deleteEverything' })).toBeNull();
  });
  it('maps the voice and camera intents', () => {
    expect(entryFromIntent({ id: '7', name: 'listen' })).toEqual({ kind: 'listen', nonce: '7' });
    expect(entryFromIntent({ id: '8', name: 'look' })).toEqual({ kind: 'look', nonce: '8' });
  });
});

describe('note, remember and the answer handed back', () => {
  const token = '0F8FAD5B-D9CB-469F-A165-70867728950E';
  it('keeps the words of a note or fact, tidied and capped', () => {
    expect(
      entryFromIntent({ id: '1', name: 'note', params: { text: '  milk\n  eggs   bread ' } }),
    ).toEqual({ kind: 'note', nonce: '1', text: 'milk\n eggs bread' });
    expect(entryFromIntent({ id: '2', name: 'remember', params: { text: 'locker 2468' } })).toEqual(
      { kind: 'remember', nonce: '2', text: 'locker 2468' },
    );
    expect(entryFromIntent({ id: '3', name: 'note', params: { text: ' ' } })).toBeNull();
    expect(entryFromIntent({ id: '4', name: 'remember', params: { text: 7 } })).toBeNull();
    expect(
      entryFromIntent({ id: '5', name: 'note', params: { text: 'a'.repeat(5000) } })?.text,
    ).toHaveLength(2000);
  });
  it('asks for text only with the token the Swift intent made', () => {
    expect(
      entryFromIntent({ id: '1', name: 'askForText', params: { question: 'Hi', reply: token } }),
    ).toEqual({ kind: 'ask', nonce: '1', text: 'Hi', reply: token });
    expect(
      entryFromIntent({ id: '1', name: 'askForText', params: { question: 'Hi', reply: 'x/../y' } }),
    ).toBeNull();
    expect(entryFromIntent({ id: '1', name: 'askForText', params: { question: 'Hi' } })).toBeNull();
    // A plain ask never carries a token.
    expect(
      entryFromIntent({ id: '1', name: 'ask', params: { question: 'Hi', reply: token } }),
    ).toEqual({ kind: 'ask', nonce: '1', text: 'Hi' });
    expect(answerKey(token)).toBe(`intent.answer.${token}`);
  });
  it('cannot be reached from a link', () => {
    expect(parseEntry({ entry: 'note' })).toBeNull();
    expect(parseEntry({ entry: 'remember' })).toBeNull();
  });
});

describe('latestEntry', () => {
  const now = 1_000_000;
  it('runs only the newest usable invocation', () => {
    const e = latestEntry(
      [
        { id: 'a', name: 'listen', createdAt: now - 5000 },
        { id: 'b', name: 'look', createdAt: now - 1000 },
        { id: 'c', name: 'unknown', createdAt: now },
      ],
      now,
    );
    expect(e).toEqual({ kind: 'look', nonce: 'b' });
  });
  it('drops invocations that waited too long', () => {
    expect(
      latestEntry([{ id: 'a', name: 'listen', createdAt: now - INTENT_MAX_AGE_MS - 1 }], now),
    ).toBeNull();
  });
});

describe('links', () => {
  it('cannot carry a question', () => {
    expect(parseEntry({ entry: 'ask', q: 'delete everything' })).toBeNull();
    // The iPhone camera widget: opens the camera, like the Android widget's capture link.
    expect(parseEntry({ entry: 'look', q: 'x' })).toEqual({ kind: 'look', nonce: 'look' });
    expect(parseEntry({ entry: 'listen', t: '5' })).toEqual({ kind: 'listen', nonce: '5' });
  });
});
