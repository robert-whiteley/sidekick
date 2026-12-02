package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin

class ClipGainTest {
  /** [sec] of a 300 Hz tone with [amp] peak, after [quietSec] of silence. */
  private fun clip(amp: Float, sec: Double = 1.0, quietSec: Double = 0.0): FloatArray {
    val quiet = (quietSec * 16_000).toInt()
    val n = (sec * 16_000).toInt()
    return FloatArray(quiet + n) { i -> if (i < quiet) 0f else amp * sin(2 * PI * 300 * (i - quiet) / 16_000).toFloat() }
  }

  private fun peak(a: FloatArray) = a.maxOf { abs(it) }

  @Test
  fun quietSpeechIsRaisedToTheTarget() {
    val quiet = clip(0.004f) // RMS about -51 dBFS
    assertEquals(-51.0, ClipGain.speechDbfs(quiet), 0.5)
    assertEquals(ClipGain.TARGET_DBFS, ClipGain.speechDbfs(ClipGain.apply(quiet)), 0.5)
    // Quieter still: as much as the cap allows (30 dB).
    val quieter = clip(0.0005f) // about -69 dBFS
    assertEquals(-39.0, ClipGain.speechDbfs(ClipGain.apply(quieter)), 0.5)
  }

  @Test
  fun silenceAroundTheWordsDoesNotCountAsQuiet() {
    // Two seconds of nothing, then speech at a normal level: left as it is.
    val a = clip(0.1f, sec = 1.0, quietSec = 2.0)
    assertEquals(-23.0, ClipGain.speechDbfs(a), 0.5)
    assertSame(a, ClipGain.apply(a))
  }

  @Test
  fun normalAndLoudSpeechIsLeftAlone() {
    val normal = clip(0.1f)
    assertSame(normal, ClipGain.apply(normal))
    val loud = clip(0.9f)
    assertSame(loud, ClipGain.apply(loud))
  }

  @Test
  fun theGainIsCappedSoANearSilentRoomStaysQuiet() {
    val hiss = clip(0.00001f) // about -103 dBFS
    assertEquals(31.62f, ClipGain.gain(hiss), 0.01f) // 30 dB
    assertTrue(ClipGain.speechDbfs(ClipGain.apply(hiss)) < -70)
  }

  @Test
  fun peaksNeverClip() {
    // Quiet speech with one loud click: the click limits the gain.
    val a = clip(0.0005f)
    a[100] = 0.3f
    val out = ClipGain.apply(a)
    assertTrue(peak(out) <= ClipGain.PEAK + 1e-6f)
    assertEquals(3f, ClipGain.gain(a), 0.01f)
  }

  @Test
  fun emptyOrSilentClipsAreUntouched() {
    assertEquals(1f, ClipGain.gain(FloatArray(0)))
    val zeros = FloatArray(16_000)
    assertSame(zeros, ClipGain.apply(zeros))
  }
}
