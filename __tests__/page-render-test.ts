/**
 * The invisible on-device browser for pages that need JavaScript (src/web/render.ts, native
 * PageRender on both phones): when it is used, what it is given, and that the native code keeps
 * what was promised about it (nothing kept, no way into the app, public addresses only).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { canRender, RENDER_LIMITS, RENDER_USER_AGENT, renderInBrowser } from '@/web/render';

const mockRender = jest.fn();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { renderPage: (...a: unknown[]) => mockRender(...a) },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));

const native = join(__dirname, '..', 'modules', 'sidekick-native');
const read = (p: string) => readFileSync(join(native, p), 'utf8');
/** Code without its comments. */
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

beforeEach(() => mockRender.mockReset());

describe('showing a page off screen', () => {
  it('hands the native view the address, a generic browser name and the limits', async () => {
    mockRender.mockResolvedValue({
      url: 'https://a.org/x',
      title: 'T',
      html: '<p>x</p>',
      text: 'x',
    });
    const r = await renderInBrowser('https://a.org/x');
    expect(r?.title).toBe('T');
    expect(mockRender).toHaveBeenCalledWith(
      'https://a.org/x',
      RENDER_USER_AGENT.android,
      RENDER_LIMITS.timeoutMs,
      RENDER_LIMITS.maxChars,
    );
    expect(canRender()).toBe(true);
  });

  it('the browser name is the same on every phone: no model, no build, no app name', () => {
    for (const ua of Object.values(RENDER_USER_AGENT)) {
      expect(ua).toMatch(/^Mozilla\/5\.0 /);
      expect(ua).not.toMatch(/sidekick|pixel|samsung|sm-|build\/|; wv/i);
    }
    expect(RENDER_USER_AGENT.android).toContain('Android 10; K');
  });

  it('never asks for a private address, and drops a page that ended on one', async () => {
    expect(await renderInBrowser('http://192.168.1.1/')).toBeNull(); // privacy-allow: made up
    expect(mockRender).not.toHaveBeenCalled();
    mockRender.mockResolvedValue({ url: 'http://10.0.0.2/', title: '', html: '', text: 'x' }); // privacy-allow
    expect(await renderInBrowser('https://a.org/x')).toBeNull();
  });

  it('a failure is no page, not an error', async () => {
    mockRender.mockRejectedValue(new Error('no WebView'));
    expect(await renderInBrowser('https://a.org/x')).toBeNull();
    mockRender.mockResolvedValue(null);
    expect(await renderInBrowser('https://a.org/x')).toBeNull();
  });
});

