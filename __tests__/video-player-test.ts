/**
 * The hidden video player (src/video/player.ts, native VideoPlayer on both phones): what it does
 * with a video link, and that the native code keeps what was promised about it. The owner's
 * conditions: the channel is one-way (the page never calls the app), limited to the video site,
 * carrying no user data. Each condition fails this test when it leaves the code.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import * as vm from 'vm';

import { PLAYER_LIMITS, readInPlayer, videoProblem, wavOf, type PlayerDeps } from '@/video/player';
import { PLAYER_SCRIPT, PLAYER_STEPS, type PlayerEvent } from '@/video/player-script';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const native = join(__dirname, '..', 'modules', 'sidekick-native');
const read = (p: string) => readFileSync(join(native, p), 'utf8');
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
const KT = 'android/src/main/java/dev/sidekick/engine/VideoPlayer.kt';

describe('the page script', () => {
  it('is plain code with no template parts, and parses', () => {
    expect(PLAYER_SCRIPT).not.toContain('`');
    expect(PLAYER_SCRIPT).not.toContain('${');
    expect(() => new Function(PLAYER_SCRIPT)).not.toThrow();
  });

  it('defines every step, and only those (and drain) as its functions', () => {
    const defined = [...PLAYER_SCRIPT.matchAll(/\bapi\.(\w+)\s*=\s*function/g)].map((m) => m[1]);
    expect(defined.sort()).toEqual([...PLAYER_STEPS, 'drain'].sort());
  });

  it('never calls the app: no bridge, no message, no console, no app storage', () => {
    for (const bad of [
      'ReactNativeWebView',
      'postMessage',
      'webkit.messageHandlers',
      'SidekickNative',
      'console.',
      'localStorage',
      'document.cookie',
      'navigator.sendBeacon',
      'XMLHttpRequest',
      'WebSocket',
    ])
      expect(PLAYER_SCRIPT).not.toContain(bad);
    // Its only request re-reads the caption address the player itself made.
    expect([...PLAYER_SCRIPT.matchAll(/fetch\(/g)]).toHaveLength(1);
    expect(PLAYER_SCRIPT).toContain('youtube\\.com\\/api\\/timedtext');
  });

  it('mutes every media element before it plays', () => {
    expect(PLAYER_SCRIPT).toMatch(/MP\.play=function\(\)\{try\{this\.muted=true;this\.volume=0\}/);
  });

  it('queues events and hands them back only when asked', () => {
    // A page with no player: meta still answers, drain returns what was queued.
    const page: Record<string, unknown> = {
      document: {
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
      },
      HTMLMediaElement: { prototype: {} },
      location: { host: 'www.youtube.com' },
      performance: { getEntriesByType: () => [] },
      setTimeout,
      JSON,
      Promise,
    };
    page.window = page;
    vm.runInNewContext(PLAYER_SCRIPT, page);
    const api = page.__skv as Record<string, () => string>;
    api.meta();
    const got = JSON.parse(api.drain()) as PlayerEvent[];
    expect(got).toHaveLength(1);
    expect(got[0]).toMatchObject({ k: 'meta', ready: false, tracks: [] });
    expect(JSON.parse(api.drain())).toEqual([]);
    api.consent();
    expect(JSON.parse(api.drain())).toEqual([{ k: 'consent', clicked: false }]);
  });
});

/** A fake phone: the page's answers are scripted; steps are recorded. */
function fake(events: Record<string, PlayerEvent[]>, over: Partial<PlayerDeps['native']> = {}) {
  const queue: PlayerEvent[] = [];
  const steps: string[] = [];
  const saved: string[] = [];
  let t = 0;
  const d: PlayerDeps = {
    native: {
      videoPlayerStart: async () => true,
      videoPlayerStep: (name, args) => {
        steps.push(args ? `${name} ${args}` : name);
        queue.push(...(events[name] ?? []));
        return true;
      },
      videoPlayerPoll: async () => JSON.stringify(queue.splice(0)),
      videoPlayerStop: jest.fn(),
      ...over,
    },
    userAgent: 'UA',
    sleep: async (ms) => void (t += ms),
    now: () => t,
    save: (name) => {
      saved.push(name);
      return `/cache/${name}`;
    },
  };
  return { d, steps, saved };
}

