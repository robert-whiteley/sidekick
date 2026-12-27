package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EarlyListenTest {
  @Test
  fun startsOnlyForListenThatWasOnWithTheMicAndModelsThere() {
    assertTrue(EarlyListen.wanted(listenWasOn = true, micAllowed = true, modelsMissing = false, running = false))
    assertFalse(EarlyListen.wanted(listenWasOn = false, micAllowed = true, modelsMissing = false, running = false))
    assertFalse(EarlyListen.wanted(listenWasOn = true, micAllowed = false, modelsMissing = false, running = false))
    assertFalse(EarlyListen.wanted(listenWasOn = true, micAllowed = true, modelsMissing = true, running = false))
    assertFalse(EarlyListen.wanted(listenWasOn = true, micAllowed = true, modelsMissing = false, running = true))
  }

  @Test
  fun nothingIsHeldUnlessArmed() {
    val h = EventHold()
    assertFalse(h.take("onWake", emptyMap(), 1000))
  }

  @Test
  fun wakeAndQuestionWaitForTheJsAndComeInOrder() {
    val h = EventHold()
    h.arm(0)
    assertTrue(h.take("onWake", emptyMap(), 2_000))
    assertTrue(h.take("onPartialTranscript", mapOf("text" to "what"), 2_500))
    assertTrue(h.take("onQuestion", mapOf("text" to "what time is it"), 4_000))
    val out = h.release(5_000)
    assertEquals(listOf("onWake", "onQuestion"), out.map { it.name })
    // After the hand-over events go straight through.
    assertFalse(h.holding())
    assertFalse(h.take("onQuestion", emptyMap(), 6_000))
  }

  @Test
  fun anOldAskIsNotHandedOver() {
    val h = EventHold()
    h.arm(0)
    h.take("onQuestion", emptyMap(), 1_000)
    h.take("onQuestion", mapOf("n" to 2), 70_000)
    val out = h.release(75_000)
    assertEquals(1, out.size)
    assertEquals(2, out[0].body["n"])
    assertEquals(1, h.lost) // said in the log, not silent
  }

  @Test
  fun aJsThatNeverComesStopsTheHolding() {
    val h = EventHold()
    h.arm(0)
    assertTrue(h.take("onWake", emptyMap(), 1_000))
    assertFalse(h.take("onWake", emptyMap(), EventHold.MAX_AGE_MS * 4 + 1))
    assertFalse(h.holding())
  }

  @Test
  fun theQueueIsBounded() {
    val h = EventHold()
    h.arm(0)
    repeat(EventHold.MAX_HELD + 10) { h.take("onTranscript", mapOf("i" to it), 1_000L) }
    assertEquals(EventHold.MAX_HELD, h.release(1_500).size)
    assertEquals(10, h.lost)
  }
}
