/** Whether speech-to-text got the other person's language: the chat model's "HEARD:" line. */
import { heardBeforeSay, heardNotTheirs, parseHeardReply } from '@/engine/interpreter-heard';

describe('parseHeardReply', () => {
  it('reads YES and NO from the HEARD line, however the model formats it', () => {
    expect(parseHeardReply('HEARD: NO\nSAY: These body to the inside.')).toBe('no');
    expect(parseHeardReply('HEARD: YES\nSAY: The bus goes every day.')).toBe('yes');
    expect(parseHeardReply('**HEARD:** **NO**\nSAY: x')).toBe('no');
    expect(parseHeardReply('heard: no.')).toBe('no');
    expect(parseHeardReply('`HEARD: <YES>`\nSAY: x')).toBe('yes');
    expect(parseHeardReply('Note\nHEARD: NO')).toBe('no');
  });

  it('a missing or unreadable line is null: the turn is translated as before the check', () => {
    expect(parseHeardReply('SAY: Turn left here.')).toBeNull();
    expect(parseHeardReply('HEARD: maybe\nSAY: x')).toBeNull();
    expect(parseHeardReply('HEARD:')).toBeNull();
    expect(parseHeardReply('')).toBeNull();
    // A word starting with "no" in the translation is not the verdict.
    expect(parseHeardReply('SAY: Nobody heard it.')).toBeNull();
    expect(parseHeardReply('HEARD: NOT SURE')).toBeNull();
  });

  it('only NO stops the translation', () => {
    expect(heardNotTheirs('HEARD: NO\nSAY: x')).toBe(true);
    expect(heardNotTheirs('HEARD: YES\nSAY: x')).toBe(false);
    expect(heardNotTheirs('SAY: x')).toBe(false);
  });
});

describe('heardBeforeSay', () => {
  it('speaking may start only after HEARD: YES, written before SAY', () => {
    expect(heardBeforeSay('HEARD: YES\nSAY: Hello.')).toBe(true);
    expect(heardBeforeSay('HEARD: YES')).toBe(false);
    expect(heardBeforeSay('HEARD: NO\nSAY: Hello.')).toBe(false);
    expect(heardBeforeSay('SAY: Hello.\nHEARD: YES')).toBe(false);
    expect(heardBeforeSay('SAY: Hello.')).toBe(false);
  });
});
