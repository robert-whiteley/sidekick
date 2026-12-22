// Fully on-device: only the listed places may reach the internet, each behind a user switch
// (model downloads, quick fixes, online lookup, the Google connections). A new network call
// fails here until it is added on purpose. Also: no analytics/crash SDKs, quick fixes never
// check on their own.
declare const __dirname: string;
const fs = jest.requireActual<{
  readFileSync: (p: string, e: string) => string;
  readdirSync: (
    p: string,
    o: { withFileTypes: true },
  ) => { name: string; isDirectory: () => boolean }[];
}>('fs');
const root = `${__dirname}/..`;

const ALLOWED = [
  'src/engine/downloads.ts', // model downloads (Wi-Fi only by default)
  'src/engine/quick-fixes.ts', // "Get quick fixes" switch
  'src/web/currency.ts', // Daily exchange rates from the European Central Bank (Online on only)
  'src/engine/store-update.ts', // "Is my app up to date?": Apple's public lookup, only when asked
  'src/web/lookup.ts', // Online lookup (off by default)
  'src/web/net.ts', // The one request wrapper: no cookies, no referrer, the app-only User-Agent
  'src/web/page.ts', // Reads the links the user shared or pasted (those addresses only)
  'src/web/render.ts', // A page the user gave that needs JavaScript, shown off screen on the phone
  'src/web/research.ts', // Online lookup (off by default): research reads the pages it found
  'src/web/weather.ts', // Online lookup (off by default)
  'src/integrations/home-assistant.ts', // Smart home (off by default): the user's own box, see USER_HOST
  'src/integrations/google.ts', // Google connections the user signs in to
  'src/integrations/gmail.ts',
  'src/integrations/google-tasks.ts',
  'src/integrations/drive-backup.ts',
  'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/Downloads.kt', // model downloads
  'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/mail/Mail.kt', // Mail (off until set up): the user's own mail server, see USER_HOST
  'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/StoreUpdate.kt', // "Is my app up to date?": asks the Play Store app, only when asked
  'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/PageRender.kt', // render.ts, Android
  'modules/sidekick-native/ios/PageRender.swift', // render.ts, iPhone
  'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/VideoPlayer.kt', // src/video/player.ts: a video link the user sent, read in a hidden player, video site hosts only
  'modules/sidekick-native/ios/VideoPlayer.swift', // src/video/player.ts, iPhone
  'src/video/player-script.ts', // runs inside the video's own page: reads again the caption request the player just made, same site
].sort();

/**
 * Files that reach a host the user typed in, not one named in the code: the Home Assistant box
 * on the user's own network (Settings → Connections → Smart home). Such a file may hold no
 * address of its own, and its one network call must be built from the saved address.
 */
