/** The interpreter's pure logic: languages, prompts, reading the model's replies, routing. */
import {
  ASK_AGAIN,
  askAgainPrompt,
  endCheckPrompt,
  endConfirmed,
  androidSpeech,
  INTERPRET_LANGUAGES,
  INTERPRETER_NOT_OPEN,
  interpretLanguage,
  interpreterControl,
  keptWith,
  languageFromName,
  lastKept,
  parseControlReply,
  parseTurnReply,
  partialTranslation,
  STT_DIRS,
  sttEngine,
  sttWarmUp,
  theirLanguage,
  turnLine,
  turnPrompt,
  turnRules,
  VOICE_RECHECK_MS,
  voiceFromStatus,
  voiceRecheckDelay,
} from '@/engine/interpreter-logic';
import { catalogSystem, DECIDE_TOOLS, lockSafe } from '@/engine/decide-logic';
import { NOT_IN_ROUTINES, toolByName } from '@/engine/tools-logic';

const en = interpretLanguage('en')!;
const es = interpretLanguage('es')!;
const ja = interpretLanguage('ja')!;

describe('languages', () => {
  it('names the model gives map to a language we offer', () => {
    expect(languageFromName('Spanish')?.code).toBe('es');
    expect(languageFromName(' spanish. ')?.code).toBe('es');
    expect(languageFromName('es')?.code).toBe('es');
    expect(languageFromName('Español')?.code).toBe('es');
    expect(languageFromName('français')?.code).toBe('fr');
    expect(languageFromName('Brazilian Portuguese')?.code).toBe('pt');
    expect(languageFromName('Mandarin')?.code).toBe('zh');
    expect(languageFromName('Klingon')).toBeNull();
    expect(languageFromName('')).toBeNull();
  });
  it('German, Spanish, French use Canary; other European ones Parakeet v3; Japanese Parakeet ja, Arabic Dolphin, the others Whisper', () => {
    expect(es.stt).toBe('canary');
    expect(interpretLanguage('de')?.stt).toBe('canary');
    expect(interpretLanguage('fr')?.stt).toBe('canary');
    expect(interpretLanguage('it')?.stt).toBe('parakeet-v3');
    expect(sttEngine(interpretLanguage('de')!)).toEqual({ kind: 'canary', dir: STT_DIRS.canary });
    expect(sttEngine(interpretLanguage('pl')!).kind).toBe('parakeet');
    expect(ja.stt).toBe('parakeet-ja');
    expect(interpretLanguage('ko')?.stt).toBe('whisper');
    expect(sttEngine(ja)).toEqual({ kind: 'nemo_ctc', dir: STT_DIRS['parakeet-ja'] });
    expect(sttEngine(es).kind).toBe('canary');
    expect(sttEngine(interpretLanguage('ar')!)).toEqual({ kind: 'dolphin', dir: STT_DIRS.dolphin });
    expect(sttEngine(interpretLanguage('ko')!).kind).toBe('whisper');
    expect(sttEngine(interpretLanguage('en')!).kind).toBe('main');
    expect(new Set(INTERPRET_LANGUAGES.map((l) => l.code)).size).toBe(INTERPRET_LANGUAGES.length);
  });
});

describe('turn prompt split: the line and the rules', () => {
  it('is the line followed by the rules, the same words as before', () => {
    for (const side of ['me', 'them'] as const) {
      const recent = [{ side: 'me' as const, heard: 'Hello', said: 'Hola', at: 0 }];
      expect(turnPrompt(en, es, side, 'Hi there', recent)).toBe(
        turnLine(en, es, side, 'Hi there', recent) + turnRules(en, es, side),
      );
    }
  });
  it('has rules that do not depend on the words, so the phone can keep them read in', () => {
    for (const side of ['me', 'them'] as const) {
      const a = turnRules(en, es, side);
      expect(turnPrompt(en, es, side, 'one')).toContain(a);
      expect(turnPrompt(en, es, side, 'something else entirely')).toContain(a);
      expect(a).not.toContain('something else');
    }
    expect(turnRules(en, es, 'me')).toContain('SIDEKICK:');
    expect(turnRules(en, es, 'them')).toContain('HEARD:');
  });
});

