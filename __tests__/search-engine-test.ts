import {
  asSearchEngine,
  DEFAULT_SEARCH_ENGINE,
  ENGINE_NAMES,
  SEARCH_ENGINES,
  searchUrl,
} from '@/web/search-engine';
import { searchLink } from '@/integrations/extras-logic';

describe('search engine for opened searches', () => {
  it('is Google unless changed', () => {
    expect(DEFAULT_SEARCH_ENGINE).toBe('google');
    expect(asSearchEngine(undefined)).toBe('google');
    expect(asSearchEngine('altavista')).toBe('google');
  });

  it('builds each engine’s results page with only the search words', () => {
    expect(searchUrl('google', 'night train & sleeper')).toBe(
      'https://www.google.com/search?q=night%20train%20%26%20sleeper',
    );
    expect(searchUrl('duckduckgo', 'a b')).toBe('https://duckduckgo.com/?q=a%20b');
    expect(searchUrl('bing', 'a b')).toBe('https://www.bing.com/search?q=a%20b');
    for (const e of SEARCH_ENGINES) expect(ENGINE_NAMES[e]).toBeTruthy();
  });

  it('"search the web" follows the setting; "search Google" is always Google', () => {
    expect(searchLink('web', 'x').web).toBe('https://www.google.com/search?q=x');
    expect(searchLink('web', 'x', 'en-US', 'bing').web).toBe('https://www.bing.com/search?q=x');
    expect(searchLink('google', 'x', 'en-US', 'bing').web).toBe(
      'https://www.google.com/search?q=x',
    );
  });
});
