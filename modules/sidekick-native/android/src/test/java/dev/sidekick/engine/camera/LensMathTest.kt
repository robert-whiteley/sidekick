package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LensMathTest {
  @Test
  fun aPhoneWithThreeBackLensesOffersEachAsAPlaceInTheZoomRange() {
    // Ultra-wide, main, 5x telephoto: how narrow each sees.
    val tele = LensMath.teleRatio(listOf(0.9f, 0.45f, 4.5f), hasWide = true)
    assertEquals(5f, tele!!, 0.01f)
    val range = LensMath.Range(0.5f, 30f, tele)
    assertEquals(listOf("main", "wide", "tele"), range.names())
    assertEquals(0.5f, range.ratio("wide", 1f), 0.001f)
    assertEquals(1f, range.ratio("back", 1f), 0.001f)
    assertEquals(3f, range.ratio("main", 3f), 0.001f)
    assertEquals(10f, range.ratio("tele", 2f), 0.01f)
    // Never past what the camera can do.
    assertEquals(30f, range.ratio("tele", 10f), 0.01f)
    assertEquals(0.5f, range.ratio("wide", 0.2f), 0.001f)
  }

  @Test
  fun aPhoneWithOneLensHasOnlyTheMainOne() {
    assertNull(LensMath.teleRatio(listOf(0.6f), hasWide = false))
    assertNull(LensMath.teleRatio(emptyList(), hasWide = false))
    val range = LensMath.Range(1f, 8f, null)
    assertEquals(listOf("main"), range.names())
    // A lens it lacks is the main one.
    assertEquals(1f, range.ratio("wide", 1f), 0.001f)
    assertEquals(2f, range.ratio("tele", 2f), 0.001f)
  }

  @Test
  fun wideAndMainAloneAreNotATelephoto() {
    assertNull(LensMath.teleRatio(listOf(0.3f, 0.6f), hasWide = true))
    assertEquals(2f, LensMath.teleRatio(listOf(0.6f, 1.2f), hasWide = false)!!, 0.01f)
  }

  @Test
  fun aTapOnTheUprightPreviewIsAPointOfTheTurnedSensorPicture() {
    // A back camera's sensor lies turned 90 degrees: the preview's top right is the sensor's top left.
    assertEquals(0.1f to 0.2f, CameraReach.sensorPoint(0.8f, 0.1f, 90, front = false).let { round(it) })
    // The front camera's preview is mirrored.
    assertEquals(0.1f to 0.8f, CameraReach.sensorPoint(0.8f, 0.1f, 90, front = true).let { round(it) })
    assertEquals(0.8f to 0.1f, CameraReach.sensorPoint(0.8f, 0.1f, 0, front = false).let { round(it) })
  }

  private fun round(p: Pair<Float, Float>) = Math.round(p.first * 10) / 10f to Math.round(p.second * 10) / 10f
}
