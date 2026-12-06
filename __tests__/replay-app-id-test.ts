/**
 * The replay APK installs next to the Play build: its own application id and name, set only on the
 * generated project's debug build type and debug resources, never on release.
 */
import { execFileSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const ROOT = path.join(__dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts/video-fixtures/patch-replay-id.sh');

// The shape of the Expo template's app/build.gradle that matters here.
const GRADLE = `android {
    namespace 'app.ondevice.sidekick'
    defaultConfig {
        applicationId 'app.ondevice.sidekick'
    }
    signingConfigs {
        debug {
            storeFile file('debug.keystore')
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.debug
        }
        release {
            signingConfig signingConfigs.debug
        }
    }
}
`;

describe('the replay build has its own id and name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'replay-id-'));
  const gradle = path.join(dir, 'app/build.gradle');
  const run = () => execFileSync('bash', [SCRIPT, gradle], { encoding: 'utf8' });
  fs.mkdirSync(path.dirname(gradle), { recursive: true });
  fs.writeFileSync(gradle, GRADLE);
  run();
  const out = fs.readFileSync(gradle, 'utf8');

  test('the suffix is on the debug build type only', () => {
    expect(out.match(/applicationIdSuffix/g)).toHaveLength(1);
    const debug = out.slice(out.indexOf('buildTypes'), out.indexOf('release {'));
    expect(debug).toContain('applicationIdSuffix ".replay"');
    expect(out.slice(out.indexOf('release {'))).not.toContain('applicationIdSuffix');
    expect(out.slice(0, out.indexOf('buildTypes'))).not.toContain('applicationIdSuffix');
    expect(out).toContain("namespace 'app.ondevice.sidekick'");
  });

  test('the name is a debug resource and running it again changes nothing', () => {
    const res = path.join(dir, 'app/src/debug/res/values/replay_name.xml');
    expect(fs.readFileSync(res, 'utf8')).toContain(
      '<string name="app_name">Sidekick Replay</string>',
    );
    run();
    expect(fs.readFileSync(gradle, 'utf8')).toBe(out);
  });

  test('the workflow patches, checks the id, and release config names no replay id', () => {
    const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/replay-apk.yml'), 'utf8');
    expect(wf).toContain('patch-replay-id.sh');
    expect(wf.indexOf('patch-replay-id.sh')).toBeGreaterThan(wf.indexOf('expo prebuild'));
    expect(wf.indexOf('patch-replay-id.sh')).toBeLessThan(wf.indexOf('assembleDebug'));
    expect(wf).toContain("'app.ondevice.sidekick.replay'.encode('utf-16le')");
    for (const f of ['app.json', 'app.config.js', 'eas.json'])
      expect(fs.readFileSync(path.join(ROOT, f), 'utf8')).not.toMatch(/\.replay|Sidekick Replay/);
  });
});
