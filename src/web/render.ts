/**
 * Pages that need JavaScript: the address the user gave is loaded in a browser view on the phone
 * that nobody sees, its scripts run, and its text comes back (native PageRender: Android WebView,
 * iPhone WKWebView). Tried only after the plain request gave next to no text (page.ts). The view
 * keeps nothing (cookies and page storage are wiped, the view destroyed), has no way into the
 * app's data, loads public addresses only, takes no downloads or pop-ups, and gives the site a
 * fixed, generic browser name instead of the phone's own.
 */
import { Platform } from 'react-native';

import { errorLabel } from '@/engine/log';
import SidekickNative from '../../modules/sidekick-native';
import { PAGE_LIMITS, readableUrl } from './page-logic';
import type { Rendered } from './page';

export const RENDER_LIMITS = {
  /** The page gets this long to load and settle. */
  timeoutMs: 15_000,
  /** Characters of shown text taken. */
  maxChars: PAGE_LIMITS.maxTextChars,
} as const;

/**
 * The browser name sent, the same on every phone: the generic form current browsers send
 * themselves (no phone model, no build, no app name). The phone's own would name its model.
 */
export const RENDER_USER_AGENT = {
  android:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36',
  ios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
} as const;

/** Whether this phone can show a page off screen. */
export const canRender = () => typeof SidekickNative.renderPage === 'function';

/** The page as shown after its scripts ran; null when the phone can't or the page didn't load. */
export async function renderInBrowser(url: string): Promise<Rendered | null> {
  if (!canRender() || !readableUrl(url)) return null;
  const t0 = Date.now();
  try {
    const r = await SidekickNative.renderPage!(
      url,
      Platform.OS === 'ios' ? RENDER_USER_AGENT.ios : RENDER_USER_AGENT.android,
      RENDER_LIMITS.timeoutMs,
      RENDER_LIMITS.maxChars,
    );
    const shown = r?.text ?? '';
    console.log(`[link] rendered: ${shown.length} chars, ${Date.now() - t0} ms`);
    return r && readableUrl(r.url) ? r : null;
  } catch (e) {
    console.log(`[link] render failed: ${errorLabel(e)}`);
    return null;
  }
}
