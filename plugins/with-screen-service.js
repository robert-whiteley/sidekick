// The "Read the screen text" accessibility service (modules/sidekick-native/.../screen/,
// docs/decisions/0015-screen-text-service.md), added to the app manifest ONLY when the build flag
// SIDEKICK_A11Y=1 is set. Without it (every store build: release.yml, eas production) the manifest
// has no accessibility service at all, so Play never sees one until the owner has filed the Play
// Console Accessibility API declaration and turned the flag on (docs/RELEASE.md "Accessibility
// service flag"). __tests__/screen-build-flag-test.ts checks both sides.
const { withAndroidManifest } = require('expo/config-plugins');

const SERVICE = 'dev.sidekick.engine.screen.SidekickScreenService';
const ACTION = 'android.accessibilityservice.AccessibilityService';

/**
 * The build flag: exactly "1" turns the service on. Anything else (unset, "0", "true") is off.
 * SIDEKICK_FORMS=1 (the Play form build, docs/RELEASE.md) implies it.
 */
const flagOn = (env = process.env) => env.SIDEKICK_A11Y === '1' || env.SIDEKICK_FORMS === '1';

/** Adds the service to the manifest object when [on], and removes it when not. Returns the manifest. */
function applyScreenService(manifest, on) {
  const app = manifest.manifest.application[0];
  const others = (app.service || []).filter((s) => s.$['android:name'] !== SERVICE);
  if (on) {
    others.push({
      $: {
        'android:name': SERVICE,
        'android:exported': 'true',
        'android:label': 'Sidekick',
        'android:permission': 'android.permission.BIND_ACCESSIBILITY_SERVICE',
      },
      'intent-filter': [{ action: [{ $: { 'android:name': ACTION } }] }],
      // No isAccessibilityTool, anywhere: Sidekick is a general assistant, not an accessibility tool.
      'meta-data': [
        {
          $: {
            'android:name': 'android.accessibilityservice',
            'android:resource': '@xml/sidekick_screen_service',
          },
        },
      ],
    });
  }
  app.service = others;
  return manifest;
}

module.exports = function withScreenService(config) {
  return withAndroidManifest(config, (c) => {
    c.modResults = applyScreenService(c.modResults, flagOn());
    return c;
  });
};
module.exports.applyScreenService = applyScreenService;
module.exports.flagOn = flagOn;
module.exports.SERVICE = SERVICE;
