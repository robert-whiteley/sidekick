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
 * JS's own load then finds the model in ([LlmEngine.loadedAs], without waiting for any lock) and
 * reads the other prompts in itself, in the order it chooses (llm.ts warmUp).
 *
 * Right after the load the request sorter's prompt is read in here too ([StartPrompt], kept by the
 * JS at the run before): every request is sorted first, and that read takes ~30 s on a Pixel 5.
 * Left to the JS it started only once the JS's load call came back, and a question asked soon
 * after a cold start waited for all of it (vc21: "model loaded at start in 2999 ms", then
 * "[decide] … in 30675 ms"). A question asked during this read waits for it under the engine's
 * lock and then uses it ([LlmEngine.generate] takes the kept base); it is never read twice.
 *
 * The speech models load beside it on a thread of their own when the mic was used lately
 * ([SpeechAtStart]), so speech-to-text is ready with the mic and never waits for the chat model.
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
    // First of all: Listen's mic opens now when Listen was on, not after the JS has started
    // (EarlyListen); the speech models load on the mic's own thread and what is heard waits for them.
    EarlyListen.atStart(ctx)
    // Beside the chat model, not behind it: the mic must not wait for the chat model's ~3 s load
    // or the ~30 s the sorter's prompt takes after it (SpeechAtStart says when this loads at all).
    Thread({ SpeechAtStart.atStart(ctx) }, "sidekick-speech-start").apply { isDaemon = true }.start()
    Thread({
      val t0 = System.nanoTime()
      val llm = Engines.llm(ctx)
      val ok =
        runCatching { llm.ensureLoadedFromLastRun(ctx) }
          .onSuccess { if (it) Log.i(TAG, "model loaded at start in ${(System.nanoTime() - t0) / 1_000_000} ms") }
          .onFailure { Log.w(TAG, "early load failed", it) }
          .getOrDefault(false)
      if (ok) readSorterPrompt(ctx, llm, t0)
    }, "llm-early-load").apply { isDaemon = true }.start()
  }

  /** Reads the sorter's prompt in at once after the load (see the class comment). Never throws. */
  private fun readSorterPrompt(ctx: Context, llm: LlmEngine, t0: Long) {
    runCatching {
      val system = StartPrompt.load(StartPrompt.store(ctx), StartPrompt.stamp(ctx))
      if (system == null) {
        // First start after an install or update: the JS reads this version's prompt in after its
        // load. Until it has, the prompt of the version before sorts, where its read-in state is
        // still saved here (llm.ts sorterStandIn): loaded now, a second or two, so a question
        // asked at once is sorted at once.
        val before = StartPrompt.before(StartPrompt.store(ctx))
        if (before == null || !llm.hasSavedState(before)) {
          Log.i(TAG, "sorter prompt at start: none kept for this install; the JS reads it in")
          return
        }
        if (llm.keptState(before) != "none") return
        val start = System.nanoTime()
        val read = llm.prepare(before, side = true)
        Log.i(
          TAG,
          "sorter prompt at start: the one before the update (${before.length} chars) " +
            "${if (read) "loaded from its saved state" else "skipped (not loaded)"} in ${(System.nanoTime() - start) / 1_000_000} ms",
        )
        return
      }
      if (llm.keptState(system) != "none") return
      val start = System.nanoTime()
      Log.i(TAG, "sorter prompt at start: prefill start (${system.length} chars, +${(start - t0) / 1_000_000} ms)")
      val read = llm.prepare(system, side = true)
      val end = System.nanoTime()
      Log.i(
        TAG,
        "sorter prompt at start: prefill ${if (read) "done" else "skipped (not loaded)"} in " +
          "${(end - start) / 1_000_000} ms (+${(end - t0) / 1_000_000} ms)",
      )
    }.onFailure { Log.w(TAG, "sorter prompt at start: prefill failed", it) }
  }

  private const val TAG = "SidekickLlm"
}
