package dev.sidekick.engine

import android.content.Context
import android.util.Log
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import dev.sidekick.engine.offline.HeadlessRunner

/**
 * After an app update, while the phone lies idle: runs the JS task "SidekickWarm"
 * (src/engine/warm-task.ts), which loads the chat model and reads this version's prompts in, so
 * their read-in states are saved before the app is next opened. The sorter's prompt changes with
 * most updates and takes about 50 s to read on a Pixel 5, which can't be cut short: read when the
 * app was next opened, the first question waited for it (22 Dec: the card at 58 s).
 *
 * A WorkManager job, not a service: the job's own time (up to 10 minutes) keeps the process
 * alive (HeadlessRunner). Only with the phone idle and the battery not low, so the model's
 * memory and a minute of the processor are never taken from something the person is doing. If
 * the app is opened first, the version before's prompt sorts meanwhile (llm.ts sorterStandIn) and
 * this job, when it runs, finds the work done or does what is left.
 */
class WarmWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
  override suspend fun doWork(): Result {
    val ok = runCatching { HeadlessRunner.run(applicationContext, TASK, "{}", TIMEOUT_MS) }.getOrDefault(false)
    if (!ok) Log.w(TAG, "prompts after the update: the task didn't finish")
    // Not retried: what is left is read in the open app after a quiet while.
    return Result.success()
  }

  companion object {
    private const val TAG = "SidekickLlm"
    private const val TASK = "SidekickWarm"
    private const val WORK = "sidekick-warm-after-update"
    private const val TIMEOUT_MS = 8 * 60_000L

    /** Plans the job once for this update (replacing one planned for an update before). Never throws. */
    fun plan(ctx: Context) {
      runCatching {
        val constraints = Constraints.Builder().setRequiresDeviceIdle(true).setRequiresBatteryNotLow(true).build()
        val req = OneTimeWorkRequestBuilder<WarmWorker>().setConstraints(constraints).build()
        WorkManager.getInstance(ctx).enqueueUniqueWork(WORK, ExistingWorkPolicy.REPLACE, req)
      }.onFailure { Log.w(TAG, "prompts after the update: not planned", it) }
    }
  }
}
