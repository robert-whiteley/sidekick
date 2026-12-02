package dev.sidekick.engine

import android.app.Activity
import android.content.Context
import android.os.Bundle
import android.util.Log
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Starts loading the chat model as soon as the app's screen is created, the way it last loaded
 * ([ensureLoadedFromLastRun]), before the JS has started: on a cold start the JS asked for it
 * about 4–5 s after launch (Pixel 5, vc17), and a question sent at once waited for the load. The
 * JS's own load then finds the model in ([LlmEngine.load] keeps a model loaded the same way) and
 * reads the prompts in itself, in the order it chooses (llm.ts warmUp): nothing is read in here.
 *
 * Only when the app's screen opens (not for the listening service, the keyboard or a widget),
 * once per process, and only on a phone that has loaded the model before (the first run measures
 * each chip from the JS instead). Found by Expo's autolinking by its name (…Package).
 */
class EarlyLoadPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context): List<ReactActivityLifecycleListener> =
    listOf(
      object : ReactActivityLifecycleListener {
        override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
          EarlyLoad.start(activity.applicationContext)
        }
      }
    )
}

object EarlyLoad {
  private val started = AtomicBoolean(false)

  fun start(ctx: Context) {
    if (!started.compareAndSet(false, true)) return
    Thread({
      val t0 = System.nanoTime()
      runCatching { Engines.llm(ctx).ensureLoadedFromLastRun(ctx) }
        .onSuccess { if (it) Log.i(TAG, "model loaded at start in ${(System.nanoTime() - t0) / 1_000_000} ms") }
        .onFailure { Log.w(TAG, "early load failed", it) }
    }, "llm-early-load").apply { isDaemon = true }.start()
  }

  private const val TAG = "SidekickLlm"
}