const USER_HOST: Record<string, RegExp> = {
  'src/integrations/home-assistant.ts': /\bsignedInFetch\(\s*apiUrl\(cfg\.url, path\),/,
};

const NETWORK =
  /createSocket\s*\(|\bfetch\s*\(|[=:,(]\s*fetch\b|typeof fetch\b|XMLHttpRequest|new WebSocket|EventSource|privateFetch\s*\(|signedInFetch\s*\(|googleFetch\s*\(|\)\.upload\(|createDownloadResumable|createDownloadTask|downloadFileAsync|uploadAsync|checkForUpdateAsync|fetchUpdateAsync|java\.net\.URL\b|HttpURLConnection|URLSession|OkHttp|AppUpdateManager|\bSocket\(|\bWebView\s*\(|WKWebView\s*\(|\.loadUrl\s*\(|SidekickNative\.renderPage\b/;

function files(dir: string): string[] {
  return fs.readdirSync(`${root}/${dir}`, { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory())
      return ['vendor', 'build', '.cxx', 'cpp', 'test'].includes(e.name) ? [] : files(p);
    return /\.(ts|tsx|kt|java|swift)$/.test(e.name) ? [p] : [];
  });
}
const code = (p: string) =>
  fs
    .readFileSync(`${root}/${p}`, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('no network by default', () => {
  it('only the allowed files reach the internet', () => {
    const using = [...files('src'), ...files('modules/sidekick-native')]
      .filter((p) => NETWORK.test(code(p)))
      .sort();
    expect(using).toEqual(ALLOWED);
  });

  it('names every live-info host, and PRIVACY.md lists each one', () => {
    // Live general information (trending, alerts, earthquakes, default news feeds, open reference
    // sources): each host the code names is on this list on purpose, with what it is for; the files
    // make requests only through fetchJson / fetchText (lookup.ts) and so appear in no other list
    // above.
    const HOSTS: Record<string, string[]> = {
      'src/web/live-info-logic.ts': [
        'wikimedia.org', // trending: most-read articles (CC0)
        'api.weather.gov', // US National Weather Service alerts, on request
        'forecast.weather.gov', // the alert's link under the answer, opened only by a tap
        'earthquake.usgs.gov', // USGS earthquakes, on request
      ],
      'src/web/news-logic.ts': [
        'api.gdeltproject.org',
        'en.wikipedia.org', // Wikipedia current events
      ],
      // Places and opening hours (ADR 19), on request only
      'src/web/places-logic.ts': [
        'overpass.private.coffee', // OpenStreetMap data through Private.coffee's public Overpass server
        'www.openstreetmap.org', // the ODbL credit and the places' map pages, opened only by a tap
      ],
      // Pictures in answers: the lead picture of the Wikipedia article an answer used (the
      // metadata from that Wikipedia, already allowed), from Wikimedia's file server.
      'src/web/lead-picture-logic.ts': [
        'upload.wikimedia.org', // the picture itself, Online on and "Pictures in answers" on
      ],
      // Open reference sources, asked by the web lookup for food, medicine and recall questions
      'src/web/reference-logic.ts': [
        'world.openfoodfacts.org', // Open Food Facts (ODbL): product search and barcode
        'api.fda.gov', // openFDA (CC0): drug labels and recalls, keyless
        'dailymed.nlm.nih.gov', // the label's link under the answer, opened only by a tap
        'www.fda.gov', // FDA's recalls page, the link under a recall answer, opened only by a tap
      ],
    };
    const privacy = fs.readFileSync(`${root}/PRIVACY.md`, 'utf8');
    for (const [file, hosts] of Object.entries(HOSTS)) {
      const found = [
        ...code(file).matchAll(/https:\/\/([a-z0-9][a-z0-9.-]*\.[a-z]{2,})[/'"`]/g),
      ].map((m) => m[1]);
      expect([...new Set(found)].sort()).toEqual([...hosts].sort());
      expect(ALLOWED).not.toContain(file);
      for (const h of hosts) expect(privacy).toContain(h);
    }
  });

  it('every web request goes through the one wrapper', () => {
    // The platform's own request functions appear in src/web/net.ts and nowhere else, so no
    // request can leave without what the wrapper strips (cookies, referrer, the phone's own
    // User-Agent and language list, headers not on its list).
    const RAW =
      /\bfetch\s*\(|[=:,(]\s*fetch\b|typeof fetch\b|XMLHttpRequest|new WebSocket|EventSource/;
    const raw = files('src').filter((p) => RAW.test(code(p)));
    // src/video/player-script.ts is text that runs inside the video site's own page in the hidden
    // player (it re-reads the page's own caption request); it is not a request the app makes.
    expect(raw).toEqual(['src/video/player-script.ts', 'src/web/net.ts']);
    // The two ways a file leaves or arrives outside the wrapper name the app the same way.
    for (const p of ['src/engine/downloads.ts', 'src/integrations/drive-backup.ts'])
      expect(code(p)).toMatch(/'User-Agent': USER_AGENT\b/);
  });

  it('a user-entered host is the only place its file can reach', () => {
    for (const [file, call] of Object.entries(USER_HOST)) {
      const src = code(file);
      // No address written in the code: not a host, not a wildcard.
      expect(src).not.toMatch(/['"`][a-z][a-z0-9+.-]*:\/\//i);
      // One network call, to the saved address.
      expect(src.match(/\b\w*[fF]etch\(/g)).toEqual(['signedInFetch(']);
      expect(src).toMatch(call);
      expect(ALLOWED).toContain(file);
    }
  });

  it('the mail connection reaches only the server the user entered', () => {
    // Mail.kt opens one socket, to the saved IMAP or SMTP host, over TLS with the name checked.
    const file = 'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/mail/Mail.kt';
    const src = code(file);
    expect(src).not.toMatch(/['"`][a-z][a-z0-9+.-]*:\/\//i);
    expect(src.match(/\bSocket\(\)/g)).toEqual(['Socket()']);
    expect(src.match(/\.connect\(/g)).toEqual(['.connect(']);
    expect(src).toMatch(/\.connect\(InetSocketAddress\(host, port\)/);
    expect(src.match(/createSocket\(/g)).toHaveLength(1);
    expect(src).toMatch(/HostnameVerifier|verify\(/);
    expect(ALLOWED).toContain(file);
  });

  it('no address in the code is unencrypted http', () => {
    // Android allows plain http only so a Home Assistant box on the home network can be
    // reached (app.json usesCleartextTraffic); every address Sidekick itself names is https.
    const plain = ALLOWED.filter((p) => /['"`]http:\/\//.test(code(p)));
    expect(plain).toEqual([]);
  });

  it('has no analytics, tracking or crash-reporting SDKs', () => {
    const lock = JSON.parse(fs.readFileSync(`${root}/package-lock.json`, 'utf8'));
    const names = Object.keys(lock.packages).map((p) => p.replace(/.*node_modules\//, ''));
    const telemetry = names.filter((n) =>
      /(^|[/@-])(sentry|firebase|amplitude|segment|mixpanel|posthog|bugsnag|datadog|newrelic|appcenter|instabug|logrocket|expo-insights|embrace|branch-sdk|appsflyer|adjust)([/-]|$)/i.test(
        n,
      ),
    );
    expect(telemetry).toEqual([]);
  });

  it('quick fixes never check on their own', () => {
    const app = JSON.parse(fs.readFileSync(`${root}/app.json`, 'utf8'));
    expect(app.expo.updates?.checkAutomatically ?? 'NEVER').toBe('NEVER');
  });
});
