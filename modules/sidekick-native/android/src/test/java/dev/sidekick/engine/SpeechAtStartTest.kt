package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** When the speech models load beside the chat model at the app's start (SpeechAtStart). */
class SpeechAtStartTest {
  private val day = 24L * 60 * 60 * 1000
  private val now = 100 * day

  private fun start(lastUsed: Long = now - day, alone: Boolean = false, missing: Boolean = false, loaded: Boolean = false) =
    SpeechAtStart.wanted(lastUsed, now, alone, missing, loaded)

  @Test
  fun aMicUsedLatelyLoadsThemAtTheStart() {
    assertEquals(SpeechAtStart.Start.LOAD, start())
    assertEquals(SpeechAtStart.Start.LOAD, start(lastUsed = now - 13 * day))
  }

  @Test
  fun aMicNeverOrLongNotUsedLoadsNothing() {
    assertEquals(SpeechAtStart.Start.UNUSED, start(lastUsed = 0))
    assertEquals(SpeechAtStart.Start.UNUSED, start(lastUsed = now - 15 * day))
  }

  @Test
  fun aSmallPhoneOrLowMemoryWaitsForThePress() {
    assertEquals(SpeechAtStart.Start.SMALL, start(alone = true))
  }

  @Test
  fun nothingToLoadWhenMissingOrAlreadyIn() {
    assertEquals(SpeechAtStart.Start.MISSING, start(missing = true))
    // The listening service has them loaded already.
    assertEquals(SpeechAtStart.Start.LOADED, start(loaded = true, missing = true, alone = true))
  }

  @Test
  fun aPressIsWrittenDownAtMostOnceAnHour() {
    assertTrue(SpeechAtStart.noteDue(0, now))
    assertFalse(SpeechAtStart.noteDue(now - 10 * 60 * 1000, now))
    assertTrue(SpeechAtStart.noteDue(now - 61 * 60 * 1000, now))
    // The clock was set back: written again, so the mic doesn't count as used for ever.
    assertTrue(SpeechAtStart.noteDue(now + day, now))
  }
}
