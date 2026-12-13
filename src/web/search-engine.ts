/**
 * Searches opened for the user in the phone's browser (and the Google hand-offs): a link opened on
 * a tap or on the user's request, never a request Sidekick makes itself. Always Google: there is no
 * search-engine setting. The in-app Online lookup keeps its own keyless sources, invisible to the
 * user (docs/decisions/0012). Pure.
 */

/** The page that shows Google's results for [query]: only the search words are in it. */
export const searchUrl = (query: string): string =>
  `https://www.google.com/search?q=${encodeURIComponent(query)}`;

/** Google's page where a photo is picked and searched (iPhone without the Google app, or no share sheet). */
export const LENS_UPLOAD_URL = 'https://lens.google.com/upload';