describe('turn prompt', () => {
  it('translates the right way for each side, with recent turns as context', () => {
    const p = turnPrompt(en, es, 'them', '¿Adónde vamos?', [
      { side: 'me', heard: 'Hello', said: 'Hola', at: 0 },
    ]);
    expect(p).toContain('Translate from Spanish into English');
    expect(p).toContain('Owner: Hello → Hola');
    expect(p).toContain('Other person (Spanish): ¿Adónde vamos?');
    expect(turnPrompt(en, es, 'me', 'Hi')).toContain('Translate from English into Spanish');
  });
  it('keeps only the last two turns, and skips ones not translated', () => {
    const turns = [1, 2, 3].map((n) => ({
      side: 'me' as const,
      heard: `t${n}`,
      said: `s${n}`,
      at: n,
    }));
    const p = turnPrompt(en, es, 'me', 'x', [
      ...turns,
      { side: 'them', heard: 'y', said: null, at: 4 },
    ]);
    expect(p).not.toContain('t1');
    expect(p).toContain('t2 → s2');
    expect(p).toContain('t3 → s3');
  });
  it('asking the other person to say it again: one line in their language, read like a turn', () => {
    const de = interpretLanguage('de')!;
    const p = askAgainPrompt(en, de);
    expect(p).toContain('Translate from English into German');
    expect(p).toContain(ASK_AGAIN);
    expect(p).toContain('SAY: <what they said, in German>');
    expect(p).not.toContain('SIDEKICK');
    expect(parseTurnReply(`${ASK_AGAIN}\nEntschuldigung, bitte noch einmal.`, ASK_AGAIN)).toBe(
      'Entschuldigung, bitte noch einmal.',
    );
  });
});

describe('reading the translation', () => {
  it('takes the SAY line and drops notes and quotes', () => {
    expect(parseTurnReply('SAY: "Hola, ¿qué tal?"\nNote: informal')).toBe('Hola, ¿qué tal?');
    expect(parseTurnReply('**SAY:** Bonjour')).toBe('Bonjour');
    expect(parseTurnReply('Guten Tag')).toBe('Guten Tag');
    expect(parseTurnReply('')).toBeNull();
  });
  it('skips an echo of what was heard before the translation', () => {
    const heard = "That's the end of the conversation, thank you.";
    expect(parseTurnReply(`${heard}\nEs el final de la conversación, gracias.`, heard)).toBe(
      'Es el final de la conversación, gracias.',
    );
  });
  it('keeps a lone echo (a name or "Taxi!" is the same in both languages)', () => {
    expect(parseTurnReply('Taxi!', 'Taxi!')).toBe('Taxi!');
  });
  it('shows the translation while it streams', () => {
    expect(partialTranslation('SA')).toBeNull();
    expect(partialTranslation('SAY: "Hola, qu')).toBe('Hola, qu');
  });
});

