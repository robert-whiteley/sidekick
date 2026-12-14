/**
 * The guard rail for "Read the screen text" (docs/decisions/0015-screen-text-service.md). It fails
 * the build if the service's code can act on another app or go online, so "it only reads, and
 * nothing leaves the phone" stays true however the code changes:
 *  - no performAction, performGlobalAction, dispatchGesture or takeScreenshot, and no gesture or
 *    screenshot capability in the service's configuration;
 *  - no networking in the screen packages (java.net, OkHttp, sockets, WebView, the INTERNET permission);
 *  - isAccessibilityTool is never set;
 *  - nothing exposed to JavaScript can act through the service, and only the disclosure's Agree
 *    button gives the consent, so a model, a routine or a voice command cannot.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..');
const MODULE = path.join(ROOT, 'modules/sidekick-native/android/src');

const walk = (dir: string, out: string[] = []): string[] => {
  if (!fs.existsSync(dir)) return out;
  for (const n of fs.readdirSync(dir)) {
    const p = path.join(dir, n);
    if (fs.statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
};

/** Source without comments and string-free of the explanations that name what is forbidden. */
const code = (file: string) =>
  fs
    .readFileSync(file, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/(?<=\s)\/\/ .*$/gm, '');

// The service package: the service itself (a11y source set), the bridge and rules (main), the
// service's configuration and its manifest entry (plugin).
const SERVICE_FILES = [
  ...walk(path.join(MODULE, 'a11y')),
  ...walk(path.join(MODULE, 'main/java/dev/sidekick/engine/screen')),
  path.join(MODULE, 'main/res/xml/sidekick_screen_service.xml'),
  path.join(ROOT, 'plugins/with-screen-service.js'),
];

const FORBIDDEN_ACTIONS = [
  'performAction',
  'performGlobalAction',
  'dispatchGesture',
  'takeScreenshot',
  'canPerformGestures',
  'canTakeScreenshot',
  'canRequestTouchExplorationMode',
  'canRequestFilterKeyEvents',
  'flagRequestTouchExplorationMode',
  'flagRequestFilterKeyEvents',
  'GestureDescription',
  'ACTION_CLICK',
  'ACTION_SET_TEXT',
  'ACTION_PASTE',
  'setText(',
  'MediaProjection',
];

const FORBIDDEN_NETWORK = [
  'java.net',
  'javax.net',
  'okhttp',
  'HttpURLConnection',
  'HttpsURLConnection',
  'URLConnection',
  'java.net.Socket',
  'android.net.http',
  'Retrofit',
  'WebView',
  'android.permission.INTERNET',
  'ConnectivityManager',
  'DownloadManager',
  'Volley',
  'ktor',
  'URL(',
];

