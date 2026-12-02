/** The other person's words: in their language, or speech-to-text drifting into English. */
import {
  heardEnglishInstead,
  knowsLanguage,
  languageEvidence,
  tokens,
} from '@/engine/interpreter-heard';
import { INTERPRET_LANGUAGES } from '@/engine/interpreter-logic';

describe('heardEnglishInstead', () => {
  it('English made up by Parakeet v3 on quiet German is caught (phone, vc18; laptop, quiet clips)', () => {
    expect(heardEnglishInstead('Is it bothered the inside?', 'de')).toBe(true);
    expect(heardEnglishInstead('And that’s an end. Movie must have.', 'de')).toBe(true);
    expect(heardEnglishInstead('And then you have fun.', 'de')).toBe(true);
    expect(heardEnglishInstead("I don't know. Mm-hmm.", 'de')).toBe(true);
    expect(heardEnglishInstead('I was happy.', 'es')).toBe(true);
    expect(heardEnglishInstead('Ne vous demandez pas, this is your phone.', 'fr')).toBe(false);
  });

  it('a line in their language, even a garbled one with English bits, is theirs', () => {
    expect(
      heardEnglishInstead('Der Sculpt of vier Hundertmäßig über Cabo in the Walker Syntra.', 'de'),
    ).toBe(false);
    expect(
      heardEnglishInstead(
        'Der Scotturb-Bus 403 fährt regelmäßig über Cabo da Roca nach Sintra.',
        'de',
      ),
    ).toBe(false);
    expect(heardEnglishInstead('Alles hat ein Ende. Movie was had fly.', 'de')).toBe(false);
    expect(heardEnglishInstead('Was ist das? Ist das in der Stadt?', 'de')).toBe(false);
    expect(heardEnglishInstead('Is het zo ver naar het station? Ik was er al.', 'nl')).toBe(false);
    expect(heardEnglishInstead('No, me gusta mucho. A la playa.', 'es')).toBe(false);
    expect(heardEnglishInstead('Ne vous demandez pas ce que votre pays peut faire.', 'fr')).toBe(
      false,
    );
    expect(heardEnglishInstead('To jest na stole, a on je w domu.', 'pl')).toBe(false);
    expect(heardEnglishInstead('Hän on kotona ja me olemme täällä.', 'fi')).toBe(false);
    expect(heardEnglishInstead('Az is jó, hogy a vonat itt van.', 'hu')).toBe(false);
    expect(heardEnglishInstead('Saya mau ke hotel di dekat stasiun.', 'id')).toBe(false);
  });

  it('their own script counts for them; English in Latin letters does not', () => {
    expect(heardEnglishInstead('Где находится вокзал?', 'ru')).toBe(false);
    expect(heardEnglishInstead('Is it the one over there?', 'ru')).toBe(true);
    expect(heardEnglishInstead('Το ξενοδοχείο is in the center', 'el')).toBe(false);
    expect(heardEnglishInstead('駅はどこですか', 'ja')).toBe(false);
    expect(heardEnglishInstead('What is this for you?', 'ar')).toBe(true);
  });

  it('a word or two, names and numbers are never judged', () => {
    expect(heardEnglishInstead('Okay.', 'de')).toBe(false);
    expect(heardEnglishInstead('I', 'de')).toBe(false);
    expect(heardEnglishInstead('The mobile.', 'fr')).toBe(false);
    expect(heardEnglishInstead('Hotel Ritz, 403, Sintra', 'pt')).toBe(false);
    expect(heardEnglishInstead('', 'de')).toBe(false);
  });

  it('a long English line with one word of theirs is still English', () => {
    expect(
      heardEnglishInstead('I think that the bus is there and it will be on time, ja', 'de'),
    ).toBe(true);
  });

  it('English expected is never judged (the owner side)', () => {
    expect(heardEnglishInstead('Is it the one over there?', 'en')).toBe(false);
  });

  it('every offered language has function words or a script of its own', () => {
    const missing = INTERPRET_LANGUAGES.filter((l) => l.code !== 'en' && !knowsLanguage(l.code));
    expect(missing.map((l) => l.code)).toEqual([]);
  });
});

describe('languageEvidence', () => {
  it('words two languages share count for neither', () => {
    // "in", "was" and "an" are German too; "the" and "of" are only English.
    expect(languageEvidence('in was an the of', 'de')).toEqual({ words: 5, english: 2, theirs: 3 });
  });
  it('marked letters count for a Latin-script language', () => {
    expect(languageEvidence('Hundertmäßig Straße', 'de').theirs).toBe(2);
    expect(languageEvidence('ăâîșț', 'ro').theirs).toBe(1);
  });
  it('words are letters, with apostrophes inside them', () => {
    expect(tokens("It’s 4 o'clock, isn't it?")).toEqual(["it's", "o'clock", "isn't", 'it']);
  });
});
