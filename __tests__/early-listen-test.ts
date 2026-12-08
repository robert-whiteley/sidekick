/**
 * Listen's microphone opens with the app's screen, not after the JS has started (7 Dec, Pixel 5: a
 * wake word and question said 2 s after the launch were never heard). The behaviour is Kotlin
 * (EarlyListen.kt, tested in EarlyListenTest.kt); this keeps the wiring from being undone: the
 * native start comes first in EarlyLoad, what the mic finds before the JS is ready is held, and the
 * app hands the JS over (listenJsReady) only once its event listeners are in.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const eng = 'modules/sidekick-native/android/src/main/java/dev/sidekick/engine';

describe('early Listen start', () => {
  test('the app screen starts the mic before anything else loads', () => {
    const src = read(`${eng}/EarlyLoadPackage.kt`);
    const start = src.slice(src.indexOf('fun start(ctx: Context)'));
    expect(start.indexOf('EarlyListen.atStart(ctx)')).toBeGreaterThan(-1);
    expect(start.indexOf('EarlyListen.atStart(ctx)')).toBeLessThan(
      start.indexOf('SpeechAtStart.atStart'),
    );
  });

  test('only Listen that was on, with the mic allowed, starts natively', () => {
    const src = read(`${eng}/EarlyListen.kt`);
    expect(src).toContain('ListenService.wanted(app)');
    expect(src).toContain('Manifest.permission.RECORD_AUDIO');
    expect(src).toContain('ListenService.startListening(app)');
  });

  test('events found before the JS is ready are held, then handed over', () => {
    const mic = read(`${eng}/MicLoop.kt`);
    expect(mic).toMatch(/if \(held\.take\(name, body, System\.currentTimeMillis\(\)\)\) return/);
    expect(read(`${eng}/SidekickNativeModule.kt`)).toContain(
      'Function("listenJsReady") { MicLoop.jsReady() }',
    );
  });

  test('the app tells native it is ready after its listeners are in', () => {
    const ask = read('src/features/ask/AskScreen.tsx');
    const q = ask.indexOf("SidekickNative.addListener('onQuestion'");
    const ready = ask.indexOf('SidekickNative.listenJsReady?.()');
    expect(q).toBeGreaterThan(-1);
    expect(ready).toBeGreaterThan(q);
  });

  test('the native module type and the iPhone fallback know it', () => {
    expect(read('modules/sidekick-native/src/SidekickNativeModule.ts')).toContain(
      'listenJsReady?(): void',
    );
    expect(read('modules/sidekick-native/src/ios-fallbacks.ts')).toContain('listenJsReady: noop');
  });
});
