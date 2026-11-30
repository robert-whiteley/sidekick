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

  @Test
  fun whatIsHeardWhileSpeechLoadsWaitsInOrderAndNothingIsLost() {
    val log = VoiceKeyboardLogic.Backlog(sr * 60)
    assertTrue(log.isEmpty())
    // Twelve seconds (a cold start) of numbered chunks.
    val n = 12 * sr / 512
    repeat(n) { i -> log.add(FloatArray(512) { i.toFloat() }) }
    assertEquals(n * 512, log.size())
    val out = log.drain()
    assertEquals(n, out.size)
    out.forEachIndexed { i, c -> assertEquals(i.toFloat(), c[0]) }
    assertTrue(log.isEmpty())
    assertEquals(0, log.size())
  }

  @Test
  fun aFullBacklogDropsTheOldestFirst() {
    val log = VoiceKeyboardLogic.Backlog(4 * 512)
    repeat(6) { i -> log.add(FloatArray(512) { i.toFloat() }) }
    val out = log.drain()
    assertEquals(4, out.size)
    assertEquals(2f, out[0][0])
    assertEquals(5f, out[3][0])
  }

  @Test
  fun speechCaughtUpFromTheBacklogIsCutAsIfLive() {
    // Silence, then speech, then a pause: fed late from the backlog it still makes one stretch.
    val log = VoiceKeyboardLogic.Backlog(sr * 60)
    val pattern = List(20) { false } + List(10) { true } + listOf(false)
    pattern.forEach { log.add(chunk()) }
    val cut = VoiceKeyboardLogic.Cutter(sr)
    val steps = log.drain().zip(pattern).map { (c, speech) -> cut.feed(c, speech) }
    assertEquals(1, steps.count { it is VoiceKeyboardLogic.Step.Segment })
    assertTrue(steps.last() is VoiceKeyboardLogic.Step.Segment)
  }
}
