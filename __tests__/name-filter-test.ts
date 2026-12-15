import { looksLikeName, nameFromModel } from '../src/integrations/name-filter';
import { describeThreads } from '../src/integrations/messages';
import { describeTexts } from '../src/integrations/sms-logic';

describe('a model-written filter is a name, never a sentence', () => {
  it('keeps short names, in any script', () => {
    expect(nameFromModel('Priya', 'any messages from Priya?')).toBe('Priya');
    expect(nameFromModel('Mary Jane', 'what did Mary Jane write')).toBe('Mary Jane');
    expect(nameFromModel('Müller', 'gibt es Nachrichten von Müller?')).toBe('Müller');
    expect(nameFromModel('田中', '田中さんからのメッセージはある？')).toBe('田中');
  });
  it('drops the request echoed back', () => {
    expect(
      nameFromModel('anything from the neighbours today', 'anything from the neighbours today'),
    ).toBeNull();
    expect(nameFromModel('Gibt es neue Nachrichten?', 'Gibt es neue Nachrichten?')).toBeNull();
    expect(nameFromModel('hay mensajes nuevos', '¿Hay mensajes nuevos?')).toBeNull();
    expect(nameFromModel('Did anyone write', 'Did anyone write to me')).toBeNull();
  });
  it('drops sentences and long values', () => {
    expect(looksLikeName('what did the plumber say about it?')).toBe(false);
    expect(looksLikeName('He said hello. Then left')).toBe(false);
    expect(looksLikeName('one two three four five')).toBe(false);
    expect(looksLikeName('')).toBe(false);
    expect(looksLikeName(null)).toBe(false);
  });
  it('replies never splice a sentence in as a name', () => {
    expect(describeThreads([], 'did the plumber write back?')).toBe('No new messages.');
    const ask = {
      type: 'texts' as const,
      name: 'ist etwas angekommen?',
      last: false,
      unread: true,
      range: null,
    };
    expect(describeTexts([], ask, 0)).toBe('No new texts.');
  });
});
