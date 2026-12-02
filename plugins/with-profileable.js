// Release builds can be sampled with simpleperf / Android Studio's CPU profiler from a shell
// (adb), without a debuggable build: <profileable android:shell="true"/> in <application>.
// Play allows it; it opens nothing to other apps. Used to see where the main thread's time goes
// while the app sits idle in front.
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

/** Adds (or keeps) the shell-profileable element in the manifest's <application>. */
function addProfileable(androidManifest) {
  const app = AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  // Only one <profileable> is allowed: keep any other attributes already on it.
  const [first] = app.profileable || [];
  app.profileable = [{ ...first, $: { ...first?.$, 'android:shell': 'true' } }];
  return androidManifest;
}

module.exports = function withProfileable(config) {
  return withAndroidManifest(config, (c) => {
    c.modResults = addProfileable(c.modResults);
    return c;
  });
};
module.exports.addProfileable = addProfileable;
