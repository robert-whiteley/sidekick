package dev.sidekick.engine.frames

import org.junit.Assert.assertEquals
import org.junit.Test

class FastEmbedderTest {
  @Test fun quantiseScalesByHundredTwentySevenAndClamps() {
    assertEquals(listOf(127, -127, 0, 64), FastEmbedder.quantise(floatArrayOf(1f, -1f, 0f, 0.5f)).toList())
    assertEquals(listOf(127, -127), FastEmbedder.quantise(floatArrayOf(1.4f, -3f)).toList())
  }
}
