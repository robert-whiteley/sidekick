package dev.sidekick.engine

import dev.sidekick.engine.integrations.PhoneStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PhoneStatusTest {
  @Test
  fun timeLeftFromChargeAndDrain() {
    // 3000 mAh left at 500 mA: six hours, whichever sign the phone gives the current.
    assertEquals(6 * 3_600_000L, PhoneStatus.dischargeMs(3_000_000, -500_000))
    assertEquals(6 * 3_600_000L, PhoneStatus.dischargeMs(3_000_000, 500_000))
  }

  @Test
  fun noTimeLeftFromReadingsThatMakeNoSense() {
    assertNull(PhoneStatus.dischargeMs(3_000_000, 0))
    assertNull(PhoneStatus.dischargeMs(-1, -500_000))
    assertNull(PhoneStatus.dischargeMs(3_000_000, Int.MIN_VALUE))
    // A month at a trickle, or seconds: not said.
    assertNull(PhoneStatus.dischargeMs(3_000_000, -1_000))
    assertNull(PhoneStatus.dischargeMs(1_000, -5_000_000))
  }

  @Test
  fun networkGenerations() {
    assertEquals("5G", PhoneStatus.generation(20))
    assertEquals("4G", PhoneStatus.generation(13))
    assertEquals("3G", PhoneStatus.generation(15))
    assertEquals("2G", PhoneStatus.generation(2))
    assertEquals("", PhoneStatus.generation(0))
  }
}
