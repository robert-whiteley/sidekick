/**
 * The search engine for searches opened for the user in the phone's browser (and the Google
 * hand-offs): a link opened on a tap or on the user's request, never a request Sidekick makes
 * itself. The in-app Online lookup keeps its own keyless sources (docs/decisions/0012). Pure.
 */

export const SEARCH_ENGINES = ['google', 'duckduckgo', 'bing'] as const;
export type SearchEngine = (typeof SEARCH_ENGINES)[number];
export const DEFAULT_SEARCH_ENGINE: SearchEngine = 'google';

export const ENGINE_NAMES: Record<SearchEngine, string> = {
  google: 'Google',
  duckduckgo: 'DuckDuckGo',
  bing: 'Bing',
};

const BASE: Record<SearchEngine, string> = {
  google: 'https://www.google.com/search?q=',
  duckduckgo: 'https://duckduckgo.com/?q=',
  bing: 'https://www.bing.com/search?q=',
};

export const asSearchEngine = (v: unknown): SearchEngine =>
  (SEARCH_ENGINES as readonly unknown[]).includes(v) ? (v as SearchEngine) : DEFAULT_SEARCH_ENGINE;

/** The page that shows [engine]'s results for [query]: only the search words are in it. */
export function searchUrl(engine: SearchEngine, query: string): string {
  return `${BASE[asSearchEngine(engine)]}${encodeURIComponent(query)}`;
}

/** Google's page where a photo is picked and searched (iPhone without the Google app, or no share sheet). */
export const LENS_UPLOAD_URL = 'https://lens.google.com/upload';
