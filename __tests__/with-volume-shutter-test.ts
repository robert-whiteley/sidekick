import { readFileSync } from 'fs';
import { join } from 'path';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { patchMainActivity } = require('../plugins/with-volume-shutter');

const TEMPLATE = `package dev.sidekick

import expo.modules.ReactActivityDelegateWrapper

class MainActivity : ReactActivity() {
  override fun getMainComponentName(): String = "main"
}
`;

describe('with-volume-shutter plugin', () => {
  it('adds the key hook inside MainActivity', () => {
    const out = patchMainActivity(TEMPLATE);
    expect(out).toContain('override fun dispatchKeyEvent');
    expect(out.indexOf('dispatchKeyEvent')).toBeGreaterThan(out.indexOf('class MainActivity'));
    expect(out).toContain('super.dispatchKeyEvent(event)');
  });

  it('is idempotent', () => {
    const once = patchMainActivity(TEMPLATE);
    expect(patchMainActivity(once)).toBe(once);
  });

  it('fails loudly when there is no MainActivity class', () => {
    expect(() => patchMainActivity('class Other {\n}\n')).toThrow(/MainActivity/);
  });

  it('is listed in app.json', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8'));
    expect(app.expo.plugins).toContain('./plugins/with-volume-shutter');
  });
});