describe('what the Android view may do (PageRender.kt)', () => {
  const kt = code('android/src/main/java/dev/sidekick/engine/PageRender.kt');

  it('keeps nothing: cookies and page storage wiped before and after, the view destroyed', () => {
    expect(kt).toMatch(/removeAllCookies\(null\)/);
    expect(kt).toMatch(/WebStorage\.getInstance\(\)\.deleteAllData\(\)/);
    expect(kt).toMatch(/clearCache\(true\)/);
    expect(kt).toMatch(/clearHistory\(\)/);
    expect(kt).toMatch(/\.destroy\(\)/);
    expect(kt).toMatch(/cacheMode = WebSettings\.LOAD_NO_CACHE/);
    // start() wipes first, finish() wipes last.
    expect(kt.match(/\bwipe\(\)/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it('accepts no cookies from other sites', () => {
    expect(kt).toMatch(/setAcceptThirdPartyCookies\(w, false\)/);
    expect(kt).not.toMatch(/setAcceptThirdPartyCookies\([^)]*true\)/);
  });

  it('has no way into the app or the phone', () => {
    expect(kt).not.toMatch(/addJavascriptInterface/);
    for (const off of [
      'allowFileAccess = false',
      'allowContentAccess = false',
      'allowFileAccessFromFileURLs = false',
      'allowUniversalAccessFromFileURLs = false',
      'setGeolocationEnabled(false)',
      'databaseEnabled = false',
      'saveFormData = false',
    ])
      expect(kt).toContain(off);
    expect(kt).toMatch(/onPermissionRequest[\s\S]{0,80}request\?\.deny\(\)/);
  });

  it('takes no downloads, pop-ups or dialogs', () => {
    expect(kt).toMatch(/setDownloadListener \{ _, _, _, _, _ -> \}/);
    expect(kt).toContain('setSupportMultipleWindows(false)');
    expect(kt).toContain('javaScriptCanOpenWindowsAutomatically = false');
    expect(kt).toMatch(/onCreateWindow[\s\S]{0,160}: Boolean = false/);
    expect(kt).toMatch(/onJsAlert[\s\S]{0,140}result\?\.cancel\(\)/);
  });

  it('loads public addresses only, for the page and everything it fetches', () => {
    expect(kt).toMatch(/if \(!PublicUrl\.ok\(url\)\) \{\s*done\(null\)/);
    expect(kt).toMatch(/shouldOverrideUrlLoading[\s\S]{0,120}!allowed\(/);
    expect(kt).toMatch(
      /shouldInterceptRequest[\s\S]{0,600}allowed\(uri\.toString\(\), resolve = true\)/,
    );
    expect(kt).toMatch(
      /InetAddress\.getAllByName\(host\)\.all \{ PublicUrl\.publicAddress\(it\) \}/,
    );
    expect(kt).toContain('MIXED_CONTENT_NEVER_ALLOW');
    expect(kt).toMatch(/onReceivedSslError[\s\S]{0,120}handler\?\.cancel\(\)/);
  });

  it("sends the generic browser name it is given, never the phone's own", () => {
    expect(kt).toContain('userAgentString = userAgent');
  });

  it('has a time limit, a request limit and a text limit, and downloads no media', () => {
    expect(kt).toMatch(/postDelayed\(\{ extract\(true\) \}, timeoutMs\)/);
    expect(kt).toMatch(/coerceIn\(3000L, 30000L\)/);
    expect(kt).toMatch(/requests\.incrementAndGet\(\) > MAX_REQUESTS/);
    expect(kt).toContain('blockNetworkImage = true');
    expect(kt).toMatch(/slice\(0,\$maxChars\)/);
  });

  it('tells Google nothing: no Safe Browsing lookups, no usage metrics', () => {
    expect(kt).toContain('safeBrowsingEnabled = false');
    const manifest = read('android/src/main/AndroidManifest.xml');
    expect(manifest).toMatch(/android\.webkit\.WebView\.MetricsOptOut" android:value="true"/);
    expect(manifest).toMatch(/android\.webkit\.WebView\.EnableSafeBrowsing" android:value="false"/);
  });
});

describe('what the iPhone view may do (PageRender.swift)', () => {
  const swift = code('ios/PageRender.swift');

  it('keeps nothing: a data store in memory only, emptied and dropped', () => {
    expect(swift).toContain('config.websiteDataStore = WKWebsiteDataStore.nonPersistent()');
    expect(swift).not.toMatch(/WKWebsiteDataStore\.default\(\)/);
    expect(swift).toMatch(/removeData\(\s*ofTypes: WKWebsiteDataStore\.allWebsiteDataTypes\(\)/);
    expect(swift).toContain('view.removeFromSuperview()');
  });

  it('blocks cookies from other sites and media downloads', () => {
    expect(swift).toMatch(
      /"load-type": \["third-party"\]\],\s*"action": \["type": "block-cookies"\]/,
    );
    expect(swift).toMatch(/"resource-type": \["image", "media", "font"\]/);
  });

  it('has no way into the app or the phone', () => {
    // No message handler: the page cannot call into the app.
    expect(swift).not.toMatch(/\.add\(\s*self|WKScriptMessageHandler|addScriptMessageHandler/);
    expect(swift).toMatch(/requestMediaCapturePermissionFor[\s\S]{0,260}decisionHandler\(\.deny\)/);
    expect(swift).toContain('navigator.mediaDevices.getUserMedia=function(){return Promise.reject');
    expect(swift).toContain('navigator.geolocation.getCurrentPosition=no');
    expect(swift).toContain('view.isUserInteractionEnabled = false');
  });

  it('takes no downloads or pop-ups', () => {
    expect(swift).toContain('if navigationAction.shouldPerformDownload { return .cancel }');
    expect(swift).toContain('navigationResponse.canShowMIMEType ? .allow : .cancel');
    expect(swift).toMatch(/createWebViewWith[\s\S]{0,200}return nil/);
    expect(swift).toContain('javaScriptCanOpenWindowsAutomatically = false');
  });

  it('opens public addresses only', () => {
    expect(swift).toContain('guard PublicUrl.ok(url)');
    expect(swift).toContain('return PublicUrl.ok(url) ? .allow : .cancel');
    for (const range of [
      '10\\\\.',
      '192\\\\.168\\\\.',
      '127\\\\.',
      '169\\\\.254\\\\.',
      'localhost',
    ])
      expect(swift).toContain(`^https?://${range}`);
  });

  it('sends the generic browser name and has a time limit', () => {
    expect(swift).toContain('view.customUserAgent = userAgent');
    expect(swift).toContain('after(seconds) { $0.extract(last: true) }');
  });
});

describe('the address rule is the same in all three languages', () => {
  it('each names the same private ranges and inner names', () => {
    const ts = readFileSync(join(__dirname, '..', 'src', 'web', 'page-logic.ts'), 'utf8');
    const kt = read('android/src/main/java/dev/sidekick/engine/PublicUrl.kt');
    const swift = read('ios/PublicUrl.swift');
    for (const name of ['local', 'internal', 'localhost', 'lan', 'home', 'corp', 'intranet'])
      for (const src of [ts, kt, swift]) expect(src).toContain(name);
    for (const src of [ts, kt, swift]) {
      expect(src).toMatch(
        /a === 100 && b >= 64 && b <= 127|a == 100 && b in 64\.\.127|a == 100 && b >= 64 && b <= 127/,
      );
      expect(src).toMatch(
        /a === 172 && b >= 16 && b <= 31|a == 172 && b in 16\.\.31|a == 172 && b >= 16 && b <= 31/,
      );
      expect(src).toMatch(/a >= 224/);
    }
  });
});
