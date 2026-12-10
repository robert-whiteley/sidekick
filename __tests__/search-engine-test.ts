import { searchUrl } from '@/web/search-engine';
import { searchLink } from '@/integrations/extras-logic';
import { readFileSync } from 'fs';

describe('searches opened in the browser', () => {
  it('are always Google, with only the search words in the link', () => {
    expect(searchUrl('night train & sleeper')).toBe(
      'https://www.google.com/search?q=night%20train%20%26%20sleeper',
    );
    expect(searchLink('web', 'x').web).toBe('https://www.google.com/search?q=x');
    expect(searchLink('google', 'x').web).toBe('https://www.google.com/search?q=x');
  });

  it('have no search-engine setting', () => {
    for (const f of ['settings.ts', 'settings-registry.ts'])
      expect(readFileSync(`${__dirname}/../src/engine/${f}`, 'utf8')).not.toMatch(
        /searchEngine|search_engine/,
      );
  });
});
