// Share into Sidekick: text, links, images, documents, recordings, videos and other files from any app's share
// sheet open the chat with them (read by PhoneExtras.noteIntent; JS: src/engine/share-in.ts).
// Adds ACTION_SEND and ACTION_SEND_MULTIPLE intent filters to the main activity. Every build variant
// (store, debug, replay) gets the same ones: they are added to the generated main activity, and no
// variant's manifest or build type changes them (scripts/check-share-filters.mjs checks the built APK).
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

const SEND = 'android.intent.action.SEND';
// A gallery or Files app sends several pictures (or one picked in a multi-select) with this one.
const SEND_MULTIPLE = 'android.intent.action.SEND_MULTIPLE';
const ACTIONS = [SEND, SEND_MULTIPLE];
// Text and links, pictures, documents, spreadsheets, recordings, videos and any other file
// (src/files reads what it can and says plainly what the rest is). */* catches apps that send a
// file with no type.
const TYPES = ['text/*', 'image/*', 'application/*', 'audio/*', 'video/*', '*/*'];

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
  return withAndroidManifest(config, (c) => {
    addShareFilters(AndroidConfig.Manifest.getMainActivityOrThrow(c.modResults));
    return c;
  });
};
module.exports.addShareFilters = addShareFilters;
module.exports.ACTIONS = ACTIONS;
module.exports.TYPES = TYPES;
