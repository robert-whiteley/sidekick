package dev.sidekick.engine

import org.junit.Assert.assertArrayEquals
import org.junit.Test

class ModelImageTest {
  private fun rect(rotation: Int) = ModelImage.storedRect(rotation, 0.1, 0.2, 0.3, 0.4)

  @Test
  fun anUprightPhotoIsCutWhereAsked() {
    assertArrayEquals(doubleArrayOf(0.1, 0.2, 0.4, 0.6), rect(0), 1e-9)
  }

  @Test
  fun aTurnedPhotoIsCutFromTheSamePartOfWhatIsSeen() {
    // Stored on its side (shown turned 90 degrees clockwise): the seen top left is the file's bottom left.
    assertArrayEquals(doubleArrayOf(0.2, 0.6, 0.6, 0.9), rect(90), 1e-9)
    assertArrayEquals(doubleArrayOf(0.6, 0.4, 0.9, 0.8), rect(180), 1e-9)
    assertArrayEquals(doubleArrayOf(0.4, 0.1, 0.8, 0.4), rect(270), 1e-9)
  }

  @Test
  fun aPartReachingPastTheEdgeStopsAtIt() {
    assertArrayEquals(doubleArrayOf(0.8, 0.9, 1.0, 1.0), ModelImage.storedRect(0, 0.8, 0.9, 0.5, 0.5), 1e-9)
  }
}
