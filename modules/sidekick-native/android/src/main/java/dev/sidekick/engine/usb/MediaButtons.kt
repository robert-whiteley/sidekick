package dev.sidekick.engine.usb

import android.content.Context
import android.content.Intent
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.view.KeyEvent
import dev.sidekick.engine.Voice

/**
 * Headphone / Bluetooth button → ask. While on (walk mode, or Listen with headphones), Sidekick
 * holds an active media session so a single press of the headset button reaches it; emits
 * "onMediaButton" {action: 'ask' | 'next' | 'previous'} and JS decides (ask, or stop a playing
 * answer). Long-press reaches Sidekick through the system assistant path when it is the default
 * assistant app (no session needed).
 *
 * Android sends media buttons to the app that most recently played audio with an active session,
 * so a music app played afterwards takes the button back until Sidekick speaks again.
 */
object MediaButtons {
  @Volatile var listener: ((String, Map<String, Any?>) -> Unit)? = null

  private var session: MediaSession? = null

  @Synchronized
  fun enable(ctx: Context, on: Boolean) {
    if (!on) {
      session?.run {
        isActive = false
        release()
      }
      session = null
      playing = false
      return
    }
    if (session != null) return
    val s = MediaSession(ctx.applicationContext, "Sidekick")
    s.setCallback(
      object : MediaSession.Callback() {
        override fun onMediaButtonEvent(intent: Intent): Boolean {
          val ev =
            if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT, KeyEvent::class.java)
            else @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_KEY_EVENT)
          if (ev == null || ev.action != KeyEvent.ACTION_UP || ev.isCanceled) return true
          val action = actionFor(ev.keyCode) ?: return false
          listener?.invoke("onMediaButton", mapOf("action" to action))
          return true
        }
      },
    )
    // Holding the session for the button is not playing: PAUSED until Sidekick actually speaks.
    playing = Voice.speaking()
    applyState(s)
    s.isActive = true
    session = s
  }

  private fun applyState(s: MediaSession) {
    s.setPlaybackState(
      PlaybackState.Builder()
        .setActions(PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
          PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS)
        .setState(stateFor(playing), PlaybackState.PLAYBACK_POSITION_UNKNOWN, speedFor(playing))
        .build(),
    )
  }

  /**
   * Keeps the session honest: PLAYING only while Sidekick's own voice is speaking, PAUSED the
   * rest of the time (answer ended, stopped, errored, or only forwarding keys to another app).
   */
  @Synchronized
  fun setPlaying(on: Boolean) {
    playing = on
    session?.let { applyState(it) }
  }

  @Volatile private var playing = false

  fun stateFor(playing: Boolean): Int = if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED

  fun speedFor(playing: Boolean): Float = if (playing) 1f else 0f

  fun actionFor(keyCode: Int): String? =
    when (keyCode) {
      KeyEvent.KEYCODE_HEADSETHOOK, KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_MEDIA_PLAY,
      KeyEvent.KEYCODE_MEDIA_PAUSE -> "ask"
      KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
      KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "previous"
      else -> null
    }

  val enabled: Boolean get() = session != null
}
