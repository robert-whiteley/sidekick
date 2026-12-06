// The iPhone widget extension (WidgetKit): home-screen and lock-screen widgets and the Control
// Center controls that open Sidekick. @bacons/apple-targets adds it to the Xcode project at
// prebuild and tells EAS about it, so EAS signs it (bundle id app.ondevice.sidekick.widgets).
// It holds no data and needs no entitlements: every widget is a button into the app.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  name: 'SidekickWidgets',
  displayName: 'Sidekick',
  bundleIdentifier: '.widgets',
  // The app's own (app.json ios.deploymentTarget). Controls need iOS 18 and are marked so.
  deploymentTarget: '16.4',
  frameworks: ['SwiftUI', 'WidgetKit', 'AppIntents'],
};
