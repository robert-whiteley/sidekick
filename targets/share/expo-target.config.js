// Share to Sidekick on the iPhone: Share sheet → Sidekick. A share extension (@bacons/apple-targets
// adds it to the Xcode project at prebuild and tells EAS about it, so EAS signs it, bundle id
// app.ondevice.sidekick.share). It runs no model and no JavaScript: it copies what was shared
// (text, a link, a picture, a file) into the App Group folder the app also reads; the next time
// Sidekick opens it puts the share in the composer, never sends it by itself
// (modules/sidekick-native/ios/ShareInbox.swift, src/engine/share-in.ts). iOS lets a share
// extension talk to its app only through that shared folder: it can't open Sidekick for you.
/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'share',
  name: 'SidekickShare',
  displayName: 'Sidekick',
  bundleIdentifier: '.share',
  // The app's own (app.json ios.deploymentTarget).
  deploymentTarget: '16.4',
  frameworks: ['UniformTypeIdentifiers'],
  // The same group as the app's (app.json ios.entitlements).
  entitlements: {
    'com.apple.security.application-groups': ['group.app.ondevice.sidekick'],
  },
};
