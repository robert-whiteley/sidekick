package dev.sidekick.engine

import kotlin.math.sqrt

/**
 * Cuts the sound the phone is playing (PlaybackCapture.kt) into pieces to turn into text: a piece
 * ends at a pause, or after [MAX_SEC] at its quietest moment near the end (speech over music has
 * no pauses). Captured playback is the apps' own digital sound, so nothing playing is exact
 * silence and a level gate is enough here; whether a piece has speech in it at all is the voice
 * detector's call afterwards (InterpretAsr.hear). Pure; tested in PlaybackCutTest.
 */
class PlaybackCut(private val sampleRate: Int = 16_000) {
  private val frame = sampleRate * FRAME_MS / 1000
  private var buf = FloatArray(0)
  private val levels = ArrayList<Float>()
  private var pending = FloatArray(0)
  private var heard = false
  private var quietFrames = 0

  /** Takes captured samples; returns the pieces that ended with them (often none). */
  fun accept(samples: FloatArray): List<FloatArray> {
    val out = ArrayList<FloatArray>()
    pending += samples
    var i = 0
    while (i + frame <= pending.size) {
      val f = pending.copyOfRange(i, i + frame)
      i += frame
      val level = rms(f)
      val loud = level >= QUIET
      if (!heard && !loud) continue // nothing playing: not kept
      buf += f
      levels.add(level)
      if (loud) {
        heard = true
        quietFrames = 0
      } else quietFrames++
      if (quietFrames * FRAME_MS >= PAUSE_MS) {
        take(levels.size - quietFrames)?.let(out::add)
        reset()
      } else if (levels.size * FRAME_MS >= MAX_SEC * 1000) {
        // No pause: cut at the quietest frame of the last two seconds, the rest carries on.
        val from = levels.size - 2000 / FRAME_MS
        var at = from
        for (k in from until levels.size) if (levels[k] < levels[at]) at = k
        take(at)?.let(out::add)
        buf = buf.copyOfRange(at * frame, buf.size)
        val rest = ArrayList(levels.subList(at, levels.size))
        levels.clear()
        levels.addAll(rest)
      }
    }
    pending = pending.copyOfRange(i, pending.size)
    return out
  }

  /** What is left when the capture stops (null if too short to be a word). */
  fun flush(): FloatArray? {
    val piece = take(levels.size - quietFrames)
    reset()
    pending = FloatArray(0)
    return piece
  }

  private fun take(frames: Int): FloatArray? =
    if (frames * FRAME_MS < MIN_MS) null else buf.copyOfRange(0, frames * frame)

  private fun reset() {
    buf = FloatArray(0)
    levels.clear()
    heard = false
    quietFrames = 0
  }

  companion object {
    const val FRAME_MS = 20
    /** A pause this long ends a piece. */
    const val PAUSE_MS = 500
    /** Shorter than this is not a word. */
    const val MIN_MS = 400
    /** A piece is cut by then even without a pause, so subtitles keep up. */
    const val MAX_SEC = 8
    /** RMS below this is nothing playing (about -50 dBFS). */
    const val QUIET = 0.003f

    fun rms(f: FloatArray): Float {
      if (f.isEmpty()) return 0f
      var s = 0.0
      for (x in f) s += x * x
      return sqrt(s / f.size).toFloat()
    }

    /** How many pieces may wait for speech-to-text; older ones are dropped so text stays live. */
    const val MAX_WAITING = 2
  }
}
