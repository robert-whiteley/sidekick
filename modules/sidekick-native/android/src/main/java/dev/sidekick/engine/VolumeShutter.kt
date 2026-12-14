package dev.sidekick.engine

import android.view.KeyEvent

/**
 * The volume keys as the in-app camera's shutter. MainActivity (patched by
 * plugins/with-volume-shutter.js) offers every key event to [onKey] first. While the camera
 * screen has switched this on ([enable], from JS, and off again when it closes) a volume key
 * press is taken: it emits "onVolumeShutter" once and the system never changes the volume.
 * While it is off nothing is taken, so the volume keys behave as everywhere else.
 */
object VolumeShutter {
  @Volatile var listener: ((String, Map<String, Any?>) -> Unit)? = null
  @Volatile var on = false

  fun enable(value: Boolean) {
    on = value
  }

  /** Whether this key event is a press of a volume key that the camera takes (pure: tested). */
  fun takes(on: Boolean, keyCode: Int): Boolean =
    on && (keyCode == KeyEvent.KEYCODE_VOLUME_UP || keyCode == KeyEvent.KEYCODE_VOLUME_DOWN)

  /** Whether a key event is the first of a press (a held key repeats; one press is one shot). */
  fun fires(action: Int, repeatCount: Int): Boolean =
    action == KeyEvent.ACTION_DOWN && repeatCount == 0

  /** True when the key was taken (the activity must not pass it on). */
  fun onKey(keyCode: Int, action: Int, repeatCount: Int): Boolean {
    if (!takes(on, keyCode)) return false
    if (fires(action, repeatCount)) listener?.invoke("onVolumeShutter", emptyMap())
    return true
  }
}
