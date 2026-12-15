/**
 * The service stays out of store builds until the owner has filed Play's Accessibility API
 * declaration (docs/local-work-needed.md). It is added to the manifest only by the build flag
 * SIDEKICK_A11Y=1 (plugins/with-screen-service.js), which is off unless set: not in release.yml,
 * not in the eas production profile. docs/RELEASE.md says how to turn it on.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const plugin = require('../plugins/with-screen-service') as {
  applyScreenService: (
    m: unknown,
    on: boolean,
  ) => { manifest: { application: { service?: Service[] }[] } };
  flagOn: (env: Record<string, string | undefined>) => boolean;
  SERVICE: string;
};
type Service = {
  $: Record<string, string>;
  'intent-filter'?: unknown[];
  'meta-data'?: { $: Record<string, string> }[];
};

const manifest = () => ({
  manifest: {
    application: [
      { service: [{ $: { 'android:name': 'dev.sidekick.engine.AskTileService' } }] as Service[] },
    ],
  },
});
const services = (m: ReturnType<typeof plugin.applyScreenService>) =>
  m.manifest.application[0].service ?? [];
const names = (m: ReturnType<typeof plugin.applyScreenService>) =>
  services(m).map((s) => s.$['android:name']);
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

describe('the build flag', () => {
  it('is on only for exactly SIDEKICK_A11Y=1', () => {
    expect(plugin.flagOn({})).toBe(false);
    expect(plugin.flagOn({ SIDEKICK_A11Y: '' })).toBe(false);
    expect(plugin.flagOn({ SIDEKICK_A11Y: '0' })).toBe(false);
    expect(plugin.flagOn({ SIDEKICK_A11Y: 'true' })).toBe(false);
    expect(plugin.flagOn({ SIDEKICK_A11Y: '1' })).toBe(true);
  });

  it('SIDEKICK_FORMS=1 implies it, and only exactly 1', () => {
    expect(plugin.flagOn({ SIDEKICK_FORMS: '1' })).toBe(true);
    expect(plugin.flagOn({ SIDEKICK_FORMS: '0' })).toBe(false);
    expect(plugin.flagOn({ SIDEKICK_FORMS: 'true' })).toBe(false);
  });

  it('the production manifest (flag off) has no accessibility service', () => {
    const m = plugin.applyScreenService(manifest(), plugin.flagOn({}));
    expect(names(m)).toEqual(['dev.sidekick.engine.AskTileService']);
    expect(JSON.stringify(m)).not.toMatch(
      /accessibilityservice|BIND_ACCESSIBILITY_SERVICE|SidekickScreenService/i,
    );
  });

  it('a manifest that already had it loses it when the flag is off', () => {
    const on = plugin.applyScreenService(manifest(), true);
    expect(names(plugin.applyScreenService(on, false))).toEqual([
      'dev.sidekick.engine.AskTileService',
    ]);
  });

  it('with the flag on (debug, emulator) the service is declared, read-only, not an accessibility tool', () => {
    const m = plugin.applyScreenService(manifest(), plugin.flagOn({ SIDEKICK_A11Y: '1' }));
    const s = services(m).find((x) => x.$['android:name'] === plugin.SERVICE)!;
    expect(s).toBeDefined();
    expect(s.$['android:permission']).toBe('android.permission.BIND_ACCESSIBILITY_SERVICE');
    expect(s['meta-data']?.[0].$['android:resource']).toBe('@xml/sidekick_screen_service');
    expect(JSON.stringify(s)).not.toContain('isAccessibilityTool');
    // Twice is still once.
    expect(
      names(plugin.applyScreenService(m, true)).filter((n) => n === plugin.SERVICE),
    ).toHaveLength(1);
  });

  it('the module’s own manifest declares no accessibility service (only the plugin can add it)', () => {
    const t = read('modules/sidekick-native/android/src/main/AndroidManifest.xml').replace(
      /<!--[\s\S]*?-->/g,
      '',
    );
    expect(t).not.toMatch(/BIND_ACCESSIBILITY_SERVICE|android\.accessibilityservice/);
  });

  it('the plugin is in the app config, and the Kotlin service is compiled in only under the flag', () => {
    expect(JSON.parse(read('app.json')).expo.plugins).toContain('./plugins/with-screen-service');
    const gradle = read('modules/sidekick-native/android/build.gradle');
    expect(gradle).toMatch(/System\.getenv\('SIDEKICK_A11Y'\) == '1'/);
    expect(gradle).toContain('src/a11y/java');
    // The service class lives only in that source set.
    const main = fs
      .readdirSync(
        path.join(ROOT, 'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/screen'),
      )
      .map((f) =>
        read(`modules/sidekick-native/android/src/main/java/dev/sidekick/engine/screen/${f}`)
          .replace(/\/\*[\s\S]*?\*\//g, '')
          .replace(/^\s*\/\/.*$/gm, ''),
      );
    for (const t of main)
      expect(t).not.toMatch(/:\s*AccessibilityService\(\)|extends AccessibilityService/);
  });
});

describe('store builds never turn it on', () => {
  it('release.yml and the production profile do not set the flag on, and release.yml says so', () => {
    const release = read('.github/workflows/release.yml');
    expect(release).not.toMatch(/SIDEKICK_A11Y:\s*['"]?1/);
    expect(release).not.toMatch(/SIDEKICK_A11Y=1/);
    // Off unless the internal-only `forms` input is set (__tests__/forms-build-flag-test.ts).
    expect(release).toMatch(/SIDEKICK_A11Y:\s*\$\{\{ inputs\.forms == true && '1' \|\| '0' \}\}/);
    const eas = JSON.parse(read('eas.json'));
    expect(JSON.stringify(eas.build.production)).not.toContain('SIDEKICK_A11Y');
    expect(JSON.stringify(eas.build.preview)).not.toContain('SIDEKICK_A11Y');
  });

  it('only the emulator workflow and the development profile turn it on', () => {
    expect(read('.github/workflows/android-emu.yml')).toMatch(/SIDEKICK_A11Y:\s*['"]1['"]/);
    expect(JSON.parse(read('eas.json')).build.development.env.SIDEKICK_A11Y).toBe('1');
    const flows = fs
      .readdirSync(path.join(ROOT, '.github/workflows'))
      .filter((f) => /\.ya?ml$/.test(f));
    const on = flows.filter((f) => /SIDEKICK_A11Y:\s*['"]?1/.test(read(`.github/workflows/${f}`)));
    expect(on.sort()).toEqual(['android-emu.yml']);
  });

  it('the Settings entry is hidden when the build has no service', () => {
    const idx = read('src/app/settings/index.tsx');
    expect(idx).toMatch(/screenServiceBuilt\(\)\s*\?/);
  });

  it('RELEASE.md and local-work-needed.md say how to turn it on and what must happen first', () => {
    const rel = read('docs/RELEASE.md');
    expect(rel).toContain('SIDEKICK_A11Y');
    expect(rel).toMatch(/Accessibility API declaration/i);
    const local = read('docs/local-work-needed.md');
    for (const w of ['Accessibility API declaration', 'demo video', 'Data safety', 'SIDEKICK_A11Y'])
      expect(local).toContain(w);
  });
});
