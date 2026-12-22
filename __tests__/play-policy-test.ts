import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

const root = join(__dirname, '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const manifest = read('modules/sidekick-native/android/src/main/AndroidManifest.xml');
/** The permissions the manifest asks for (a line that removes one, tools:node="remove", is not asking). */
const asked = [...manifest.matchAll(/<uses-permission\b[^>]*>/g)]
  .map((m) => m[0])
  .filter((tag) => !tag.includes('tools:node="remove"'))
  .join('\n');
const app = JSON.parse(read('app.json')).expo.android as {
  blockedPermissions: string[];
  permissions: string[];
};
const declaration = read('docs/store/permissions-declaration.md');

/** Permissions Sidekick must never ask for: outside what its Play declaration says it uses. */
const NEVER = [
  'RECEIVE_SMS',
  'RECEIVE_MMS',
  'RECEIVE_WAP_PUSH',
  'WRITE_SMS',
  'WRITE_CALL_LOG',
  'PROCESS_OUTGOING_CALLS',
  'BIND_ACCESSIBILITY_SERVICE',
  'BIND_CALL_REDIRECTION_SERVICE',
  'CAPTURE_AUDIO_OUTPUT',
  'READ_PRIVILEGED_PHONE_STATE',
  'QUERY_ALL_PACKAGES',
  'MANAGE_EXTERNAL_STORAGE',
  'USE_FULL_SCREEN_INTENT',
  'ACCESS_BACKGROUND_LOCATION',
];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, f.name);
    if (f.isDirectory()) sourceFiles(p, out);
    else if (/\.(kt|xml|ts|tsx|js)$/.test(f.name)) out.push(p);
  }
  return out;
}

describe('Play policy guards for texts, calls and notifications', () => {
  it('asks for none of the permissions the declaration says are not used', () => {
    for (const p of NEVER) {
      expect(asked).not.toMatch(new RegExp(`android\\.permission\\.${p}\\b`));
      expect(app.permissions.join()).not.toContain(p);
    }
  });

  it('has no accessibility service and no code that presses buttons in other apps', () => {
    // The module's manifest never declares the service: only plugins/with-screen-service.js adds
    // it, and only for SIDEKICK_A11Y=1 builds (__tests__/screen-build-flag-test.ts). Comments aside.
    expect(manifest.replace(/<!--[\s\S]*?-->/g, '')).not.toMatch(
      /AccessibilityService|accessibility/i,
    );
    const files = [
      ...sourceFiles(join(root, 'modules/sidekick-native/android/src/main')),
      ...sourceFiles(join(root, 'plugins')),
    ];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      expect(
        `${f}: ${/extends AccessibilityService|: AccessibilityService\(|autosend/i.test(text)}`,
      ).toBe(`${f}: false`);
    }
  });

  it('names every SMS or Call Log permission the build declares in the declaration texts', () => {
    const restricted = ['READ_SMS', 'SEND_SMS', 'READ_CALL_LOG'];
    for (const p of restricted) {
      // Declared in the manifest and not blocked by app.json: the form must cover it.
      const live =
        manifest.includes(`android.permission.${p}`) &&
        !app.blockedPermissions.includes(`android.permission.${p}`);
      if (live) expect(declaration).toContain(p);
    }
  });

  it('keeps the SMS and Call Log permissions together: all declared, or all blocked', () => {
    const blocked = ['READ_SMS', 'SEND_SMS', 'READ_CALL_LOG'].map((p) =>
      app.blockedPermissions.includes(`android.permission.${p}`),
    );
    expect(new Set(blocked).size).toBe(1);
  });

  it('keeps the notification listener bound only by the system permission', () => {
    expect(manifest).toMatch(/BIND_NOTIFICATION_LISTENER_SERVICE/);
  });

  it('the declaration file lists what the owner submits', () => {
    expect(declaration).toContain('Declarations the owner submits');
    expect(declaration).toContain('Permissions Declaration Form');
  });

  it('declares WRITE_CONTACTS in every store build: Play has no declaration form to hold it for', () => {
    // expo-contacts declares READ_ and WRITE_CONTACTS; saving, changing and deleting a contact
    // after a card use it. It is not a Play-form permission, so it is neither held back in
    // blockedPermissions nor part of the forms build's list (app.config.js). A build without it
    // still works: a new contact goes to the phone's own new-contact screen (contact-edit.ts).
    const plugins = JSON.parse(read('app.json')).expo.plugins as unknown[];
    expect(plugins.some((p) => (Array.isArray(p) ? p[0] : p) === 'expo-contacts')).toBe(true);
    for (const p of ['READ_CONTACTS', 'WRITE_CONTACTS']) {
      expect(app.blockedPermissions).not.toContain(`android.permission.${p}`);
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      expect(require('../app.config.js').FORMS_PERMISSIONS).not.toContain(
        `android.permission.${p}`,
      );
    }
  });
});
