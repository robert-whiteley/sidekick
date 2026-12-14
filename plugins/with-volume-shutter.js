// The volume keys as the in-app camera's shutter (Android). The key event reaches the activity
// first, so MainActivity offers every key to dev.sidekick.engine.VolumeShutter, which takes a
// volume key only while the camera screen has switched it on and leaves it alone otherwise.
const { withMainActivity } = require('expo/config-plugins');

const MARK = 'dev.sidekick.engine.VolumeShutter';
const METHOD = `
  // Volume keys as the camera shutter (plugins/with-volume-shutter.js).
  override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean =
    ${MARK}.onKey(event.keyCode, event.action, event.repeatCount) || super.dispatchKeyEvent(event)
`;

/** MainActivity.kt with the key hook added (once) after the class line. */
function patchMainActivity(src) {
  if (src.includes(MARK)) return src;
  const m = /class MainActivity\s*:\s*[^{]*\{\n/.exec(src);
  if (!m) throw new Error('with-volume-shutter: no "class MainActivity ... {" in MainActivity.kt');
  const at = m.index + m[0].length;
  return src.slice(0, at) + METHOD + src.slice(at);
}

module.exports = function withVolumeShutter(config) {
  return withMainActivity(config, (c) => {
    if (c.modResults.language !== 'kt')
      throw new Error('with-volume-shutter: MainActivity is not Kotlin');
    c.modResults.contents = patchMainActivity(c.modResults.contents);
    return c;
  });
};
module.exports.patchMainActivity = patchMainActivity;
