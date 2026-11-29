import { Conversation } from '../src/engine/conversation';
import {
  type ChatMessage,
  keptVersions,
  shownVersion,
  versionsOf,
  withVersion,
} from '../src/features/ask/chat-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const reply = (over: Partial<ChatMessage> = {}): ChatMessage => ({
  id: 'a1',
  role: 'assistant',
  text: 'Lima.',
  at: 10,
  momentId: 4,
  ...over,
});

describe('answer versions (chat-logic.ts)', () => {
  test('one answer is its only version; Try again keeps it, not a failed or empty one', () => {
    const r = reply({ web: [], stopped: true });
    expect(versionsOf(r)).toEqual([{ text: 'Lima.', web: [], stopped: true }]);
    expect(keptVersions(r)).toEqual([{ text: 'Lima.', web: [], stopped: true }]);
    expect(keptVersions(reply({ text: '', failed: { message: 'x' } }))).toEqual([]);
    expect(keptVersions(reply({ text: '  ' }))).toEqual([]);
    // A picture is saved with its drawing; off the record nothing is kept.
    expect(keptVersions(reply({ picture: { prompt: 'a cat' } }))).toEqual([]);
    expect(keptVersions(reply({ offRecord: true }))).toEqual([]);
  });

  test('flipping shows the other version and keeps the one left as it was', () => {
    const r = reply({
      text: 'Lima, the capital.',
      web: [{ title: 'W', url: 'https://w.example' } as never],
      versions: [{ text: 'Lima.' }, { text: '' }],
      version: 1,
    });
    const v1 = withVersion(r, 0);
    expect(v1).toMatchObject({ text: 'Lima.', version: 0, momentId: 4, id: 'a1' });
    expect(v1.web).toBeUndefined();
    expect(v1.versions).toEqual([{ text: 'Lima.' }, shownVersion(r)]);
    const back = withVersion(v1, 1);
    expect(back).toMatchObject({ text: 'Lima, the capital.', version: 1 });
    expect(back.web).toHaveLength(1);
    // Out of range or the one shown: the same message.
    expect(withVersion(v1, 0)).toBe(v1);
    expect(withVersion(v1, 2)).toBe(v1);
    expect(withVersion(v1, -1)).toBe(v1);
    expect(withVersion(reply(), 0)).toEqual(reply());
  });

  test('a failed Try again is a version too: flipping clears its error on the earlier one', () => {
    const failed = reply({
      text: '',
      momentId: undefined,
      failed: { message: 'Sorry' },
      versions: [{ text: 'Lima.' }, { text: '' }],
      version: 1,
    });
    const v1 = withVersion(failed, 0);
    expect(v1.failed).toBeUndefined();
    expect(v1.text).toBe('Lima.');
    expect(withVersion(v1, 1).failed).toEqual({ message: 'Sorry' });
    // Trying again from here keeps the good one only.
    expect(keptVersions(v1)).toEqual([{ text: 'Lima.' }]);
  });
});

describe('Conversation.swapAnswer: the model sees the version on screen', () => {
  const chat = () => {
    const c = new Conversation();
    c.started(100);
    c.record('a?', 'A1', 10, 100);
    c.record('b?', 'B2', 10, 200);
    c.record('c?', 'C1', 10, 300);
    return c;
  };

  test('the shown version replaces the answer, in place, and the chat restarts', () => {
    const c = chat();
    expect(c.keepHistory()).toBe(true);
    expect(c.swapAnswer('b?', 'B2', 'B1', 190)).toBe(true);
    expect(c.state.turns.map((t) => t.a)).toEqual(['A1', 'B1', 'C1']);
    expect(c.keepHistory()).toBe(false);
  });

  test('a failed version takes the turn out; flipping back puts it in its place', () => {
    const c = chat();
    expect(c.swapAnswer('b?', 'B2', undefined, 190)).toBe(true);
    expect(c.state.turns.map((t) => t.q)).toEqual(['a?', 'c?']);
    expect(c.swapAnswer('b?', undefined, 'B1', 190)).toBe(true);
    expect(c.state.turns.map((t) => `${t.q}${t.a}`)).toEqual(['a?A1', 'b?B1', 'c?C1']);
  });

  test('an answer already summarised away changes nothing', () => {
    const c = chat();
    expect(c.swapAnswer('z?', 'gone', 'other', 50)).toBe(false);
    expect(c.swapAnswer('z?', undefined, undefined, 50)).toBe(false);
    expect(c.state.turns).toHaveLength(3);
  });
});
