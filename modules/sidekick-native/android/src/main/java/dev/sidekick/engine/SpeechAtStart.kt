package dev.sidekick.engine

import android.content.Context
import android.util.Log
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Speech-to-text ready when the mic is: the speech models never wait for the chat model.
 *
 * Two moments load them, each on a thread of its own:
 *  - the app's screen opening ([atStart], from EarlyLoad, beside the chat model's load and not
 *    behind it), when the mic was used in the last two weeks: the first words of a start then
 *    appear as they are said. Before, the models began to load only at the first press, on the
 *    thread that works the live words out, about a second into the speech, and those words came
 *    seconds late (speech-to-text is a 632 MB file read into memory);
 *  - a mic press ([onMicPressed]) that finds them not loaded (the mic not used lately, or the
 *    press came first): the load starts at the press, not at the first live words.
 *
 * Nothing is kept alive for it. An owner who never talks to Sidekick loads nothing at the start;
 * a small phone, or one short of memory, loads only at the press; and speech-to-text loaded here
 * is let go like any other after a few quiet minutes or when memory is short (MemoryWatch,
 * SpeechEngine.ASR_IDLE_MS). A load under way is shared: [SpeechEngine.get] is one at a time, so
 * a press during the start's load waits for that one and never loads twice. The microphone
 * itself needs none of this: it records from the press on, and nothing said is lost.
 *
 * The rule is pure ([wanted]); tested in SpeechAtStartTest.
 */
object SpeechAtStart {
  const val USED_KEY = "mic.usedAt.v1"
  /** The mic counts as in use for this long after a press. */
  const val RECENT_MS = 14L * 24 * 60 * 60 * 1000
  /** A press is written down at most this often. */
  const val NOTE_EVERY_MS = 60L * 60 * 1000

  /** Why the start loads the speech models, or doesn't (the log's words). */
  enum class Start(val why: String) {
    LOAD("loading"),
    LOADED("already loaded"),
    MISSING("not downloaded"),
    SMALL("not on a small phone or while memory is low; they load at the first mic press"),
    UNUSED("the mic was not used lately; they load at the first mic press"),
  }

  /**
   * What the start does. [lastUsedMs]: the last mic press written down (0: never). [alone]: this
   * phone holds one big model at a time now (Residency: under 6 GB, or Android says memory is low).
   */
  fun wanted(lastUsedMs: Long, nowMs: Long, alone: Boolean, missing: Boolean, loaded: Boolean): Start =
    when {
      loaded -> Start.LOADED
      missing -> Start.MISSING
      alone -> Start.SMALL
      lastUsedMs <= 0 || nowMs - lastUsedMs > RECENT_MS -> Start.UNUSED
      else -> Start.LOAD
    }

  /** Whether a press at [nowMs] is written down (the last one written: [lastUsedMs]). */
  fun noteDue(lastUsedMs: Long, nowMs: Long): Boolean = lastUsedMs <= 0 || nowMs - lastUsedMs >= NOTE_EVERY_MS || nowMs < lastUsedMs

  private val loading = AtomicBoolean(false)

  private fun prefs(ctx: Context) = ctx.getSharedPreferences("sidekick", Context.MODE_PRIVATE)

  /** The app's screen is opening: loads the speech models now if [wanted] says so. Never throws. */
  fun atStart(ctx: Context) {
    val t0 = System.nanoTime()
    runCatching {
      val app = ctx.applicationContext
      val start =
        wanted(
          lastUsedMs = prefs(app).getLong(USED_KEY, 0),
          nowMs = System.currentTimeMillis(),
          alone = Embedder.mustBeAlone(app),
          missing = SpeechPaths(Speech.modelsDir(app)).missing().isNotEmpty(),
          loaded = SpeechEngine.loaded() != null,
        )
      if (start != Start.LOAD) {
        Log.i(TAG, "speech models at start: ${start.why}")
        return
      }
      // Let go again after a few quiet minutes, also when nothing else has started the watch yet.
      MemoryWatch.install(app)
      load(app, "at start", t0)
    }.onFailure { Log.w(TAG, "speech models at start: failed", it) }
  }

  /** The mic was pressed: the press is noted, and the speech models load now if they are not in. */
  fun onMicPressed(ctx: Context) {
    runCatching {
      val app = ctx.applicationContext
      val now = System.currentTimeMillis()
      val p = prefs(app)
      if (noteDue(p.getLong(USED_KEY, 0), now)) p.edit().putLong(USED_KEY, now).apply()
      if (SpeechEngine.loaded() == null) load(app, "at the mic press", System.nanoTime())
    }.onFailure { Log.w(TAG, "speech models at the mic press: failed", it) }
  }

  /** Loads the models on a thread of its own; one load at a time (a second ask does nothing). */
  private fun load(app: Context, whenWords: String, t0: Long) {
    if (!loading.compareAndSet(false, true)) return
    Thread({
      try {
        if (SpeechEngine.loaded() == null) {
          Speech.engine(app, MicLoop.wakeKeywords)
          Log.i(TAG, "speech models $whenWords: loaded in ${(System.nanoTime() - t0) / 1_000_000} ms")
        }
      } catch (t: Throwable) {
        // The use that follows loads them again and reports the failure (a model not downloaded).
        Log.w(TAG, "speech models $whenWords: not loaded: ${t.message}")
      } finally {
        loading.set(false)
      }
    }, "sidekick-speech-warm").apply { isDaemon = true }.start()
  }

  private const val TAG = "SidekickSpeech"
}
