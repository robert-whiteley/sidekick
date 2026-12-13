package dev.sidekick.engine.screen

import android.annotation.SuppressLint
import android.app.Activity
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import dev.sidekick.engine.EntryLinks

/**
 * Quick Settings tile "Read my screen": reads the app under the shade, then opens Sidekick on the
 * Ask screen with that text attached (the same entry the assistant gesture uses). Without the
 * service (not built in, not switched on) it opens Sidekick, which says what to turn on.
 */
class ScreenTileService : TileService() {
  override fun onStartListening() {
    qsTile?.apply {
      state = Tile.STATE_INACTIVE
      updateTile()
    }
  }

  override fun onClick() {
    val ctx = applicationContext
    val go = {
      // The read is a few calls into the system: off the main thread, then open Sidekick.
      Thread {
        try {
          val grab = ScreenSupport.read(ctx)
          if (grab.optString("status") == ScreenBridge.STATUS_OK) {
            ctx.getSharedPreferences("sidekick", android.content.Context.MODE_PRIVATE)
              .edit().putString(dev.sidekick.engine.AssistSession.ASSIST_KEY, grab.toString()).apply()
          }
        } catch (e: Exception) {
          android.util.Log.w("SidekickScreen", "tile read failed", e)
        }
        android.os.Handler(android.os.Looper.getMainLooper()).post { open(EntryLinks.intent(ctx, EntryLinks.SCREEN)) }
      }.start()
    }
    if (isLocked) unlockAndRun { go() } else go()
  }

  @SuppressLint("StartActivityAndCollapseDeprecated")
  private fun open(intent: Intent) {
    if (Build.VERSION.SDK_INT >= 34) {
      startActivityAndCollapse(
        PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
      )
    } else {
      @Suppress("DEPRECATION")
      startActivityAndCollapse(intent)
    }
  }
}

/**
 * The widget's "Screen" button: a see-through screen that reads what is behind it, opens Sidekick
 * on the Ask screen and closes itself. A widget button can only start a screen or send a
 * broadcast; the screen keeps the app that was in front visible while it reads.
 */
class ScreenGrabActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val ctx = applicationContext
    Thread {
      try {
        ScreenSupport.readAndOpen(ctx)
      } catch (e: Exception) {
        android.util.Log.w("SidekickScreen", "widget read failed", e)
      }
      runOnUiThread { finish() }
    }.start()
  }
}