describe('is the owner talking to Sidekick?', () => {
  it("the owner's turn asks who it is said to in the same reply; the other side's doesn't", () => {
    expect(turnPrompt(en, es, 'me', 'Please stop here')).toContain(
      'SIDEKICK: <NO, END or LANGUAGE',
    );
    expect(turnPrompt(en, es, 'them', 'Pare aquí')).not.toContain('SIDEKICK:');
  });
  it("the other person's turn asks, in the same reply, whether speech-to-text got their language", () => {
    const p = turnPrompt(en, interpretLanguage('de')!, 'them', 'These body to the inside.');
    expect(p).toContain('HEARD: <YES or NO>');
    expect(p).toContain('NO = it is not German');
    expect(p.indexOf('HEARD:')).toBeLessThan(p.indexOf('SAY:'));
    expect(turnPrompt(en, es, 'me', 'Hi')).not.toContain('HEARD:');
  });
  it('a translation is not shown while it streams when speech-to-text missed their language', () => {
    expect(partialTranslation('HEARD: NO\nSAY: These body')).toBeNull();
    expect(partialTranslation('HEARD: YES\nSAY: Turn left')).toBe('Turn left');
  });
  it('reads END / LANGUAGE / NO from the SIDEKICK line', () => {
    expect(parseControlReply('SIDEKICK: END\nSAY: Ya está')).toEqual({ kind: 'stop' });
    expect(parseControlReply('**SIDEKICK:** **END**')).toEqual({ kind: 'stop' });
    expect(parseControlReply('SIDEKICK: LANGUAGE: French.\nSAY: x')).toEqual({
      kind: 'switch',
      language: 'French',
    });
    expect(parseControlReply('SIDEKICK: LANGUAGE: <language>')).toBeNull();
    expect(parseControlReply('SIDEKICK: NO\nSAY: Pare aquí')).toBeNull();
  });
  it('an unreadable or missing SIDEKICK line translates as normal', () => {
    expect(parseControlReply('SAY: Hola')).toBeNull();
    expect(parseControlReply('SIDEKICK: NO\nSAY: Okay Sidekick: stop')).toBeNull();
    expect(parseControlReply('Hola')).toBeNull();
    expect(parseControlReply('SIDEKICK: ???\nSAY: Hola')).toBeNull();
    expect(parseTurnReply('SIDEKICK: NO\nSAY: Pare aquí, por favor.')).toBe(
      'Pare aquí, por favor.',
    );
    expect(parseTurnReply('SIDEKICK: NO\nPare aquí.')).toBe('Pare aquí.');
  });
  it("doesn't show a translation of a line meant for Sidekick while it streams", () => {
    expect(partialTranslation('SIDEKICK: END\nSAY: Ya pue')).toBeNull();
    expect(partialTranslation('SIDEKICK: NO\nSAY: Pare aq')).toBe('Pare aq');
  });
  it('an END is looked at once more; only END there ends the session', () => {
    const p = endCheckPrompt(es, "Thanks, that's all for today.");
    expect(p).toContain('"Thanks, that\'s all for today."');
    expect(p).toContain('speaks Spanish');
    expect(endConfirmed('END')).toBe(true);
    expect(endConfirmed('**END**')).toBe(true);
    expect(endConfirmed('OTHER')).toBe(false);
    expect(endConfirmed('LANGUAGE: French')).toBe(false);
    expect(endConfirmed('')).toBe(false);
  });
});

describe('routing', () => {
  it('the translate tool can start the interpreter (talk), chosen by the model', () => {
    const t = toolByName('translate')!;
    expect(t.args.talk?.type).toBe('boolean');
    expect(DECIDE_TOOLS).toContain(t);
    expect(catalogSystem()).toContain('or interpret a spoken conversation');
    expect(lockSafe('translate', { to: 'Spanish', talk: true })).toBe(false);
  });
});

describe('androidSpeech', () => {
  // expo-speech rejects "es-ES" as a language and speaks with the phone's own (English) voice.
  it('gives the language code, never the full tag', () => {
    expect(androidSpeech(es, [])).toEqual({ language: 'es' });
  });
  it("picks an offline voice for the tag's region", () => {
    const voices = [
      { identifier: 'es-us-x-esd-local', language: 'es-US' },
      { identifier: 'es-es-x-eed-network', language: 'es-ES' },
      { identifier: 'es-es-x-eea-local', language: 'es-ES' },
    ];
    expect(androidSpeech(es, voices)).toEqual({ language: 'es', voice: 'es-es-x-eea-local' });
    expect(androidSpeech(ja, voices)).toEqual({ language: 'ja' });
  });
});

describe('the voice check', () => {
  // A cold start of Google's speech engine timed out the check; read as "none", it hid the
  // Get voice prompt for a missing German voice (Pixel 5, vc21).
  it('an engine not bound yet is pending, not "no engine" and not "no voice"', () => {
    expect(voiceFromStatus('pending')).toBe('pending');
    expect(voiceFromStatus('ready')).toBe('ready');
    expect(voiceFromStatus('download')).toBe('download');
    expect(voiceFromStatus('missing')).toBe('missing');
    expect(voiceFromStatus('none')).toBe('unknown');
    expect(voiceFromStatus(undefined)).toBe('unknown');
  });
  it('asks again a few times, further apart, then stops', () => {
    const waits = VOICE_RECHECK_MS.map((_, i) => voiceRecheckDelay(i));
    expect(waits).toEqual(VOICE_RECHECK_MS);
    for (let i = 1; i < waits.length; i++) expect(waits[i]!).toBeGreaterThan(waits[i - 1]!);
    expect(voiceRecheckDelay(VOICE_RECHECK_MS.length)).toBeNull();
  });
});