const meta = (o: Partial<Extract<PlayerEvent, { k: 'meta' }>> = {}): PlayerEvent => ({
  k: 'meta',
  title: 'Walk',
  author: 'A',
  seconds: 90,
  live: false,
  status: 'OK',
  reason: '',
  consent: false,
  ready: true,
  tracks: [{ lang: 'en', asr: false }],
  ...o,
});

const JSON3 = JSON.stringify({
  events: [{ tStartMs: 52000, dDurationMs: 3000, segs: [{ utf8: 'buy oat milk' }] }],
});

describe('reading a video link in the player', () => {
  const quiet = () => jest.spyOn(console, 'log').mockImplementation(() => {});
  afterEach(() => jest.restoreAllMocks());

  it('gets captions through the player, then pictures, and stops', async () => {
    quiet();
    const { d, steps, saved } = fake({
      meta: [meta()],
      captions: [{ k: 'captions', ok: true, lang: 'en', body: JSON3 }],
      frames: [
        { k: 'frame', t: 7, jpg: btoa('x') },
        { k: 'frame', t: 22, jpg: btoa('y') },
        { k: 'framesDone', n: 2 },
      ],
    });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.captions.via).toBe('player');
    expect(r.captions.cues[0]).toMatchObject({ startMs: 52000, text: 'buy oat milk' });
    expect(r.frames.map((f) => f.t)).toEqual([7, 22]);
    expect(saved).toHaveLength(2);
    expect(r.audio).toBeUndefined();
    expect(steps[0]).toBe('meta');
    expect(steps).toContain('captions');
    expect(steps.find((s) => s.startsWith('frames '))).toMatch(/^frames \[\d+(,\d+)*\]$/);
    expect(d.native.videoPlayerStop).toHaveBeenCalled();
  });

  it('reports how far along it is, rising, for the row under the camera', async () => {
    quiet();
    const { d } = fake({
      meta: [meta()],
      captions: [{ k: 'captions', ok: true, lang: 'en', body: JSON3 }],
      frames: [
        { k: 'frame', t: 7, jpg: btoa('x') },
        { k: 'framesDone', n: 1 },
      ],
    });
    const seen: number[] = [];
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d, {
      captions: true,
      frames: true,
      audio: false,
      onProgress: (f) => seen.push(f),
    });
    expect(r.ok).toBe(true);
    expect(seen.length).toBeGreaterThan(2);
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(Math.max(...seen)).toBeLessThanOrEqual(1);
  });

  it('gives up at once when Stop was pressed, and still stops the player', async () => {
    quiet();
    const { d } = fake({
      meta: [meta()],
      captions: [{ k: 'captions', ok: true, lang: 'en', body: JSON3 }],
    });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d, {
      captions: true,
      frames: true,
      audio: false,
      cancelled: () => true,
    });
    expect(r.ok).toBe(false);
    expect(d.native.videoPlayerStop).toHaveBeenCalled();
  });

  it('falls to the transcript panel when the player gives no captions', async () => {
    quiet();
    const { d } = fake({
      meta: [meta()],
      captions: [{ k: 'captions', ok: false }],
      transcript: [
        { k: 'transcript', ok: true, body: 'WEBVTT\n\n00:00:03.000 --> 00:00:04.000\nhello\n' },
      ],
      frames: [{ k: 'framesDone', n: 0 }],
    });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d);
    expect(r.ok && r.captions.via).toBe('transcript');
  });

  it('does not ask for captions the page already gave, or for pictures it was not asked for', async () => {
    quiet();
    const { d, steps } = fake({ meta: [meta()] });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d, {
      captions: false,
      frames: false,
      audio: true,
    });
    expect(r.ok).toBe(true);
    expect(steps).toEqual(['meta']);
  });

  it('captures the sound of a video with no captions and makes a WAV', async () => {
    quiet();
    const pcm = btoa(String.fromCharCode(...new Array(64000).fill(1)));
    const { d, steps, saved } = fake({
      meta: [meta({ seconds: 4 })],
      captions: [{ k: 'captions', ok: false }],
      transcript: [{ k: 'transcript', ok: false }],
      audio: [
        { k: 'audio', pcm, at: 0 },
        { k: 'audio', pcm, at: 2 },
      ],
    });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d, {
      captions: true,
      frames: false,
      audio: true,
    });
    expect(r.ok && r.audio?.seconds).toBeGreaterThan(3);
    expect(steps).toContain('audio 0');
    expect(steps).toContain('stopAudio');
    expect(saved.some((n) => n.endsWith('.wav'))).toBe(true);
  });

  it('says plainly why it could not read a video', async () => {
    quiet();
    const cases: [Partial<Extract<PlayerEvent, { k: 'meta' }>>, string][] = [
      [{ live: true }, 'live'],
      [{ status: 'LOGIN_REQUIRED', ready: false }, 'signin'],
      [{ status: 'UNPLAYABLE', ready: false }, 'unavailable'],
    ];
    for (const [o, why] of cases) {
      const { d } = fake({ meta: [meta(o)] });
      const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d);
      expect(r).toEqual({ ok: false, why });
      expect(d.native.videoPlayerStop).toHaveBeenCalled();
      expect(videoProblem(why as 'live')).toMatch(/\w/);
    }
  });

  it('answers a cookie page once, then gives up', async () => {
    quiet();
    const { d, steps } = fake({ meta: [meta({ consent: true, ready: false })] });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d);
    expect(r).toEqual({ ok: false, why: 'consent' });
    expect(steps.filter((s) => s === 'consent')).toHaveLength(1);
  });

  it('a player that will not open, or never gets ready, is no player and no hang', async () => {
    quiet();
    expect(
      await readInPlayer(
        'https://youtu.be/x',
        () => {},
        fake({}, { videoPlayerStart: async () => false }).d,
      ),
    ).toEqual({ ok: false, why: 'no-player' });
    expect(await readInPlayer('https://youtu.be/x', () => {}, fake({}).d)).toEqual({
      ok: false,
      why: 'timeout',
    });
    expect(
      await readInPlayer(
        'https://youtu.be/x',
        () => {},
        fake({}, { videoPlayerStart: undefined }).d,
      ),
    ).toEqual({ ok: false, why: 'no-player' });
  });

  it('takes no pictures of a video over the limit, or captures its sound', async () => {
    quiet();
    const { d, steps } = fake({
      meta: [meta({ seconds: PLAYER_LIMITS.framesMaxSeconds + 60 })],
      captions: [{ k: 'captions', ok: true, body: JSON3 }],
    });
    const r = await readInPlayer('https://youtu.be/dQw4w9WgXcQ', () => {}, d);
    expect(r.ok && r.frames).toEqual([]);
    expect(steps.some((s) => s.startsWith('frames'))).toBe(false);
  });

  it('a WAV has a header of the right size', () => {
    const w = wavOf([new Uint8Array(10), new Uint8Array(6)]);
    expect(w.length).toBe(60);
    expect(String.fromCharCode(...w.slice(0, 4))).toBe('RIFF');
    expect(new DataView(w.buffer).getUint32(40, true)).toBe(16);
  });
});