describe('the screen service package', () => {
  it('exists and is checked (the guard is not passing on an empty list)', () => {
    const names = SERVICE_FILES.map((f) => path.basename(f));
    expect(names).toEqual(
      expect.arrayContaining([
        'SidekickScreenService.kt',
        'ScreenBridge.kt',
        'ScreenRules.kt',
        'ScreenSupport.kt',
        'ScreenIndicator.kt',
        'ScreenEntry.kt',
        'sidekick_screen_service.xml',
        'with-screen-service.js',
      ]),
    );
  });

  it.each(FORBIDDEN_ACTIONS)('never uses %s (read-only: it cannot act on another app)', (word) => {
    for (const f of SERVICE_FILES)
      expect({ file: path.basename(f), has: code(f).includes(word) }).toEqual({
        file: path.basename(f),
        has: false,
      });
  });

  it.each(FORBIDDEN_NETWORK)('has no network code: never %s', (word) => {
    for (const f of SERVICE_FILES)
      expect({ file: path.basename(f), has: code(f).includes(word) }).toEqual({
        file: path.basename(f),
        has: false,
      });
  });

  it('never sets isAccessibilityTool, anywhere in the app’s native code or plugins', () => {
    const all = [
      ...walk(MODULE),
      ...walk(path.join(ROOT, 'plugins')),
      path.join(ROOT, 'app.config.js'),
      path.join(ROOT, 'app.json'),
    ].filter((f) => /\.(kt|xml|js|json)$/.test(f));
    for (const f of all)
      expect({ file: path.relative(ROOT, f), has: /isAccessibilityTool/.test(code(f)) }).toEqual({
        file: path.relative(ROOT, f),
        has: false,
      });
  });

  it('the service configuration asks only to read windows', () => {
    const xml = code(path.join(MODULE, 'main/res/xml/sidekick_screen_service.xml'));
    expect(xml).toContain('android:canRetrieveWindowContent="true"');
    expect(xml).not.toMatch(/canPerform|canTake|canRequest|flagRequest/);
    // A few event types only (battery): window changes in the file, content changes added by the app.
    expect(xml).toMatch(/accessibilityEventTypes="typeWindowStateChanged"/);
    expect(xml).not.toMatch(/typeAllMask|typeViewScrolled|typeViewTextChanged/);
  });

  it('the manifest never asks for the internet in the module', () => {
    const manifest = code(path.join(MODULE, 'main/AndroidManifest.xml'));
    const mine = manifest.slice(manifest.indexOf('dev.sidekick.engine.screen.ScreenTileService'));
    expect(mine).not.toContain('INTERNET');
  });
});

describe('nothing can drive other apps through it', () => {
  it('JavaScript can only configure, read the text, and collect memory: no action functions', () => {
    const fns = [
      ...code(path.join(MODULE, 'main/java/dev/sidekick/engine/ModuleMoreFunctions.kt')).matchAll(
        /(?:Async)?Function\("(screen\w*)"\)/g,
      ),
    ].map((m) => m[1]);
    expect(fns.sort()).toEqual(
      [
        'screenServiceBuilt',
        'screenServiceState',
        'screenOpenAndroidSettings',
        'screenSetConfig',
        'screenPause',
        'screenRead',
        'screenDrain',
        'screenClearPending',
      ].sort(),
    );
  });

  it('only the disclosure’s Agree button gives consent', () => {
    const src = path.join(ROOT, 'src');
    const callers = walk(src)
      .filter((f) => /\.tsx?$/.test(f))
      .filter((f) => /\brecordConsent\(/.test(fs.readFileSync(f, 'utf8')))
      .map((f) => path.relative(src, f))
      .sort();
    expect(callers).toEqual(['engine/screen-service.ts', 'features/screen/ScreenDisclosure.tsx']);
  });

  it('a voice command, routine or the agent cannot change the consent or the switches', () => {
    const registry = fs.readFileSync(path.join(ROOT, 'src/engine/settings-registry.ts'), 'utf8');
    for (const k of [
      'screenConsent',
      'screenMemoryConsent',
      'screenMemory',
      'screenExcluded',
      'screenInBackup',
    ])
      expect(registry).not.toContain(`'${k}'`);
  });

  it('the agent layer and the tool handlers never import the service directly', () => {
    for (const f of [
      'agent.ts',
      'agent-logic.ts',
      'agent-run.ts',
      'routines-task.ts',
      'routines.ts',
    ]) {
      const t = fs.readFileSync(path.join(ROOT, 'src/engine', f), 'utf8');
      expect(t).not.toMatch(/screen-service|screen-actions|SidekickNative\.screen/);
    }
  });

  it('the JavaScript bridge has no network code either', () => {
    for (const f of [
      'screen-service.ts',
      'screen-service-logic.ts',
      'screen-extract-logic.ts',
      'screen-reply-logic.ts',
    ]) {
      const t = code(path.join(ROOT, 'src/engine', f));
      expect(t).not.toMatch(/\bfetch\(|XMLHttpRequest|WebSocket|axios/);
    }
  });
});
