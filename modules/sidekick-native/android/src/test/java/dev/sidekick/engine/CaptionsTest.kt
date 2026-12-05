package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CaptionsTest {
  private val bools = listOf(false, true)

  @Test
  fun `without captions the loop hears as it always did`() {
    for (ambient in bools) for (paused in bools) for (conv in bools) {
      // The old rule: nothing while auto-paused; else Listen or a spoken conversation.
      val old = !paused && (ambient || conv)
      assertEquals(old, Captions.hears(ambient, paused, conv, captions = false))
      assertEquals(old, Captions.wakeWord(ambient, paused, conv))
    }
  }

  @Test
  fun `captions hear with Listen off and while auto-paused`() {
    assertTrue(Captions.hears(ambient = false, paused = false, inConversation = false, captions = true))
    assertTrue(Captions.hears(ambient = true, paused = true, inConversation = false, captions = true))
  }

  @Test
  fun `captions alone never listen for the wake word`() {
    assertFalse(Captions.wakeWord(ambient = false, paused = false, inConversation = false))
    assertFalse(Captions.wakeWord(ambient = true, paused = true, inConversation = false))
  }

  @Test
  fun `a line heard for the screen only asks nothing`() {
    // Listen off: shown only, unless it is a reply in the follow-up window.
    assertTrue(Captions.shownOnly(captions = true, ambient = false, paused = false, followUp = false))
    assertFalse(Captions.shownOnly(captions = true, ambient = false, paused = false, followUp = true))
    // Auto-paused: shown only, whatever else.
    assertTrue(Captions.shownOnly(captions = true, ambient = true, paused = true, followUp = true))
    // Listen on and hearing: lines are what they always were.
    assertFalse(Captions.shownOnly(captions = true, ambient = true, paused = false, followUp = false))
    for (ambient in bools) for (paused in bools) for (f in bools)
      assertFalse(Captions.shownOnly(captions = false, ambient, paused, f))
  }

  @Test
  fun `captions keep nothing that Listen would not keep`() {
    // Listen off: talk is never journaled, with remember-conversations on or off.
    for (rec in bools) for (cmd in bools)
      assertFalse(Captions.kept(isQuestion = false, recordAmbient = rec, ambient = false, paused = false, commandsOnly = cmd))
    // Auto-paused or Instructions only: shown, not kept.
    assertFalse(Captions.kept(false, recordAmbient = true, ambient = true, paused = true, commandsOnly = false))
    assertFalse(Captions.kept(false, recordAmbient = true, ambient = true, paused = false, commandsOnly = true))
    // Listen on, remembering conversations: kept as before.
    assertTrue(Captions.kept(false, recordAmbient = true, ambient = true, paused = false, commandsOnly = false))
    assertFalse(Captions.kept(false, recordAmbient = false, ambient = true, paused = false, commandsOnly = false))
    // A question to Sidekick is always journaled.
    assertTrue(Captions.kept(true, recordAmbient = false, ambient = false, paused = false, commandsOnly = true))
  }

  @Test
  fun `the words so far come from the speech since it began, with a cap`() {
    assertEquals(16000 + 4800, Captions.partialSamples(total = 116000, speechFrom = 100000, preRoll = 4800, max = 480000))
    assertEquals(480000, Captions.partialSamples(total = 2_000_000, speechFrom = 0, preRoll = 4800, max = 480000))
    assertEquals(4800, Captions.partialSamples(total = 10, speechFrom = 20, preRoll = 4800, max = 480000))
  }
}
