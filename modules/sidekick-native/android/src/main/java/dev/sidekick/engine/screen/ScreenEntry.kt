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
 * Quick Settings tile "Read my screen": closes the shade onto the see-through reader below (which
 * reads the app that was under it), then opens Sidekick on the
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
    // The shade covers the app, and Android then lists only the shade's own window: so the read is
    // done by the see-through screen below, which starts as the shade closes and sees the app.
    val intent = Intent(applicationContext, ScreenGrabActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    if (isLocked) unlockAndRun { open(intent) } else open(intent)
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
        // Let the Quick Settings shade finish closing, so the app under it is a visible window.
        Thread.sleep(700)
        ScreenSupport.readAndOpen(ctx)
      } catch (e: Exception) {
        android.util.Log.w("SidekickScreen", "widget read failed", e)
      }
      runOnUiThread { finish() }
    }.start()
  }
}
