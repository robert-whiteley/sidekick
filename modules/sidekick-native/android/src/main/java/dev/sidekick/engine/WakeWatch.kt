package dev.sidekick.engine

import kotlin.math.log10

/**
 * What the microphone gave between the wake word and the end of its question's window, for one log
 * line per wake word (pure logic, mic thread; levels, times and counts only, never words).
 *
 * Phone, 27 Dec: `wake word heard`, then nothing until the window closed, four times. The log could
 * not say whether the mic thread fell behind, the audio went silent, the loop skipped it, or
 * neither speech check took it for speech. Each of those is a number here:
 * audio read (against the time gone by), exact zeros, not listened to (and why), the loudest chunk
 * after the wake word against the loudest around it, the speech check's highest score, how long the
 * voice detector was in speech, and the lines it made.
 */
class WakeWatch(private val chunkMs: Int = BargeIn.CHUNK_MS) {
  /** Loudness of the last [BEFORE_MS] of chunks, for the wake word's own level. */
  private val recent = FloatArray(BEFORE_MS / chunkMs)
  private var recentAt = 0

  /** A wake word's window is being watched. */
  var on = false
    private set
  private var startedMs = 0L
  private var wakeRms = 0f
  private var loudest = 0f
  private var highestP = -1f
  private var readMs = 0
  private var zeroMs = 0
  private var skippedMs = 0
  private var skippedWhy = ""
  private var speechMs = 0
  private var lines = 0

  /** Every chunk read: its loudness (RMS) and the speech check's score (-1: not checked). */
  fun chunk(rms: Float, speechP: Float) {
    recent[recentAt] = rms
    recentAt = (recentAt + 1) % recent.size
    if (!on) return
    readMs += chunkMs
    if (rms == 0f) zeroMs += chunkMs
    loudest = maxOf(loudest, rms)
    highestP = maxOf(highestP, speechP)
  }

  /** The chunk just read is not listened to, because of [why] (a fixed label). */
  fun skipped(why: String) {
    if (!on) return
    skippedMs += chunkMs
    skippedWhy = why
  }

  /** The voice detector was fed the chunk; [inSpeech]: it is in speech now. */
  fun detector(inSpeech: Boolean) {
    if (on && inSpeech) speechMs += chunkMs
  }

  /** A line was cut. */
  fun line() {
    if (on) lines++
  }

  /** The wake word was heard at [nowMs]. */
  fun wake(nowMs: Long) {
    on = true
    startedMs = nowMs
    wakeRms = recent.max()
    loudest = 0f
    highestP = -1f
    readMs = 0
    zeroMs = 0
    skippedMs = 0
    skippedWhy = ""
    speechMs = 0
    lines = 0
  }

  /** The window is over at [nowMs]: what to log, or null when none was watched. */
  fun end(nowMs: Long): String? {
    if (!on) return null
    on = false
    val skipped = if (skippedMs > 0) "$skippedMs ms not listened to ($skippedWhy)" else "all listened to"
    val score = if (highestP < 0f) "not run" else "%.2f".format(highestP)
    return "after the wake word: $readMs ms of audio in ${nowMs - startedMs} ms, $zeroMs ms of it zeros, $skipped; " +
      "loudest ${dbfs(loudest)} dBFS (wake word ${dbfs(wakeRms)}); speech check's highest $score; " +
      "detector in speech $speechMs ms; $lines line(s)"
  }

  companion object {
    /** The spotter fires at most about this long after the wake word began. */
    const val BEFORE_MS = 2000

    fun dbfs(rms: Float): Int = (20 * log10(rms + 1e-6f)).toInt()
  }
}
