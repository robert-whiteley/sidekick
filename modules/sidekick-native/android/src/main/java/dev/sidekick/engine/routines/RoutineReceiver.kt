package dev.sidekick.engine.routines

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import dev.sidekick.engine.WarmWorker
import org.json.JSONObject

/** The routine alarm, re-arming it after a reboot or an app update, and the prompts' read after an update. */
class RoutineReceiver : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    when (intent.action) {
      Routines.ACTION_ALARM -> {
        Routines.start(ctx, JSONObject().put("type", "time").put("at", System.currentTimeMillis()))
        // The next one; JS also re-plans after it runs.
        Routines.arm(ctx)
      }
      Intent.ACTION_MY_PACKAGE_REPLACED -> {
        Routines.arm(ctx)
        // The new version's prompts are read in while the phone lies idle (WarmWorker).
        WarmWorker.plan(ctx)
      }
      Intent.ACTION_BOOT_COMPLETED,
      "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" -> Routines.arm(ctx)
    }
  }
}
