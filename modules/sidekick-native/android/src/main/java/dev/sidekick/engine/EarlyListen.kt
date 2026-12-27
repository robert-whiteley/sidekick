package dev.sidekick.engine

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Listen's microphone opens with the app's screen, not after the JS has started: the JS asked for
 * it 4-5 s after launch on a Pixel 5, and a wake word plus question said 2 s after the launch was
 * never heard (7 Dec, fix-listen2-wake-prefill step 2). When Listen was on at the last run, the
 * listening service starts from the screen's creation (EarlyLoad), from the settings saved
 * natively (ListenPrefs). The mic loop already keeps what it hears while the speech models load
 * (MicLoop.loadEngine) and listens to it first; what it then finds (a wake word, a question) is
 * held here until the JS has its listeners in, then handed over in order ([EventHold]).
 *
 * Only for Listen that was on, with the microphone allowed and the speech models downloaded;
 * otherwise nothing starts (the JS turns it on as before). Owner's rule: input is accepted at
 * once while models load.
 */
object EarlyListen {
  /** Whether the service starts with the screen: Listen was on, the mic is allowed, the models are in. */
  fun wanted(listenWasOn: Boolean, micAllowed: Boolean, modelsMissing: Boolean, running: Boolean): Boolean =
    listenWasOn && micAllowed && !modelsMissing && !running

  /** The app's screen is opening (EarlyLoad.start). Never throws. */
  fun atStart(ctx: Context) {
    runCatching {
      val app = ctx.applicationContext
      val go =
        wanted(
          listenWasOn = ListenService.wanted(app),
          micAllowed = ContextCompat.checkSelfPermission(app, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED,
          modelsMissing = SpeechPaths(Speech.modelsDir(app)).missing().isNotEmpty(),
          running = MicLoop.busy,
        )
      if (!go) {
        Log.i(TAG, "listen at start: not from the native side (Listen off, no mic permission, models missing or already on)")
        return
      }
      ListenPrefs.load(app)
      MicLoop.held.arm(System.currentTimeMillis())
      ListenService.startListening(app)
      Log.i(TAG, "listen at start: mic opened by the app's screen, before the JS runs")
    }.onFailure { Log.w(TAG, "listen at start: failed", it) }
  }

  private const val TAG = "SidekickListen"
}

/**
 * What the mic loop found before the JS had its listeners in (wake, question, transcript...). It is
 * held in order and handed over at [release]; the live words ([PARTIAL]) are dropped, being old
 * by then. Nothing is held unless [arm]ed (the early start), and what waited longer than
 * [MAX_AGE_MS] is not handed over (a JS that never came up would otherwise answer a minute-old ask).
 */
class EventHold {
  class Held(val name: String, val body: Map<String, Any?>, val atMs: Long)

  private val queue = ArrayDeque<Held>()
  private var armed = false

  @Synchronized fun arm(nowMs: Long) {
    armed = true
    armedAt = nowMs
    lost = 0
    queue.clear()
  }

  private var armedAt = 0L

  /** Events dropped since [arm] (too many, or too old when handed over), for the log. */
  var lost = 0
    private set

  /** True when the event was taken (held or dropped); the caller then does not deliver it. */
  @Synchronized
  fun take(name: String, body: Map<String, Any?>, nowMs: Long): Boolean {
    if (!armed) return false
    // A JS that never came up: give up holding, as before the early start.
    if (nowMs - armedAt > MAX_AGE_MS * 4) {
      armed = false
      queue.clear()
      return false
    }
    if (name == PARTIAL) return true
    if (queue.size >= MAX_HELD) {
      queue.removeFirst()
      lost++
    }
    queue.addLast(Held(name, body, nowMs))
    return true
  }

  /** The JS has its listeners in: what is held and still fresh, in order. Holds nothing after. */
  @Synchronized
  fun release(nowMs: Long): List<Held> {
    armed = false
    val out = queue.filter { nowMs - it.atMs <= MAX_AGE_MS }
    lost += queue.size - out.size
    queue.clear()
    return out
  }

  @Synchronized fun holding(): Boolean = armed

  companion object {
    const val MAX_HELD = 64
    const val MAX_AGE_MS = 60_000L
    const val PARTIAL = "onPartialTranscript"
  }
}
