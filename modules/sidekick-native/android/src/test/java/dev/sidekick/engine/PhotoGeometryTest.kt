package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PhotoGeometryTest {
  @Test fun noTiltKeepsTheWholePicture() {
    assertEquals(400 to 300, PhotoGeometry.insideRotated(400, 300, 0.0))
  }

  @Test fun tiltShrinksTheCropButKeepsTheShape() {
    val (w, h) = PhotoGeometry.insideRotated(400, 300, 5.0)
    assertTrue(w < 400 && h < 300)
    assertEquals(400.0 / 300.0, w.toDouble() / h, 0.02)
  }

  @Test fun leftAndRightTiltCropTheSame() {
    assertEquals(PhotoGeometry.insideRotated(400, 300, 7.0), PhotoGeometry.insideRotated(400, 300, -7.0))
  }

  @Test fun growAddsARingAroundAPixel() {
    val keep = BooleanArray(25)
    keep[12] = true
    val grown = PhotoGeometry.grow(keep, 5, 5, 1)
    assertEquals(9, grown.count { it })
    assertTrue(grown[6] && grown[18] && !grown[0])
  }
}
