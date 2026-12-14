package dev.sidekick.engine.integrations

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** Ends a timed ringer change ("mute the ringer until noon"): the ringer goes back as it was (see PhoneControls.setRinger). */
class RingerEndWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
  override fun doWork(): Result {
    PhoneControls.setRinger(applicationContext, inputData.getString("mode") ?: "ring")
    return Result.success()
  }
}
