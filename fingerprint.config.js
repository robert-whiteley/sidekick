// Swift that is compiled into the iPhone app from outside modules/: the App Intents and the widget
// extension. Expo's fingerprint does not look there by itself, so without this a change to a
// widget would go out as a JavaScript update and never reach a phone (scripts/ship-kind.mjs).
/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  extraSources: [
    { type: 'dir', filePath: 'app-intents', reasons: ['App Intents (app target)'] },
    { type: 'dir', filePath: 'targets', reasons: ['widget extension'] },
    {
      type: 'dir',
      filePath: 'third_party/litertlm/maven',
      reasons: ['patched LiteRT-LM (Android)'],
    },
  ],
};
