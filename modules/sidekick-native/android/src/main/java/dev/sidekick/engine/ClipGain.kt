package dev.sidekick.engine

import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * The interpreter's push-to-talk clips, raised to a normal speech level before speech-to-text
 * (SidekickNativeModule interpretHeard). The mic input has no automatic gain (the plain
 * speech-recognition source, best for transcripts), so a quiet voice or one across the table
 * arrives at -60..-75 dBFS. Parakeet's features take the log of the mel energies with a fixed
 * floor, and that low the floor eats the quieter sounds: on the laptop (sherpa-onnx 2.0.2,
 * Parakeet v3, its test clips at a -88 dBFS noise floor) a Spanish line at -65 dBFS lost its
 * first half and at -75 dBFS came out empty ("Didn't catch that"), a German one at -75 dBFS came
 * out as English; raised to [TARGET_DBFS] first, all three were heard. Louder clips are left
 * as they are, and the gain is capped, so a room with nobody talking isn't raised into noise
 * words. Pure logic, tested in ClipGainTest.
 */
object ClipGain {
  /** The level speech is raised to (the louder part of the clip). */
  const val TARGET_DBFS = -23.0
  /** At most this much gain: a near-silent clip stays near-silent. */
  const val MAX_GAIN_DB = 30.0
  /** Peaks stay under this (no clipping). */
  const val PEAK = 0.9f
  /** 30 ms frames at 16 kHz. */
  private const val FRAME = 480

  /**
   * The level of the speech in [audio] (dBFS): the RMS of its 30 ms frames at the 90th
   * percentile, so the silence before and after the words (push-to-talk) doesn't pull it down.
   */
  fun speechDbfs(audio: FloatArray): Double {
    if (audio.isEmpty()) return -120.0
    val frames = max(1, audio.size / FRAME)
    val rms = DoubleArray(frames)
    for (f in 0 until frames) {
      val from = f * FRAME
      val to = if (f == frames - 1) audio.size else from + FRAME
      var sum = 0.0
      for (i in from until to) sum += audio[i].toDouble() * audio[i]
      rms[f] = sqrt(sum / (to - from))
    }
    rms.sort()
    val loud = rms[min(frames - 1, (frames * 0.9).toInt())]
    return 20 * log10(loud + 1e-12)
  }

  /** The gain for [audio]: 1 for normal or loud speech, more for quiet speech, within the caps. */
  fun gain(audio: FloatArray): Float {
    if (audio.isEmpty()) return 1f
    val want = 10.0.pow((TARGET_DBFS - speechDbfs(audio)) / 20)
    var peak = 0f
    for (x in audio) peak = max(peak, abs(x))
    val g = min(min(want, 10.0.pow(MAX_GAIN_DB / 20)), if (peak > 0f) PEAK / peak.toDouble() else 1.0)
    return max(1.0, g).toFloat()
  }

  /** [audio] at speech level (a new array), or [audio] itself when it needs no gain. */
  fun apply(audio: FloatArray): FloatArray {
    val g = gain(audio)
    if (g <= 1.01f) return audio
    return FloatArray(audio.size) { audio[it] * g }
  }
}
