import { translatePrompt, translateRefusal } from '@/integrations/translate';

describe('translate', () => {
  it('asks for the translation only', () => {
    expect(translatePrompt(' hello ', 'Spanish')).toMatch(/into Spanish[\s\S]*<<<\nhello\n>>>/);
  });
  it('translates into real languages, named as people name them', () => {
    for (const to of [
      'Spanish',
      'Brazilian Portuguese',
      'Chinese (Simplified)',
      'Scottish Gaelic',
      'Latin',
      'Español',
    ])
      expect(translateRefusal(to)).toBeNull();
  });
  it('says plainly it cannot for made-up or unknown languages', () => {
    expect(translateRefusal('Klingon')).toMatch(
      /^I can't translate into Klingon: it's a made-up language/,
    );
    expect(translateRefusal('Elvish')).toMatch(/made-up/);
    expect(translateRefusal('High Valyrian')).toMatch(/made-up/);
    expect(translateRefusal('Zorbish')).toMatch(/^I can't translate into Zorbish/);
  });
});
