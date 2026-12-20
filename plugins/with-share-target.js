// Share into Sidekick: text, links, images, documents, recordings, videos and other files from any app's share
// sheet open the chat with them (read by PhoneExtras.noteIntent; JS: src/engine/share-in.ts).
// Adds ACTION_SEND and ACTION_SEND_MULTIPLE intent filters to the main activity. Every build variant
// (store, debug, replay) gets the same ones: they are added to the generated main activity, and no
// variant's manifest or build type changes them (scripts/check-share-filters.mjs checks the built APK).
//
// Android's share sheet lists in its first row only the apps it ranks highest (by use), so an app
// installed fresh (a new dev or replay build) sits further down the list, and the person did not
// find it for a picture (Pixel 5, 14 and 20 Dec: Quick Share, Messages, Gmail, Photos and Drive in
// the row). The app also offers a sharing shortcut ("Ask Sidekick", Shortcuts.kt), which Android
// shows in the share sheet's direct-share row for the same types: the main activity names its
// share target here (res/xml/sidekick_share_targets.xml, written at prebuild for the app's own
// MainActivity class, the same class in every variant).
const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod, AndroidConfig } = require('expo/config-plugins');

const SEND = 'android.intent.action.SEND';
// A gallery or Files app sends several pictures (or one picked in a multi-select) with this one.
const SEND_MULTIPLE = 'android.intent.action.SEND_MULTIPLE';
const ACTIONS = [SEND, SEND_MULTIPLE];
// Text and links, pictures, documents, spreadsheets, recordings, videos and any other file
// (src/files reads what it can and says plainly what the rest is). */* catches apps that send a
// file with no type.
const TYPES = ['text/*', 'image/*', 'application/*', 'audio/*', 'video/*', '*/*'];

/** The category the "Ask Sidekick" sharing shortcut carries (Shortcuts.kt SHARE_CATEGORY). */
const SHARE_CATEGORY = 'dev.sidekick.engine.category.SHARE_TARGET';
/** The resource with the share target: res/xml/<name>.xml. */
const TARGETS_XML = 'sidekick_share_targets';
const SHORTCUTS_META = 'android.app.shortcuts';

/** The share target for [mainClass] (the app's MainActivity), for every type the filters take. */
function shareTargetsXml(mainClass) {
  const data = TYPES.map((t) => `    <data android:mimeType="${t}" />`).join('\n');
  return [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<!-- Written by plugins/with-share-target.js: the "Ask Sidekick" sharing shortcut (Shortcuts.kt). -->',
    '<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">',
    `  <share-target android:targetClass="${mainClass}">`,
    data,
    `    <category android:name="${SHARE_CATEGORY}" />`,
    '  </share-target>',
    '</shortcuts>',
    '',
  ].join('\n');
}

/** Points the main activity at the share target (once; any other shortcuts meta-data is kept). */
function addShortcutsMeta(activity) {
  const meta = (activity['meta-data'] || []).filter((m) => m.$['android:name'] !== SHORTCUTS_META);
  meta.push({
    $: { 'android:name': SHORTCUTS_META, 'android:resource': `@xml/${TARGETS_XML}` },
  });
  activity['meta-data'] = meta;
  return activity;
}

/** Replaces the main activity's share filters with one per action and type. */
function addShareFilters(activity) {
  const filters = (activity['intent-filter'] || []).filter(
    (f) => !(f.action || []).some((a) => ACTIONS.includes(a.$['android:name'])),
  );
  for (const action of ACTIONS) {
    for (const type of TYPES) {
      filters.push({
        action: [{ $: { 'android:name': action } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': type } }],
      });
    }
  }
  activity['intent-filter'] = filters;
  return activity;
}

module.exports = function withShareTarget(config) {
  const withFilters = withAndroidManifest(config, (c) => {
    const main = AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults);
    addShareFilters(main);
    addShortcutsMeta(main);
    return c;
  });
  return withDangerousMod(withFilters, [
    'android',
    async (c) => {
      const pkg = c.android && c.android.package;
      if (!pkg) throw new Error('with-share-target: android.package is needed');
      const dir = path.join(c.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        path.join(dir, `${TARGETS_XML}.xml`),
        shareTargetsXml(`${pkg}.MainActivity`),
      );
      return c;
    },
  ]);
};
module.exports.addShareFilters = addShareFilters;
module.exports.addShortcutsMeta = addShortcutsMeta;
module.exports.shareTargetsXml = shareTargetsXml;
module.exports.SHARE_CATEGORY = SHARE_CATEGORY;
module.exports.ACTIONS = ACTIONS;
module.exports.TYPES = TYPES;