describe('what the Android player may do (VideoPlayer.kt)', () => {
  const kt = code(KT);

  it('has no way for the page to call the app', () => {
    expect(kt).not.toMatch(/addJavascriptInterface/);
    expect(kt).not.toMatch(/onConsoleMessage/);
    expect(kt).not.toMatch(/WebMessage|postWebMessage|addWebMessageListener/);
    // The one use of the compat class is choosing the browser profile.
    expect(kt.match(/WebViewCompat\.\w+/g)).toEqual(['WebViewCompat.setProfile']);
    expect(kt).not.toMatch(/JavascriptInterface/);
  });

  it('runs only the fixed steps, with numbers as arguments', () => {
    const steps = /val STEPS = setOf\(([^)]*)\)/
      .exec(kt)![1]
      .split(',')
      .map((s) => s.trim().replace(/"/g, ''));
    expect(steps.sort()).toEqual([...PLAYER_STEPS].sort());
    expect(kt).toMatch(/if \(name !in STEPS/);
    expect(kt).toContain('[0-9eE.,\\\\[\\\\]\\\\s+-]');
    expect(kt).toContain('MAX_ARGS');
  });

  it('loads the video site only, public addresses only', () => {
    expect(kt).toMatch(/if \(!PublicUrl\.ok\(url\) \|\| !hostAllowed\(/);
    expect(kt).toMatch(/if \(!hostAllowed\(host\)\) return false/);
    expect(kt).toMatch(/shouldOverrideUrlLoading[\s\S]{0,120}!allowed\(/);
    expect(kt).toMatch(
      /shouldInterceptRequest[\s\S]{0,500}allowed\(uri\.toString\(\), resolve = true\)/,
    );
    expect(kt).toMatch(
      /InetAddress\.getAllByName\(host\)\.all \{ PublicUrl\.publicAddress\(it\) \}/,
    );
    expect(kt).toContain('MIXED_CONTENT_NEVER_ALLOW');
    expect(kt).toMatch(/onReceivedSslError[\s\S]{0,120}handler\?\.cancel\(\)/);
    const hosts = /private val ALLOWED = listOf\(([\s\S]*?)\)/.exec(kt)![1];
    expect(hosts).toContain('"youtube.com"');
    expect(hosts).not.toMatch(/doubleclick|googlesyndication|analytics/);
  });

  it('keeps nothing: first-party cookies only, wiped before and after, the view destroyed', () => {
    expect(kt).toMatch(/removeAllCookies\(null\)/);
    expect(kt).toMatch(/WebStorage\.getInstance\(\)\.deleteAllData\(\)/);
    expect(kt).toMatch(/clearCache\(true\)/);
    expect(kt).toMatch(/\.destroy\(\)/);
    expect(kt).toMatch(/setAcceptThirdPartyCookies\(w, false\)/);
    expect(kt).toContain('cacheMode = WebSettings.LOAD_NO_CACHE');
    expect(kt.match(/\bwipe\(\)/g)!.length).toBeGreaterThanOrEqual(3);
  });

  it('has no way into the phone, no downloads, pop-ups or dialogs', () => {
    for (const off of [
      'allowFileAccess = false',
      'allowContentAccess = false',
      'allowFileAccessFromFileURLs = false',
      'allowUniversalAccessFromFileURLs = false',
      'setGeolocationEnabled(false)',
      'databaseEnabled = false',
      'saveFormData = false',
      'setSupportMultipleWindows(false)',
      'javaScriptCanOpenWindowsAutomatically = false',
    ])
      expect(kt).toContain(off);
    expect(kt).toMatch(/onPermissionRequest[\s\S]{0,80}request\?\.deny\(\)/);
    expect(kt).toMatch(/setDownloadListener \{ _, _, _, _, _ -> \}/);
    expect(kt).toMatch(/onJsAlert[\s\S]{0,140}result\?\.cancel\(\)/);
  });

  it('has a time limit and a generic browser name, and tells Google nothing', () => {
    expect(kt).toMatch(/coerceIn\(10_000L, 1_800_000L\)/);
    expect(kt).toMatch(/postDelayed\(\{[^}]*finish\(false\)[^}]*\}, timeoutMs\)/);
    expect(kt).toContain('userAgentString = userAgent');
    expect(kt).toContain('safeBrowsingEnabled = false');
  });

  it('allows media, and only media (the exception for video)', () => {
    expect(kt).toContain('mediaPlaybackRequiresUserGesture = false');
  });
});

describe('what the iPhone player may do (VideoPlayer.swift)', () => {
  const swift = code('ios/VideoPlayer.swift');

  it('has no way for the page to call the app', () => {
    expect(swift).not.toMatch(/WKScriptMessageHandler|addScriptMessageHandler|\.add\(\s*self/);
    expect(swift).not.toMatch(/userContentController\(.*didReceive/);
  });

  it('runs only the fixed steps, with numbers as arguments', () => {
    const steps = /static let steps: Set<String> = \[([^\]]*)\]/
      .exec(swift)![1]
      .split(',')
      .map((s) => s.trim().replace(/"/g, ''))
      .filter(Boolean);
    expect(steps.sort()).toEqual([...PLAYER_STEPS].sort());
    expect(swift).toContain('steps.contains(name)');
    expect(swift).toContain('^[0-9eE.,\\\\[\\\\]\\\\s+-]*$');
  });

  it('loads the video site only: everything blocked, its hosts let through, private ranges blocked', () => {
    expect(swift).toMatch(/"url-filter": "\.\*"\], "action": \["type": "block"\]/);
    expect(swift).toContain('"ignore-previous-rules"');
    expect(swift).toMatch(/PublicUrl\.ok\(url\) && VideoPlayer\.hostAllowed\(/);
    expect(swift).toContain('guard PublicUrl.ok(url)');
    for (const range of [
      '10\\\\.',
      '192\\\\.168\\\\.',
      '127\\\\.',
      '169\\\\.254\\\\.',
      'localhost',
    ])
      expect(swift).toContain(`^https?://${range}`);
  });

  it('keeps nothing: a data store in memory only, emptied and dropped; no cookies from other sites', () => {
    expect(swift).toContain('config.websiteDataStore = WKWebsiteDataStore.nonPersistent()');
    expect(swift).not.toMatch(/WKWebsiteDataStore\.default\(\)/);
    expect(swift).toMatch(/removeData\(\s*ofTypes: WKWebsiteDataStore\.allWebsiteDataTypes\(\)/);
    expect(swift).toContain('view.removeFromSuperview()');
    expect(swift).toMatch(
      /"load-type": \["third-party"\]\],\s*"action": \["type": "block-cookies"\]/,
    );
  });

  it('refuses the camera and microphone, downloads and pop-ups; has a time limit', () => {
    expect(swift).toMatch(/requestMediaCapturePermissionFor[\s\S]{0,260}decisionHandler\(\.deny\)/);
    expect(swift).toContain('if navigationAction.shouldPerformDownload { return .cancel }');
    expect(swift).toMatch(/createWebViewWith[\s\S]{0,200}return nil/);
    expect(swift).toContain('javaScriptCanOpenWindowsAutomatically = false');
    expect(swift).toContain('view.customUserAgent = userAgent');
    expect(swift).toContain('min(max(timeoutMs, 10_000), 1_800_000)');
  });
});

describe('the host list is the same on both phones', () => {
  it('names the same sites', () => {
    const kt = /private val ALLOWED = listOf\(([\s\S]*?)\)/.exec(code(KT))![1];
    const swift = /static let allowedHosts = \[([\s\S]*?)\]/.exec(
      code('ios/VideoPlayer.swift'),
    )![1];
    const names = (s: string) => [...s.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(names(kt)).toEqual(names(swift));
  });
});

describe('the module hands the player over by name', () => {
  it('registers the four calls on both phones', () => {
    // The Android calls live in ModuleMoreFunctions.kt (SidekickNativeModule.definition() is full).
    const k =
      read('android/src/main/java/dev/sidekick/engine/SidekickNativeModule.kt') +
      read('android/src/main/java/dev/sidekick/engine/ModuleMoreFunctions.kt');
    const s = read('ios/SidekickNativeModule.swift');
    for (const f of ['videoPlayerStart', 'videoPlayerStep', 'videoPlayerPoll', 'videoPlayerStop']) {
      expect(k).toContain(`"${f}"`);
      expect(s).toContain(`"${f}"`);
    }
  });
});

describe('the page script sends no cookies and asks only for captions', () => {
  /** Runs the captions step on a fake page and returns every fetch it made. */
  async function captionsFetches(entries: string[]) {
    const calls: { url: string; init: Record<string, unknown> }[] = [];
    const page: Record<string, unknown> = {
      document: {
        getElementById: () => ({
          getPlayerResponse: () => ({
            captions: {
              playerCaptionsTracklistRenderer: { captionTracks: [{ languageCode: 'en' }] },
            },
          }),
          loadModule: () => {},
          setOption: () => {},
        }),
        querySelector: () => null,
        querySelectorAll: () => [],
      },
      HTMLMediaElement: { prototype: {} },
      location: { host: 'www.youtube.com' },
      performance: { getEntriesByType: () => entries.map((name) => ({ name })) },
      fetch: async (url: string, init: Record<string, unknown>) => {
        calls.push({ url, init });
        return { status: 200, text: async () => '{}' };
      },
      setTimeout: (f: () => void) => setTimeout(f, 0),
      JSON,
      Promise,
    };
    page.window = page;
    vm.runInNewContext(PLAYER_SCRIPT, page);
    (page.__skv as Record<string, () => void>).captions();
    await new Promise((r) => setTimeout(r, 50));
    return calls;
  }

  it('fetches the caption address with credentials omitted', async () => {
    const calls = await captionsFetches([
      'https://www.youtube.com/api/timedtext?v=abc&pot=1&fmt=srv3',
    ]);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://www.youtube.com/api/timedtext?v=abc&pot=1&fmt=json3');
    expect(calls[0].init).toEqual({ credentials: 'omit' });
  });

  it('never fetches an address that is not the video site’s own caption endpoint', async () => {
    for (const bad of [
      'https://evil.example/api/timedtext?v=a',
      'https://www.youtube.com.evil.example/api/timedtext?v=a',
      'https://www.youtube.com/watch?v=a',
      'http://www.youtube.com/api/timedtext?v=a',
      'https://googlevideo.com/api/timedtext?v=a',
    ]) {
      expect(await captionsFetches([bad])).toEqual([]);
    }
  });

  it('has one fetch, and no other way to send a request or keep anything', () => {
    expect(PLAYER_SCRIPT.match(/\bfetch\(/g)).toHaveLength(1);
    expect(PLAYER_SCRIPT).not.toMatch(/credentials:\s*['"](include|same-origin)/);
    expect(PLAYER_SCRIPT).not.toMatch(
      /XMLHttpRequest|sendBeacon|WebSocket|EventSource|document\.cookie|localStorage|sessionStorage|indexedDB/,
    );
  });
});

describe('the player keeps nothing between reads and shares nothing with another browser', () => {
  it('Android: cookies and storage are wiped before and after every read', () => {
    const kt = code(KT);
    const wipes = kt.match(/\bwipe\(\)/g) ?? [];
    expect(wipes.length).toBeGreaterThanOrEqual(3); // definition, before (start), after (finish)
    expect(kt).toMatch(/removeAllCookies/);
    expect(kt).toMatch(/WebStorage\.getInstance\(\)\.deleteAllData\(\)/);
    expect(kt).toMatch(/setAcceptThirdPartyCookies\(w, false\)/);
    expect(kt).toMatch(/LOAD_NO_CACHE/);
    expect(kt).toMatch(/\.destroy\(\)/);
  });

  it('Android: its own browser profile when the web view has them, the wipe as the fallback', () => {
    const kt = code(KT);
    expect(kt).toMatch(/WebViewFeature\.isFeatureSupported\(WebViewFeature\.MULTI_PROFILE\)/);
    expect(kt).toMatch(/getOrCreateProfile\(PROFILE\)/);
    expect(kt).toMatch(/WebViewCompat\.setProfile\(w, PROFILE\)/);
    expect(kt).toMatch(/deleteProfile\(PROFILE\)/);
    expect(kt).toMatch(/private const val PROFILE = "sidekick-video-player"/);
    // With a profile, wiping never touches the app's shared cookie jar; without one it does.
    const wipe = /private fun wipe\(\) \{([\s\S]*?)\n    \}/.exec(kt)![1];
    const [withProfile, without] = wipe.split(/\}\s*else\s*\{/);
    expect(withProfile).not.toMatch(/CookieManager\.getInstance/);
    expect(without).toMatch(/CookieManager\.getInstance\(\)/);
    expect(without).toMatch(/WebStorage\.getInstance\(\)\.deleteAllData\(\)/);
  });

  it('iPhone: a data store in memory only, which is never the default one', () => {
    const swift = code('ios/VideoPlayer.swift');
    expect(swift).toMatch(/websiteDataStore = WKWebsiteDataStore\.nonPersistent\(\)/);
    expect(swift).not.toMatch(/WKWebsiteDataStore\.default\(\)/);
  });

  it('no other browser view exists in the app to share a cookie jar with (Android keeps one per app)', () => {
    // Only the two hidden views create a WebView; both wipe what they touched. A visible browser
    // added later must come with its own profile and a change to this test.
    const kotlinRoot = join(native, 'android/src/main/java');
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory()
          ? walk(join(dir, e.name))
          : e.name.endsWith('.kt')
            ? [join(dir, e.name)]
            : [],
      );
    const makers = walk(kotlinRoot)
      .filter((f) => /\bWebView\(/.test(readFileSync(f, 'utf8')))
      .map((f) => f.split('/').pop())
      .sort();
    expect(makers).toEqual(['PageRender.kt', 'VideoPlayer.kt']);
  });
});
