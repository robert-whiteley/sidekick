package dev.sidekick.engine

import kotlin.math.PI
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaybackCutTest {
  private val rate = 16_000

  private fun tone(ms: Int, amp: Float = 0.2f) = FloatArray(rate * ms / 1000) { (amp * sin(2 * PI * 220 * it / rate)).toFloat() }

  private fun silence(ms: Int) = FloatArray(rate * ms / 1000)

  @Test
  fun `nothing playing gives no pieces`() {
    val cut = PlaybackCut(rate)
    assertTrue(cut.accept(silence(5000)).isEmpty())
    assertNull(cut.flush())
  }

  @Test
  fun `a line ends at a pause, without the pause`() {
    val cut = PlaybackCut(rate)
    val pieces = cut.accept(silence(300) + tone(1500) + silence(700) + tone(1000))
    assertEquals(1, pieces.size)
    assertEquals(rate * 1500 / 1000, pieces[0].size)
    // The second line is still going: it comes when its pause does, or at the end.
    assertEquals(rate, cut.flush()!!.size)
  }

  @Test
  fun `a blip shorter than a word is dropped`() {
    val cut = PlaybackCut(rate)
    assertTrue(cut.accept(tone(200) + silence(800)).isEmpty())
  }

  @Test
  fun `speech with no pause is cut by the limit at its quietest moment`() {
    val cut = PlaybackCut(rate)
    // Loud for 7 s, a soft dip (still above quiet) for 200 ms, then loud again.
    val audio = tone(7000) + tone(200, 0.01f) + tone(3000)
    val pieces = cut.accept(audio)
    assertEquals(1, pieces.size)
    val seconds = pieces[0].size.toDouble() / rate
    assertTrue("cut in the dip, at $seconds s", seconds in 7.0..7.2)
    assertTrue(cut.flush()!!.size > rate * 2)
  }

  @Test
  fun `samples that come in small reads are cut the same`() {
    val audio = silence(300) + tone(1500) + silence(700)
    val whole = PlaybackCut(rate).accept(audio)
    val cut = PlaybackCut(rate)
    val parts = ArrayList<FloatArray>()
    var i = 0
    while (i < audio.size) {
      parts += cut.accept(audio.copyOfRange(i, minOf(audio.size, i + 777)))
      i += 777
    }
    assertEquals(whole.size, parts.size)
    assertEquals(whole[0].size, parts[0].size)
  }
}
