package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class MicStartTest {
  @Test
  fun theMicIsNeededOnlyForSomethingTheUserTurnedOnOrDid() {
    assertFalse(MicNeed.needed(ambient = false, captions = false, pttHeld = false, conversationActive = false))
    assertTrue(MicNeed.needed(true, false, false, false)) // Listen, switched on
    assertTrue(MicNeed.needed(false, true, false, false)) // captions screen
    assertTrue(MicNeed.needed(false, false, true, false)) // a tap on the mic
    assertTrue(MicNeed.needed(false, false, false, true)) // voice chat or a reply window
  }

  @Test
  fun theLevelRisesFastFallsSlowlyAndIsDueTwelveTimesASecond() {
    val m = MicLevel(everyMs = 80)
    val loud = FloatArray(512) { if (it % 2 == 0) 0.2f else -0.2f }
    val quiet = FloatArray(512)
    val a = m.feed(loud, 0)
    assertNotNull(a)
    assertTrue(a!! > 0.9f)
    assertNull(m.feed(loud, 30)) // not due yet
    val b = m.feed(quiet, 100)
    assertNotNull(b)
    assertTrue(b!! in 0.1f..0.9f) // eased down, not dropped at once
  }
}
