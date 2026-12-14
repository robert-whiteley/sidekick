package dev.sidekick.engine.screen

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * The always-visible sign that the service is on: an ongoing notification that says so and holds
 * a Pause button. Shown while the user has agreed, Android's switch is on and the service runs;
 * gone when any of those stops. Pausing stops all reading until the time is up or Resume.
 */
object ScreenIndicator {
  private const val CHANNEL = "screen_reading"
  private const val ID = 4711
  const val ACTION_PAUSE = "dev.sidekick.engine.screen.PAUSE"
  const val ACTION_RESUME = "dev.sidekick.engine.screen.RESUME"
  const val PAUSE_MS = 60 * 60_000L

  fun update(ctx: Context) {
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val on = ScreenBridge.reader != null && ScreenConfig.consent(ctx)
    if (!on) {
      nm.cancel(ID)
      return
    }
    if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
      nm.createNotificationChannel(
        NotificationChannel(CHANNEL, "Screen reading", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Shown while Sidekick can read the text on your screen"
          setShowBadge(false)
        },
      )
    }
    val paused = ScreenRules.paused(ScreenConfig.pausedUntil(ctx), System.currentTimeMillis())
    val action = if (paused) ACTION_RESUME else ACTION_PAUSE
    val pi =
      PendingIntent.getBroadcast(
        ctx,
        if (paused) 2 else 1,
        Intent(action).setPackage(ctx.packageName),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
      )
    val b = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(ctx, CHANNEL) else @Suppress("DEPRECATION") Notification.Builder(ctx)
    b.setSmallIcon(android.R.drawable.ic_menu_view)
      .setContentTitle(if (paused) "Sidekick screen reading is paused" else "Sidekick can read the screen when you ask")
      .setContentText(
        if (ScreenConfig.memory(ctx) && !paused) "Screen memory is on: text you see is kept on this phone." else "It never taps or types in other apps.",
      )
      .setOngoing(true)
      .addAction(Notification.Action.Builder(null, if (paused) "Resume" else "Pause for 1 hour", pi).build())
    nm.notify(ID, b.build())
  }
}

/** The indicator's Pause and Resume buttons. */
class ScreenControlReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    when (intent.action) {
      ScreenIndicator.ACTION_PAUSE -> ScreenConfig.pause(context, System.currentTimeMillis() + ScreenIndicator.PAUSE_MS)
      ScreenIndicator.ACTION_RESUME -> ScreenConfig.pause(context, 0L)
    }
  }
}
