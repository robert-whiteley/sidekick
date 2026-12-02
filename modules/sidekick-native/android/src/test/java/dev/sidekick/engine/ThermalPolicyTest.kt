package dev.sidekick.engine

import dev.sidekick.engine.ThermalPolicy.Level
import org.junit.Assert.assertEquals
import org.junit.Test

class ThermalPolicyTest {
  @Test
  fun statusAlone() {
    assertEquals(Level.COOL, ThermalPolicy.level(-1)) // before Android 10: never held back
    assertEquals(Level.COOL, ThermalPolicy.level(ThermalPolicy.NONE))
    assertEquals(Level.COOL, ThermalPolicy.level(ThermalPolicy.LIGHT))
    assertEquals(Level.WARM, ThermalPolicy.level(ThermalPolicy.MODERATE))
    assertEquals(Level.HOT, ThermalPolicy.level(ThermalPolicy.SEVERE))
    assertEquals(Level.HOT, ThermalPolicy.level(6)) // shutdown
  }

  @Test
  fun headroomWarnsBeforeTheStatus() {
    assertEquals(Level.COOL, ThermalPolicy.level(ThermalPolicy.LIGHT, 0.5f))
    assertEquals(Level.WARM, ThermalPolicy.level(ThermalPolicy.LIGHT, 0.9f))
    assertEquals(Level.HOT, ThermalPolicy.level(ThermalPolicy.LIGHT, 1.05f))
    assertEquals(Level.HOT, ThermalPolicy.level(-1, 1.2f))
  }

  @Test
  fun severeStatusWinsOverLowHeadroom() {
    assertEquals(Level.HOT, ThermalPolicy.level(ThermalPolicy.SEVERE, 0.2f))
  }
}
