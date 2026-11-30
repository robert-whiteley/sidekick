package dev.sidekick.engine

import android.view.inputmethod.EditorInfo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceKeyboardLogicTest {
  private val sr = 16000
  private fun chunk() = FloatArray(512)

  @Test
  fun spokenWordsGetASpaceAfterAWordOnly() {
    assertEquals("hello there", VoiceKeyboardLogic.spoken(null, " hello there "))
    assertEquals(" hello", VoiceKeyboardLogic.spoken("d", "hello"))
    assertEquals("hello", VoiceKeyboardLogic.spoken(" ", "hello"))
    assertEquals("hello", VoiceKeyboardLogic.spoken("(", "hello"))
    assertEquals(" hello", VoiceKeyboardLogic.spoken(".", "hello"))
  }

  @Test
  fun enterUsesTheFieldsOwnAction() {
    assertEquals(EditorInfo.IME_ACTION_SEND, VoiceKeyboardLogic.enterAction(EditorInfo.IME_ACTION_SEND))
    assertEquals(EditorInfo.IME_ACTION_SEARCH, VoiceKeyboardLogic.enterAction(EditorInfo.IME_ACTION_SEARCH))
    assertNull(VoiceKeyboardLogic.enterAction(EditorInfo.IME_ACTION_NONE))
    assertNull(VoiceKeyboardLogic.enterAction(EditorInfo.IME_ACTION_SEND or EditorInfo.IME_FLAG_NO_ENTER_ACTION))
  }

  @Test
  fun aSpokenStretchIsHandedOnWhenSpeechStopsWithItsLeadIn() {
    val cut = VoiceKeyboardLogic.Cutter(sr)
    // Two seconds of silence: only the last half second is kept.
    repeat(2 * sr / 512) { assertTrue(cut.feed(chunk(), false) is VoiceKeyboardLogic.Step.More) }
    repeat(10) { assertTrue(cut.feed(chunk(), true) is VoiceKeyboardLogic.Step.More) }
    val step = cut.feed(chunk(), false)
    assertTrue(step is VoiceKeyboardLogic.Step.Segment)
    val n = (step as VoiceKeyboardLogic.Step.Segment).samples.size
    assertTrue("lead-in kept, not the whole silence: $n", n >= 11 * 512 && n <= 11 * 512 + sr / 2 + 512)
    assertNull(cut.rest())
  }

  @Test
  fun givesUpAfterLongSilenceAndKeepsWhatWasBeingSaid() {
    val quiet = VoiceKeyboardLogic.Cutter(sr, noSpeechMs = 1000, quietMs = 2000)
    var steps = 0
    while (quiet.feed(chunk(), false) !is VoiceKeyboardLogic.Step.GiveUp) steps++
    assertTrue(steps * 512 in (sr - 1024)..(sr + 1024))

    val mid = VoiceKeyboardLogic.Cutter(sr)
    repeat(5) { mid.feed(chunk(), true) }
    assertEquals(5 * 512, mid.rest()?.size)
  }
}
