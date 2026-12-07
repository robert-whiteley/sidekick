package dev.sidekick.engine.integrations

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters

/** Ends a timed Do Not Disturb ("until 8 tomorrow"): everything rings again (see PhoneControls.setDnd). */
class DndEndWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
  override fun doWork(): Result {
    PhoneControls.setDnd(applicationContext, false)
    return Result.success()
  }
}
