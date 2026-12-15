/**
 * The Play form build (docs/RELEASE.md "Play form builds", docs/OWNER-PLAY-FORMS.md): Play shows a
 * declaration form only after a bundle that declares the permission is uploaded. SIDEKICK_FORMS=1
 * (release.yml input `forms`, internal track only) takes the held-back permissions out of
 * blockedPermissions and implies SIDEKICK_A11Y=1. Every other build stays exactly as it was.
 */
import * as fs from 'fs';
import * as path from 'path';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const appConfig = require('../app.config.js') as ((a: { config: Config }) => Config) & {
  FORMS_PERMISSIONS: string[];
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const screen = require('../plugins/with-screen-service') as {
  flagOn: (env: Record<string, string | undefined>) => boolean;
};
type Config = { android?: { blockedPermissions?: string[]; permissions?: string[] } };

const base: Config = JSON.parse(read('app.json')).expo;
const P = 'android.permission.';
const HELD_BACK = [
  'READ_SMS',
  'SEND_SMS',
  'READ_CALL_LOG',
  'READ_PHONE_STATE',
  'ANSWER_PHONE_CALLS',
];
const HEALTH = ['READ_STEPS', 'READ_DISTANCE', 'READ_SLEEP', 'READ_HEART_RATE', 'READ_EXERCISE'];

/** Runs app.config.js with the given env, restoring the real one after. */
function build(env: Record<string, string>): string[] {
  const saved = { ...process.env };
  for (const k of ['SIDEKICK_FORMS', 'SIDEKICK_EMU_TELEPHONY', 'SIDEKICK_BUILD_NUMBER'])
    delete process.env[k];
  Object.assign(process.env, env);
  try {
    return appConfig({ config: base }).android?.blockedPermissions ?? [];
  } finally {
    process.env = saved;
  }
}

describe('default build (flag off)', () => {
  it('still blocks everything app.json blocks', () => {
    expect(build({})).toEqual(base.android!.blockedPermissions);
    for (const p of HELD_BACK) expect(build({})).toContain(P + p);
  });

  it('only exactly SIDEKICK_FORMS=1 unblocks', () => {
    for (const v of ['0', '', 'true', 'yes'])
      expect(build({ SIDEKICK_FORMS: v })).toEqual(build({}));
  });
});

describe('forms build (SIDEKICK_FORMS=1)', () => {
  const blocked = build({ SIDEKICK_FORMS: '1' });
  const before = base.android!.blockedPermissions!;

  it('unblocks the five held-back permissions', () => {
    for (const p of HELD_BACK) expect(blocked).not.toContain(P + p);
  });

  it('removes only the listed permissions, nothing else', () => {
    expect(blocked).toEqual(before.filter((p) => !appConfig.FORMS_PERMISSIONS.includes(p)));
    expect(appConfig.FORMS_PERMISSIONS.sort()).toEqual(
      [...HELD_BACK.map((p) => P + p), ...HEALTH.map((p) => `${P}health.${p}`)].sort(),
    );
    // Photos, media, overlay stay blocked.
    for (const p of [
      'READ_MEDIA_IMAGES',
      'READ_MEDIA_VIDEO',
      'READ_MEDIA_AUDIO',
      'ACCESS_MEDIA_LOCATION',
      'SYSTEM_ALERT_WINDOW',
    ])
      expect(blocked).toContain(P + p);
  });

  it('does not touch the permissions list or other config', () => {
    const cfg = appConfig({ config: base });
    expect(cfg.android?.permissions).toEqual(base.android?.permissions);
  });

  it('still lets the build number through', () => {
    const saved = process.env.SIDEKICK_BUILD_NUMBER;
    process.env.SIDEKICK_BUILD_NUMBER = '7';
    try {
      expect((appConfig({ config: base }).android as { versionCode?: number }).versionCode).toBe(7);
    } finally {
      if (saved === undefined) delete process.env.SIDEKICK_BUILD_NUMBER;
      else process.env.SIDEKICK_BUILD_NUMBER = saved;
    }
  });

  it('implies the screen-text service, in the plugin and in Gradle', () => {
    expect(screen.flagOn({ SIDEKICK_FORMS: '1' })).toBe(true);
    expect(screen.flagOn({})).toBe(false);
    expect(read('modules/sidekick-native/android/build.gradle')).toMatch(
      /SIDEKICK_FORMS'\) == '1'/,
    );
  });
});

describe('release.yml', () => {
  const release = read('.github/workflows/release.yml');

  it('has a boolean `forms` input, off by default', () => {
    expect(release).toMatch(
      /\n {6}forms:\n {8}description:[^\n]*\n {8}type: boolean\n {8}default: false/,
    );
  });

  it('sets the flags on the Android job only from that input, otherwise 0', () => {
    expect(release).toMatch(/SIDEKICK_FORMS: \$\{\{ inputs\.forms == true && '1' \|\| '0' \}\}/);
    expect(release).toMatch(/SIDEKICK_A11Y: \$\{\{ inputs\.forms == true && '1' \|\| '0' \}\}/);
    expect(release).not.toMatch(/SIDEKICK_FORMS:\s*['"]?1/);
  });

  it('fails the run unless forms is used with track internal', () => {
    expect(release).toMatch(/if: inputs\.forms == true && \(inputs\.track != 'internal'/);
    expect(release).toMatch(/if: inputs\.forms == true && inputs\.track != 'internal'/);
    expect(release).toMatch(/forms=true needs track=internal/);
  });

  it('no other workflow or EAS profile sets SIDEKICK_FORMS', () => {
    const flows = fs
      .readdirSync(path.join(ROOT, '.github/workflows'))
      .filter((f) => /\.ya?ml$/.test(f));
    for (const f of flows.filter((x) => x !== 'release.yml'))
      expect(read(`.github/workflows/${f}`)).not.toContain('SIDEKICK_FORMS');
    expect(read('eas.json')).not.toContain('SIDEKICK_FORMS');
  });

  it('docs/RELEASE.md documents the input', () => {
    const rel = read('docs/RELEASE.md');
    expect(rel).toContain('Play form builds');
    expect(rel).toContain('-f forms=true');
    expect(rel).toContain('docs/OWNER-PLAY-FORMS.md');
  });
});
