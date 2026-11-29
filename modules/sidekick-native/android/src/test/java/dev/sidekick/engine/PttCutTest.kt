package dev.sidekick.engine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PttCutTest {
  /** [n] samples of "speech" (loud) with silence from [quietFrom] until [quietTo]. */
  private fun clip(n: Int, quietFrom: Int, quietTo: Int) =
    FloatArray(n) { i -> if (i in quietFrom until quietTo) 0f else if (i % 2 == 0) 0.5f else -0.5f }

  @Test fun shortClipsAreNotCut() {
    assertEquals(-1, PttCut.at(clip(1000, 400, 500), settleAfter = 2000, keep = 300, search = 1000, window = 30))
  }

  @Test fun cutsInThePauseBetweenWords() {
    val cut = PttCut.at(clip(2000, 1200, 1300), settleAfter = 2000, keep = 300, search = 1000, window = 30)
    assertTrue("cut at $cut", cut in 1200..1300)
  }

  @Test fun neverCutsInsideTheNewestAudio() {
    // The only silence is in the last stretch (still being said): the cut stays before it.
    val cut = PttCut.at(clip(2000, 1800, 1900), settleAfter = 2000, keep = 300, search = 1000, window = 30)
    assertTrue("cut at $cut", cut in 700..1700)
  }

  @Test fun ofSeveralPausesTheLatestIsUsed() {
    val audio = clip(2000, 900, 1000)
    for (i in 1500 until 1600) audio[i] = 0f
    val cut = PttCut.at(audio, settleAfter = 2000, keep = 300, search = 1000, window = 30)
    assertTrue("cut at $cut", cut in 1500..1600)
  }

  @Test fun dropFirstTakesWholeChunksAndPartOfTheNext() {
    val chunks = mutableListOf(floatArrayOf(1f, 2f), floatArrayOf(3f, 4f, 5f), floatArrayOf(6f))
    PttCut.dropFirst(chunks, 3)
    assertEquals(2, chunks.size)
    assertArrayEquals(floatArrayOf(4f, 5f), chunks[0], 0f)
    assertArrayEquals(floatArrayOf(6f), chunks[1], 0f)
    PttCut.dropFirst(chunks, 10)
    assertTrue(chunks.isEmpty())
  }

  @Test fun joinsSettledTextAndTheRest() {
    assertEquals("one two three", PttCut.join("one two ", " three"))
    assertEquals("three", PttCut.join("", "three"))
    assertEquals("one two", PttCut.join("one two", ""))
  }
}
