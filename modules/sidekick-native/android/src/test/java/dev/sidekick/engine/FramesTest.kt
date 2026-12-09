package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.fail
import org.junit.Test

class FramesTest {
  /** A source that hands out [total] samples in reads of at most [piece]. */
  private fun source(total: Int, piece: Int): (Int, Int) -> Int {
    var left = total
    return { _, want ->
      if (left <= 0) 0 else minOf(piece, want, left).also { left -= it }
    }
  }

  // Chunk sizes seen from recorders, at 16, 44.1 and 48 kHz (10 ms and 20 ms reads) and odd ones.
  private val chunkSizes = listOf(1, 254, 511, 513, 1000, 160, 320, 441, 882, 480, 960)

  @Test
  fun onlyExactFramesReachTheVad() {
    for (piece in chunkSizes) {
      val frame = FloatArray(512)
      val reader = source(512 * 5 + 100, piece)
      var frames = 0
      while (true) {
        val n = FrameReader.readExact(frame, reader)
        if (n != frame.size) break
        frames++
      }
      assertEquals("piece $piece", 5, frames)
    }
  }

  @Test
  fun aPartAtTheEndIsDroppedAndAnErrorIsReported() {
    val frame = FloatArray(512)
    assertEquals(0, FrameReader.readExact(frame, source(254, 254)))
    assertEquals(-3, FrameReader.readExact(frame) { _, _ -> -3 })
    var first = true
    assertEquals(0, FrameReader.readExact(frame) { _, _ -> if (first) { first = false; 100 } else -3 })
  }

  @Test
  fun oneBadFrameDoesNotStopListening() {
    val b = FailureBudget(3)
    var skipped = 0
    var out = 0
    repeat(10) { i ->
      out += b.guard(0, { skipped++ }) { if (i == 4) error("Invalid input shape: {254}") else 1 }
    }
    assertEquals(9, out)
    assertEquals(1, skipped)
  }

  @Test
  fun repeatedFailuresStopListening() {
    val b = FailureBudget(3)
    try {
      repeat(5) { b.guard(0, {}) { error("boom") } }
      fail("should have stopped")
    } catch (e: IllegalStateException) {
      assertEquals("Listening paused", e.message)
    }
  }
}
