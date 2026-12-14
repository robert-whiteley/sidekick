package dev.sidekick.engine

import android.app.Activity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.Window
import com.facebook.react.views.modal.ReactModalHostView

/**
 * The volume keys as the in-app camera's shutter. MainActivity (patched by
 * plugins/with-volume-shutter.js) offers every key event to [onKey] first. While the camera
 * screen has switched this on ([enable], from JS, and off again when it closes) a volume key
 * press is taken: it emits "onVolumeShutter" once and the system never changes the volume.
 * While it is off nothing is taken, so the volume keys behave as everywhere else.
 *
 * A screen shown in a Modal is a dialog: a window of its own above the activity, whose key events
 * never reach MainActivity (the in-app camera is one: on the Pixel 5, 14 Dec, the volume keys
 * changed the volume with the camera open). [takeKeysOf] offers those windows' keys to [onKey] too.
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

  /**
   * Offers the keys of every Modal window of [activity] to [onKey] as well. The camera's Modal may
   * still be opening when the camera screen switches this on, so it looks again for a few seconds
   * until one is showing. A window is wrapped once; the wrapper passes every key on while this is
   * off, so it can stay.
   */
  fun takeKeysOf(activity: Activity, triesLeft: Int = 30) {
    val root = activity.window?.decorView ?: return
    root.post {
      val windows = modalWindows(root)
      windows.forEach(::wrap)
      if (windows.isEmpty() && on && triesLeft > 0) {
        root.postDelayed({ takeKeysOf(activity, triesLeft - 1) }, 100)
      }
    }
  }

  private fun modalWindows(v: View): List<Window> =
    when (v) {
      is ReactModalHostView -> listOfNotNull(v.dialog?.takeIf { it.isShowing }?.window)
      is ViewGroup -> (0 until v.childCount).flatMap { modalWindows(v.getChildAt(it)) }
      else -> emptyList()
    }

  private fun wrap(window: Window) {
    val inner = window.callback ?: return
    if (inner is TakesVolumeKeys) return
    window.callback = TakesVolumeKeys(inner)
  }

  /** A window's own key handling, with the volume keys offered to [onKey] first. */
  class TakesVolumeKeys(private val inner: Window.Callback) : Window.Callback by inner {
    override fun dispatchKeyEvent(event: KeyEvent): Boolean =
      takeOrPass(event.keyCode, event.action, event.repeatCount) { inner.dispatchKeyEvent(event) }
  }

  /** [onKey] first; a key it does not take goes to [passOn] (the window's own handling). */
  fun takeOrPass(keyCode: Int, action: Int, repeatCount: Int, passOn: () -> Boolean): Boolean =
    onKey(keyCode, action, repeatCount) || passOn()
}
