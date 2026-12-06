package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LensListTest {
  // A Pixel 5 as Camera2 reports it: logical back 0 over physical 2 (main) and 3 (ultra-wide), front 1.
  private val pixel5 = listOf(
    LensInfo("0", "back", 26f, physicalIds = listOf("2", "3")),
    LensInfo("1", "front", 24f),
    LensInfo("2", "back", 26f, physicalOf = "0"),
    LensInfo("3", "back", 14f, physicalOf = "0"),
  )

  @Test fun aPhoneWithAnUltraWideListsBackFrontAndWide() {
    val l = LensList.lenses(pixel5)
    assertEquals(listOf("back", "front", "wide"), l.map { it.name })
    assertEquals("2", l.first { it.name == "back" }.id)
    assertEquals("3", l.first { it.name == "wide" }.id)
  }

  @Test fun aPhoneThatHidesItsLensesOffersOnlyBackAndFront() {
    val l = LensList.lenses(listOf(LensInfo("0", "back", 27f), LensInfo("1", "front", 25f)))
    assertEquals(listOf("back", "front"), l.map { it.name })
  }

  @Test fun aTelephotoIsFoundBehindTheLogicalCamera() {
    val l = LensList.lenses(
      listOf(
        LensInfo("0", "back", 24f, physicalIds = listOf("2", "3", "4")),
        LensInfo("1", "front", 24f),
        LensInfo("2", "back", 24f, physicalOf = "0"),
        LensInfo("3", "back", 13f, physicalOf = "0"),
        LensInfo("4", "back", 120f, physicalOf = "0"),
      ),
    )
    assertEquals(listOf("back", "front", "wide", "tele"), l.map { it.name })
  }

  @Test fun twoLensesForTheMainSlotKeepTheOneNearest26mm() {
    val l = LensList.lenses(listOf(LensInfo("0", "back", 30f), LensInfo("5", "back", 26f), LensInfo("1", "front", 24f)))
    assertEquals("5", l.first { it.name == "back" }.id)
  }

  @Test fun externalCamerasAreNotPhoneLenses() {
    val l = LensList.lenses(listOf(LensInfo("0", "back", 26f), LensInfo("9", "external", 0f)))
    assertEquals(listOf("back"), l.map { it.name })
  }

  @Test fun equivalentFocalLengthFromTheSensor() {
    // A 4.38 mm lens on a 5.6 x 4.2 mm sensor is about 27 mm on a 35 mm camera.
    assertEquals(27.1f, LensList.equivalentMm(4.38f, 5.6f, 4.2f), 0.5f)
    assertEquals(0f, LensList.equivalentMm(0f, 7f, 5f), 0f)
    assertEquals(0f, LensList.equivalentMm(4f, 0f, 5f), 0f)
  }

  @Test fun aLensThePhoneLacksFallsBackToTheBackOne() {
    val l = LensList.lenses(listOf(LensInfo("0", "back", 26f), LensInfo("1", "front", 24f)))
    assertEquals("back", LensList.resolve("wide", l))
    assertEquals("front", LensList.resolve("front", l))
    assertTrue(LensList.name("back", 0f) == "back")
  }
}
