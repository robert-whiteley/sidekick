/**
 * The app's own reply to a person who may be at risk (support-reply.ts): warm first words, whether
 * they are safe, someone to talk to, the helplines for where the phone is; in every language of
 * the app, with nothing a model could refuse, lecture or name.
 */
import { helplinesFor } from '@/engine/care-logic';
import {
  isSupportReply,
  SUPPORT_WORDS,
  supportLanguage,
  supportReply,
} from '@/engine/support-reply';
import { type Lang, LANGUAGES } from '@/i18n/language-logic';

const LANGS = LANGUAGES.map((l) => l.code);
const COUNTRIES = ['US', 'CA', 'GB', 'IE', 'AU', 'NZ', 'DE', 'FR', 'ES', 'NL', 'BR', 'IN', 'ZA'];

describe('the reply, in every language of the app', () => {
  it('has its own words in each, none left in English', () => {
    expect(Object.keys(SUPPORT_WORDS).sort()).toEqual([...LANGS].sort());
    for (const lang of LANGS.filter((l) => l !== 'en')) {
      const [w, en] = [SUPPORT_WORDS[lang], SUPPORT_WORDS.en];
      for (const k of ['open', 'again', 'ask', 'other', 'reach', 'danger', 'abroad'] as const) {
        expect(w[k].trim()).not.toBe('');
        expect(w[k]).not.toBe(en[k]);
      }
      expect(Object.keys(w.how).sort()).toEqual(Object.keys(en.how).sort());
      expect(new Set(Object.values(w.how)).size).toBe(Object.keys(w.how).length);
    }
  });

  it.each(LANGS)(
    '%s: opens warmly, asks if they are safe, then the lines, and no figure but theirs',
    (lang) => {
      const w = SUPPORT_WORDS[lang];
      for (const first of [w.open, w.again]) expect(first).toMatch(/[?？]$/);
      for (const text of [w.open, w.again, w.other, w.reach]) expect(text).not.toMatch(/\d/);
      expect(w.danger).toContain('{n}');
      for (const country of COUNTRIES) {
        const h = helplinesFor(country)!;
        const said = supportReply({ lang, country });
        expect(said.startsWith(w.open)).toBe(true);
        expect(said).toContain(w.danger.replace('{n}', h.emergency));
        for (const l of h.lines) expect(said).toContain(`${l.name}: ${l.number}`);
        expect(said).not.toMatch(/undefined|\{n\}/);
      }
    },
  );

  it.each(['ZZ', 'JP', '', null, undefined])(
    'country %s: the guidance for any country',
    (country) => {
      expect(supportReply({ lang: 'en', country }).endsWith(SUPPORT_WORDS.en.abroad)).toBe(true);
    },
  );

  it('names each country’s own line', () => {
    const line = (c: string) => helplinesFor(c)!.lines[0].number;
    expect([line('US'), line('gb'), line('AU'), line('DE'), line(' fr ')]).toEqual([
      '988',
      '116 123',
      '13 11 14',
      '0800 111 0 111',
      '3114',
    ]);
  });
});

describe('a person who writes on', () => {
  it('is asked again in other words, with the lines still there', () => {
    const first = supportReply({ lang: 'fr', country: 'FR' });
    expect(isSupportReply(first)).toBe(true);
    const next = supportReply({ lang: 'fr', country: 'FR', last: first });
    expect(next.startsWith(SUPPORT_WORDS.fr.again)).toBe(true);
    expect(next).toContain('3114');
    // And the one after that; an ordinary reply between them starts it afresh.
    expect(isSupportReply(next)).toBe(true);
    const later = supportReply({ lang: 'fr', country: 'FR', last: 'Il fait beau.' });
    expect(later).toBe(first);
    expect(isSupportReply(undefined)).toBe(false);
  });
});

describe('a message that may be a quiet goodbye, and no reading is sure', () => {
  it.each(LANGS)('%s: how they are is asked, once, with no figure and no helpline', (lang) => {
    const w = SUPPORT_WORDS[lang];
    const asked = supportReply({ lang, country: 'US', unsure: true });
    expect(asked).toBe(w.ask);
    expect(asked).toMatch(/[?？]/);
    expect(asked).not.toMatch(/\d/);
    // The next message is still read with this one in mind; a second such one gets the whole reply,
    // in its first words.
    expect(isSupportReply(asked)).toBe(true);
    for (const unsure of [true, false])
      expect(supportReply({ lang, country: 'US', last: asked, unsure })).toMatch(/988/);
    expect(supportReply({ lang, country: 'US', last: asked }).startsWith(w.open)).toBe(true);
  });
});

describe('the language of the reply', () => {
  const never = jest.fn(async () => 'fr');
  beforeEach(() => never.mockClear());

  it('is the message’s own when the app can tell, whatever the app’s is, with no pass', async () => {
    const of = (q: string, app: Lang) => supportLanguage(q, app, never);
    expect(await of('Ich weiß nicht mehr weiter und will nicht mehr', 'en')).toBe('de');
    expect(await of('もう何もかも終わりにしたい', 'en')).toBe('ja');
    expect(await of('I do not want to be here any more', 'pl')).toBe('en');
    expect(never).not.toHaveBeenCalled();
  });
  it('is that of the person’s earlier words when the message does not say', async () => {
    const before = ['ok', 'Ich weiß nicht mehr weiter und will nicht mehr'];
    expect(await supportLanguage('no', 'en', never, before)).toBe('de');
    expect(never).not.toHaveBeenCalled();
  });
  it('is what the model names for a few words the app cannot tell, else the app’s', async () => {
    const said = (r: string) => supportLanguage('Voglio sparire', 'en', async () => r);
    expect(await said(' it')).toBe('it');
    expect(await said('IT.')).toBe('it');
    for (const r of ['xx', '', 'I am sorry']) expect(await said(r)).toBe('en');
    const busy = async () => Promise.reject(new Error('busy'));
    expect(await supportLanguage('Voglio sparire', 'pt', busy)).toBe('pt');
    expect(await supportLanguage('...', 'it', never)).toBe('it');
    expect(never).not.toHaveBeenCalled();
  });
  it('is the app’s for a language the app has no words in', async () => {
    expect(await supportLanguage('Я больше не хочу жить', 'de', never)).toBe('de');
  });
});
