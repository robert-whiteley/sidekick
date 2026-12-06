/**
 * The iPhone widget extension (targets/widgets): its settings match the app's, its links are
 * entries the app acts on, and its Control Center intents repeat the app's own by name.
 */
import fs from 'node:fs';
import path from 'node:path';

import { parseEntry } from '@/engine/entry-points';

const ROOT = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const app = JSON.parse(read('app.json')).expo;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const target = require('../targets/widgets/expo-target.config.js');

/** `struct X: AppIntent { … }` blocks of a Swift file: name → body. */
function intents(swift: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of swift.matchAll(/struct (\w+): AppIntent \{([\s\S]*?)\n\}/g)) out[m[1]] = m[2];
  return out;
}
const title = (body: string) =>
  /static let title: LocalizedStringResource = "([^"]+)"/.exec(body)?.[1];

describe('widget extension settings', () => {
  it('is added by the config plugin and signed for the same team as the app', () => {
    expect(app.plugins).toContain('@bacons/apple-targets');
    const team = /EXPO_APPLE_TEAM_ID: (\w+)/.exec(read('.github/workflows/release.yml'))?.[1];
    expect(app.ios.appleTeamId).toBe(team);
  });
  it('is a widget target under the app’s bundle id, for the same iOS versions', () => {
    expect(target).toMatchObject({ type: 'widget', name: 'SidekickWidgets' });
    expect(target.bundleIdentifier).toBe('.widgets');
    expect(target.deploymentTarget).toBe(app.ios.deploymentTarget);
    // No entitlements: nothing to switch on in the Apple developer account.
    expect(target.entitlements).toBeUndefined();
  });
  it('the plugin’s own native module is left out of the app', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.expo.autolinking.ios.exclude).toContain('@bacons/apple-targets');
  });
  it('CI and the release check the extension by the names used here', () => {
    expect(read('.github/workflows/ci.yml')).toContain(`PlugIns/${target.name}.appex`);
    expect(read('.github/workflows/ci.yml')).toContain(
      `${app.ios.bundleIdentifier}${target.bundleIdentifier}`,
    );
    expect(read('.github/workflows/release.yml')).toContain(`PlugIns/${target.name}.appex`);
  });
});

describe('widget links', () => {
  const urls = [...read('targets/widgets/Actions.swift').matchAll(/URL\(string: "([^"]+)"\)/g)].map(
    (m) => new URL(m[1]),
  );
  const entry = (u: URL) => parseEntry(Object.fromEntries(u.searchParams));
  it('are sidekick:// links that carry only an entry kind', () => {
    expect(urls).toHaveLength(3);
    for (const u of urls) {
      expect(u.protocol).toBe(`${app.scheme}:`);
      expect([...u.searchParams.keys()]).toEqual(['entry']);
    }
  });
  it('open the chat, the microphone and the camera', () => {
    expect(urls.map((u) => entry(u)?.kind ?? null)).toEqual([null, 'listen', 'look']);
  });
});

describe('Control Center intents', () => {
  const inApp = intents(read('app-intents/SidekickIntents.swift'));
  const inWidgets = intents(read('targets/widgets/Controls.swift'));
  it('each repeats an app intent that opens the app, with the same title', () => {
    expect(Object.keys(inWidgets).sort()).toEqual([
      'LookIntent',
      'OpenSidekickIntent',
      'VoiceQuestionIntent',
    ]);
    for (const [name, body] of Object.entries(inWidgets)) {
      expect(inApp[name]).toBeDefined();
      expect(title(body)).toBe(title(inApp[name]));
      expect(body).toContain('static let openAppWhenRun: Bool = true');
      expect(inApp[name]).toContain('static let openAppWhenRun: Bool = true');
    }
  });
  it('every control uses one of them and is marked for iOS 18', () => {
    const controls = read('targets/widgets/Controls.swift');
    const used = [...controls.matchAll(/ControlWidgetButton\(action: (\w+)\(\)\)/g)].map(
      (m) => m[1],
    );
    expect(used.sort()).toEqual(Object.keys(inWidgets).sort());
    expect(controls.match(/struct \w+: ControlWidget/g)).toHaveLength(
      controls.match(/@available\(iOSApplicationExtension 18\.0, \*\)/g)?.length ?? 0,
    );
  });
});
