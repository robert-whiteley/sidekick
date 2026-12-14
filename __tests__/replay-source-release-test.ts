/**
 * The replay camera (a video file played as if filmed, for the phone test rig) must not exist in a
 * release build. It lives only in the Android debug source set, which a release build never
 * compiles or merges; the activity also refuses to run unless the app is debuggable. This checks
 * that nothing else mentions it, that nothing adds the debug folder to the release build, and that
 * CI looks inside the release APK.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..');
const ANDROID = path.join(ROOT, 'modules/sidekick-native/android');
const DEBUG = path.join(ANDROID, 'src/debug');
const REPLAY = path.join(DEBUG, 'java/dev/sidekick/engine/camera/replay');
const MARKERS = [
  'camera.replay',
  'camera/replay',
  'ReplayActivity',
  'VideoFileSource',
  'ReplayControl',
  'dev.sidekick.debug',
];

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'build', '.gradle'].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}
const read = (p: string) => fs.readFileSync(p, 'utf8');
const rel = (p: string) => path.relative(ROOT, p);

describe('the replay camera is debug-only', () => {
  test('its code and manifest sit in the debug source set', () => {
    for (const f of [
      'ReplayLogic.kt',
      'VideoFileSource.kt',
      'ReplayControl.kt',
      'ReplayActivity.kt',
    ])
      expect(fs.existsSync(path.join(REPLAY, f))).toBe(true);
    const manifest = read(path.join(DEBUG, 'AndroidManifest.xml'));
    expect(manifest).toContain('dev.sidekick.debug.REPLAY');
    expect(manifest).toContain('camera.replay.ReplayActivity');
  });

  test('nothing outside the debug source set, its tests, the rig docs and this test names it', () => {
    const skip = [
      DEBUG,
      path.join(ANDROID, 'src/testDebug'),
      path.join(ROOT, 'docs/retest'),
      path.join(ROOT, 'scripts/video-fixtures'),
      path.join(ROOT, 'bench/video'),
      path.join(ROOT, '.github/workflows'),
      path.join(ROOT, 'ARCHITECTURE.md'),
      __filename,
    ];
    const roots = [
      'src',
      'modules',
      'plugins',
      'app-intents',
      'app.json',
      'app.config.js',
      'index.js',
      'eas.json',
    ];
    const hits: string[] = [];
    for (const r of roots) {
      const p = path.join(ROOT, r);
      if (!fs.existsSync(p)) continue;
      const files = fs.statSync(p).isDirectory() ? walk(p) : [p];
      for (const f of files) {
        if (skip.some((s) => f === s || f.startsWith(s + path.sep))) continue;
        if (!/\.(kt|java|ts|tsx|js|json|xml|gradle|swift|cpp|h|pro)$/.test(f)) continue;
        const text = read(f);
        if (MARKERS.some((m) => text.includes(m))) hits.push(rel(f));
      }
    }
    expect(hits).toEqual([]);
  });

  test('the release build is not given the debug folder, and the module has no replay flavour', () => {
    const gradle = read(path.join(ANDROID, 'build.gradle'));
    expect(gradle).not.toMatch(/src\/debug/);
    // The only source set is the screen-text service's, added for SIDEKICK_A11Y=1 only (ADR 15).
    expect(gradle.replace(/\/\/.*$/gm, '')).not.toMatch(/sourceSets\s*\{(?![^}]*SIDEKICK_A11Y)/);
    expect((gradle.match(/sourceSets/g) ?? []).length).toBe(1);
    const main = read(path.join(ANDROID, 'src/main/AndroidManifest.xml'));
    expect(main).not.toMatch(/REPLAY|replay/);
  });

  test('the activity refuses to run unless the app is debuggable, and goes nowhere on its own', () => {
    const src = read(path.join(REPLAY, 'ReplayActivity.kt'));
    expect(src).toContain('FLAG_DEBUGGABLE');
    expect(src.indexOf('FLAG_DEBUGGABLE')).toBeLessThan(src.indexOf('ReplayControl.start'));
    const m = read(path.join(DEBUG, 'AndroidManifest.xml'));
    expect((m.match(/<activity/g) ?? []).length).toBe(1);
    expect(m).not.toMatch(/<service|<receiver|<provider/);
  });

  test('CI looks inside the release APK for the replay camera', () => {
    const ci = read(path.join(ROOT, '.github/workflows/ci.yml'));
    expect(ci).toContain('camera/replay');
    expect(ci).toContain('dev.sidekick.debug.REPLAY');
    expect(ci.indexOf('assembleRelease')).toBeLessThan(ci.indexOf('camera/replay'));
  });
});
