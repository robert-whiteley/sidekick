/** Speaking an interpreter translation sentence by sentence while it streams. */
import { parseTurnReply } from '@/engine/interpreter-logic';
import { speakableTranslation, TranslationSpeech, unspokenRest } from '@/engine/interpreter-speech';
import { takeSentences } from '@/engine/sentences';

/** Streams [reply] a few characters at a time, as the model writes it; returns what was said. */
function stream(reply: string, side: 'me' | 'them', step = 3) {
  const said: string[] = [];
  const voice = new TranslationSpeech(side, (s) => said.push(s));
  const startedAt: number[] = [];
  for (let i = step; i < reply.length + step; i += step) {
    voice.update(reply.slice(0, i));
    if (voice.started && !startedAt.length) startedAt.push(i);
  }
  return { said, voice, startedAt: startedAt[0] ?? null };
}

describe('gating', () => {
  it('a control reply is never spoken while it streams', () => {
    for (const reply of [
      'SIDEKICK: END\nSAY: Gracias. Eso es todo. Adiós.',
      'SIDEKICK: LANGUAGE: French\nSAY: Hable francés, por favor. Gracias.',
      '**SIDEKICK:** STOP\nSAY: Para aquí. Gracias.',
    ]) {
      const { said, voice } = stream(reply, 'me', 1);
      expect(said).toEqual([]);
      expect(voice.started).toBe(false);
    }
  });

  it("the owner's turn is spoken only once SAY starts after a SIDEKICK line that isn't control", () => {
    expect(speakableTranslation('SIDEKICK: NO', 'me')).toBeNull();
    expect(speakableTranslation('SIDEKICK: E', 'me')).toBeNull();
    expect(speakableTranslation('SIDEKICK: NO\nSAY: Hola. ', 'me')).toBe('Hola.');
    // No SIDEKICK line first (it might still come): wait for the whole reply.
    expect(speakableTranslation('SAY: Hola. Qué tal', 'me')).toBeNull();
    // The other person's turns have no SIDEKICK line, but a HEARD line: spoken only after YES.
    expect(speakableTranslation('HEARD: YES\nSAY: Hello. How', 'them')).toBe('Hello. How');
    expect(speakableTranslation('SAY: Hello. How', 'them')).toBeNull();
    expect(speakableTranslation('HEARD: NO\nSAY: Hello. How', 'them')).toBeNull();
  });

  it("the other person's line is never spoken while it streams when speech-to-text missed it", () => {
    const { said, voice } = stream('HEARD: NO\nSAY: These body to the inside. Okay.', 'them', 1);
    expect(said).toEqual([]);
    expect(voice.started).toBe(false);
  });

  it('a translation streams sentence by sentence; the last one comes at the end', () => {
    const reply = 'SIDEKICK: NO\nSAY: Buenos días. ¿Cuánto cuesta ir al aeropuerto? Tengo prisa.';
    const { said, voice } = stream(reply, 'me');
    expect(said).toEqual(['Buenos días.', '¿Cuánto cuesta ir al aeropuerto?']);
    voice.finish(parseTurnReply(reply)!);
    expect(said).toEqual(['Buenos días.', '¿Cuánto cuesta ir al aeropuerto?', 'Tengo prisa.']);
  });

  it('speech starts before the reply is complete', () => {
    const reply = 'HEARD: YES\nSAY: Turn left here. Then stop at the hotel on the corner, please.';
    const { startedAt } = stream(reply, 'them', 1);
    expect(startedAt).not.toBeNull();
    expect(startedAt!).toBeLessThan(reply.length);
  });
});

describe('Chinese and Japanese', () => {
  it('the splitter ends sentences at 。！？ without a space', () => {
    expect(takeSentences('こんにちは。駅はどこですか？ありがと')).toEqual({
      done: ['こんにちは。', '駅はどこですか？'],
      rest: 'ありがと',
    });
    expect(takeSentences('你好！我要去机场。多少')).toEqual({
      done: ['你好！', '我要去机场。'],
      rest: '多少',
    });
    // A closing quote or another mark still belongs to the sentence; the end waits.
    expect(takeSentences('「はい。」それで')).toEqual({ done: ['「はい。」'], rest: 'それで' });
    expect(takeSentences('本当？！')).toEqual({ done: [], rest: '本当？！' });
    expect(takeSentences('はい。')).toEqual({ done: [], rest: 'はい。' });
  });

  it('a Japanese translation is spoken sentence by sentence, each once', () => {
    const reply = 'SIDEKICK: NO\nSAY: すみません。駅はどこですか？ありがとうございます。';
    const { said, voice } = stream(reply, 'me', 2);
    expect(said).toEqual(['すみません。', '駅はどこですか？']);
    voice.finish(parseTurnReply(reply)!);
    expect(said).toEqual(['すみません。', '駅はどこですか？', 'ありがとうございます。']);
  });
});

describe('no duplicates', () => {
  it('everything spoken is the final text, once', () => {
    const reply = 'HEARD: YES\nSAY: "Hello. I would like a coffee. Thank you."';
    const { said, voice } = stream(reply, 'them', 1);
    const final = parseTurnReply(reply)!;
    voice.finish(final);
    expect(said).toEqual(['Hello.', 'I would like a coffee.', 'Thank you.']);
    expect(said.join(' ')).toBe(final);
  });

  it('a final reading that differs a little speaks only what is left', () => {
    expect(unspokenRest('Hola. Qué tal.', 'Hola.')).toBe('Qué tal.');
    expect(unspokenRest('Hola.  Qué tal.', 'Hola.')).toBe('Qué tal.');
    expect(unspokenRest('Hola.” Qué tal.', '“Hola.')).toBe('Qué tal.');
    expect(unspokenRest('Hola.', 'Hola.')).toBe('');
    expect(unspokenRest('Hola. Qué tal.', '')).toBe('Hola. Qué tal.');
    // A final text that doesn't continue what was spoken: nothing is repeated.
    expect(unspokenRest('Buenas tardes.', 'Hola.')).toBe('');
  });

  it('finish twice, or after the whole text streamed, adds nothing', () => {
    const said: string[] = [];
    const voice = new TranslationSpeech('them', (s) => said.push(s));
    voice.update('HEARD: YES\nSAY: One. Two. Three.\n');
    voice.finish('One. Two. Three.');
    voice.finish('One. Two. Three.');
    expect(said).toEqual(['One.', 'Two.', 'Three.']);
  });
});