describe('the interpreter tool, asked in the chat', () => {
  it('is offered to the sorter, never to routines or a locked phone', () => {
    const t = toolByName('interpreter')!;
    expect(DECIDE_TOOLS).toContain(t);
    expect(t.args.stop?.type).toBe('boolean');
    expect(NOT_IN_ROUTINES.has('interpreter')).toBe(true);
    expect(lockSafe('interpreter', { stop: true })).toBe(false);
  });
  it('with no session open, says so plainly (stop, or switch without a language)', () => {
    expect(interpreterControl(false, true, '')).toEqual({
      kind: 'say',
      text: INTERPRETER_NOT_OPEN,
    });
    expect(interpreterControl(false, false, '')).toEqual({
      kind: 'say',
      text: INTERPRETER_NOT_OPEN,
    });
    expect(INTERPRETER_NOT_OPEN).toMatch(/isn't open/);
  });
  it('with no session open and a language named, opens it', () => {
    expect(interpreterControl(false, false, 'Spanish')).toEqual({
      kind: 'open',
      language: 'Spanish',
    });
  });
  it('with a session open, stops it or switches the language', () => {
    expect(interpreterControl(true, true, '')).toEqual({ kind: 'stop' });
    expect(interpreterControl(true, false, 'French')).toEqual({ kind: 'open', language: 'French' });
    expect(interpreterControl(true, false, ' ')).toMatchObject({ kind: 'say', asks: true });
  });
});

describe("the other person's language when two are named", () => {
  it('keeps the one that is not the owner’s, in any order', () => {
    // Phone, vc16: "Open the interpreter, Japanese and English" asked which language again.
    expect(theirLanguage('Japanese and English')?.code).toBe('ja');
    expect(theirLanguage('English and Japanese')?.code).toBe('ja');
    expect(theirLanguage('English to Japanese')?.code).toBe('ja');
    expect(theirLanguage('Japanese, English')?.code).toBe('ja');
    expect(theirLanguage('English/Spanish')?.code).toBe('es');
    expect(theirLanguage('Brazilian Portuguese and English')?.code).toBe('pt');
  });
  it('one language, the owner’s own, or none we offer', () => {
    expect(theirLanguage('Japanese')?.code).toBe('ja');
    expect(theirLanguage('they speak Japanese')?.code).toBe('ja');
    expect(theirLanguage('English')?.code).toBe('en');
    expect(theirLanguage('Klingon')).toBeNull();
    expect(theirLanguage('what is the weather')).toBeNull();
  });
});

describe('speech models loaded as the interpreter opens', () => {
  it("the other language's engine, once it is downloaded, on Android", () => {
    expect(sttWarmUp(es, { android: true, downloaded: true })).toEqual({
      kind: 'canary',
      dir: STT_DIRS.canary,
      language: 'es',
    });
    expect(sttWarmUp(ja, { android: true, downloaded: true })?.kind).toBe('nemo_ctc');
  });
  it('nothing while its model is still to download, and nothing on the iPhone', () => {
    expect(sttWarmUp(es, { android: true, downloaded: false })).toBeNull();
    expect(sttWarmUp(es, { android: false, downloaded: true })).toBeNull();
  });
});

describe('the language used last (the Interpreter shortcut)', () => {
  it('goes to the end of the kept languages, each kept once', () => {
    expect(keptWith([], 'es')).toEqual(['es']);
    expect(keptWith(['es', 'ja'], 'es')).toEqual(['ja', 'es']);
    expect(lastKept(keptWith(['es', 'ja'], 'es'))).toBe('es');
  });
  it('changes nothing when it is already last, and there is none before a first use', () => {
    const kept = ['ja', 'es'];
    expect(keptWith(kept, 'es')).toBe(kept);
    expect(lastKept([])).toBeNull();
  });
});
