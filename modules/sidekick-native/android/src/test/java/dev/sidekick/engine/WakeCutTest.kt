package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WakeCutTest {
  private val sec = SAMPLE_RATE.toLong()
  private val window = 8 * sec
  private val phrase = "hey sidekick"

  private fun words(vararg w: Pair<String, Float>) = w.toList()

  @Test
  fun aLineHoldingTheWakeWordIsTaggedWithWhereItFired() {
    // "Hey Sidekick what time is it": speech 10.0-12.2 s, audio from 9.6 s, spotter fired at 10.9 s.
    val tag = WakeCut.tag(audioStart = 96 * sec / 10, segStart = 10 * sec, segEnd = 122 * sec / 10, wakeAt = 109 * sec / 10, window = window)!!
    assertEquals(109 * sec / 10, tag.id)
    assertEquals((13 * sec / 10).toInt(), tag.offset)
    assertFalse(tag.onlyWake)
  }

  @Test
  fun theWakeWordAloneNeedsNoSpeechToText() {
    // "Hey Sidekick", then a pause: the line ended before the spotter fired.
    val tag = WakeCut.tag(0, 0, 8 * sec / 10, wakeAt = sec, window = window)!!
    assertTrue(tag.onlyWake)
  }

  @Test
  fun aLongLineThatEndedBeforeTheSpotterFiredHoldsMoreThanTheWakeWord() {
    // The spotter fires late: a line of 2.4 s that ended just before it is "Hey Sidekick" and the
    // first words of the question, which are not dropped untranscribed.
    val tag = WakeCut.tag(0, 0, 24 * sec / 10, wakeAt = 25 * sec / 10, window = window)!!
    assertFalse(tag.onlyWake)
    assertEquals((24 * sec / 10).toInt(), tag.offset)
  }

  @Test
  fun aQuestionAfterAPauseFollowsTheWakeWord() {
    val tag = WakeCut.tag(2 * sec, 2 * sec, 4 * sec, wakeAt = sec, window = window)!!
    assertEquals(-1, tag.offset)
    assertFalse(tag.onlyWake)
    assertNull(WakeCut.tag(10 * sec, 10 * sec, 11 * sec, wakeAt = sec, window = window)) // too late
  }

  @Test
  fun linesWithNoWakeWordAreNotTagged() {
    assertNull(WakeCut.tag(0, 0, sec, wakeAt = -1, window = window))
    // A line that ended well before the spotter fired is an earlier line, not the wake word.
    assertNull(WakeCut.tag(0, 0, sec, wakeAt = 3 * sec, window = window))
  }

  @Test
  fun theQuestionIsTheWordsAfterTheWakeWord() {
    val w = words("Hey" to 0.1f, "Sidekick," to 0.3f, "what" to 0.85f, "time" to 1.1f, "is" to 1.3f, "it?" to 1.4f)
    assertEquals("what time is it?", WakeCut.request(w, 0.9f, phrase))
  }

  @Test
  fun speechBeforeTheWakeWordIsLeftOut() {
    val w = words("so" to 0.1f, "anyway." to 0.4f, "Hey" to 1.0f, "side" to 1.2f, "kick" to 1.4f, "turn" to 1.9f, "it" to 2.1f, "off" to 2.2f)
    assertEquals("turn it off", WakeCut.request(w, 2.0f, phrase))
  }

  @Test
  fun aMisheardWakeWordStillCounts() {
    val w = words("Hey" to 0.1f, "Sidekik" to 0.3f, "stop" to 0.8f)
    assertEquals("stop", WakeCut.request(w, 0.85f, phrase))
  }

  @Test
  fun theWakeWordSaidAgainInTheQuestionIsKept() {
    val w = words("Sidekick" to 0.1f, "what" to 0.7f, "is" to 0.9f, "Sidekick?" to 1.2f)
    assertEquals("what is Sidekick?", WakeCut.request(w, 0.6f, phrase))
  }

  @Test
  fun aTranscriptWithoutTheWakeWordIsKeptWhole() {
    // Speech-to-text dropped the wake word: the line is still the question, nothing cut from it.
    val w = words("What" to 0.6f, "time" to 0.8f, "is" to 1.0f, "it?" to 1.1f)
    assertEquals("What time is it?", WakeCut.request(w, 0.7f, phrase))
  }

  @Test
  fun onlyTheWakeWordGivesNoQuestion() {
    assertEquals("", WakeCut.request(words("Hey" to 0.1f, "Sidekick." to 0.3f), 0.8f, phrase))
  }

  @Test
  fun stripAndStartsWithWakeKeepTheirOldBehaviour() {
    assertEquals("what's this?", WakeCut.strip("Hey Sidekick, what's this?", phrase))
    assertEquals("hello there", WakeCut.strip("hello there", phrase))
    assertTrue(WakeCut.startsWithWake("Sidekick, lights on", phrase))
    assertFalse(WakeCut.startsWithWake("lights on", phrase))
  }

  @Test
  fun ordinaryWordsAreNotTheWakeWord() {
    assertEquals(0, WakeCut.isWake("side", "effect", phrase))
    assertEquals(0, WakeCut.isWake("psychic", null, phrase))
    assertEquals(2, WakeCut.isWake("side", "kick", phrase))
  }

  @Test
  fun aSplitOrMisheardWakeWordIsStripped() {
    // Slow speech: the wake word heard as "A side kick." was kept whole and answered with help.
    assertEquals("", WakeCut.strip("A side kick.", phrase))
    assertEquals("what's the time?", WakeCut.strip("Hey side kick, what's the time?", phrase))
    assertEquals("lights on", WakeCut.strip("Sidekik lights on", phrase))
  }

  @Test
  fun aReplyThatIsOnlyTheWakeWordAsksNothing() {
    assertTrue(WakeCut.isOnlyWake("A side kick.", phrase))
    assertTrue(WakeCut.isOnlyWake("Hey Sidekick.", phrase))
    assertTrue(WakeCut.isOnlyWake("Sidekick", phrase))
    assertFalse(WakeCut.isOnlyWake("is the capital of Australia", phrase))
    assertFalse(WakeCut.isOnlyWake("what is a sidekick", phrase))
    assertFalse(WakeCut.isOnlyWake("Sidekick, what time is it", phrase))
    assertFalse(WakeCut.isOnlyWake("", phrase))
  }

  @Test
  fun aStretchedOrSplitWakeWordStartsAQuestionWhenTheSpotterMissedIt() {
    // Very slow speech (phone, vc17): no wake in 2 of 3 runs; the transcript is the fallback.
    assertTrue(WakeCut.startsWithWake("Hey side kick, what is seven times eight?", phrase))
    assertTrue(WakeCut.startsWithWake("A side kick. What is seven times eight?", phrase))
    assertTrue(WakeCut.startsWithWake("Hey, sigh kick, what is seven times eight", phrase))
    assertTrue(WakeCut.startsWithWake("Hey si de kick what is seven times eight", phrase))
    assertEquals("what is seven times eight", WakeCut.strip("Hey si de kick what is seven times eight", phrase))
    assertEquals(3, WakeCut.isWake("si", "de", phrase, "kick"))
    // Not the wake word: further in, or ordinary words.
    assertFalse(WakeCut.startsWithWake("what is a sidekick", phrase))
    assertFalse(WakeCut.startsWithWake("a side effect of the drug", phrase))
    assertFalse(WakeCut.startsWithWake("decide quickly", phrase))
    assertEquals(2, WakeCut.isWake("side", "kick", phrase, "it"))
  }

  private fun split(s: String) = s.split(" ")

  @Test
  fun aCallAfterOtherWordsIsFoundWhereItStarts() {
    // Said right after an answer with no pause (phone, vc18): the line began with other words.
    assertEquals(1, WakeCut.callInside(split("Madrid. Hey Sidekick, what is the capital of Italy?"), phrase))
    assertEquals(3, WakeCut.callInside(split("yes I know hey side kick what time is it"), phrase))
    assertEquals(1, WakeCut.callInside(split("Madrid. Sidekick, what is the capital of Italy?"), phrase))
    assertEquals(2, WakeCut.callInside(split("That's it. Hey, Sidekik, lights on"), phrase))
  }

  @Test
  fun theNameInsideASentenceOrAtTheStartIsNoCallInside() {
    // A mention is not cut out as a call (what a call says is the sorter's to judge).
    assertEquals(-1, WakeCut.callInside(split("my sidekick is really useful in films"), phrase))
    assertEquals(-1, WakeCut.callInside(split("I told him the sidekick app is good"), phrase))
    // At the start: startsWithWake's case, not a call inside.
    assertEquals(-1, WakeCut.callInside(split("Hey Sidekick, what is the capital of Spain?"), phrase))
    assertEquals(-1, WakeCut.callInside(split("Sidekick, what time is it"), phrase))
    assertEquals(-1, WakeCut.callInside(split("what is the capital of Spain"), phrase))
    assertEquals(-1, WakeCut.callInside(emptyList(), phrase))
  }

  @Test
  fun theCutKeepsTheCallWhole() {
    val w = words("Madrid." to 0.1f, "Hey" to 0.9f, "Sidekick," to 1.2f, "what" to 1.8f)
    // A little before "Hey" (its token time is late), never into "Madrid.".
    assertEquals(((0.9f - WakeCut.CUT_LEAD_SEC) * SAMPLE_RATE).toInt(), WakeCut.cutBefore(w, 1, SAMPLE_RATE, 3 * SAMPLE_RATE))
    val close = words("so" to 0.80f, "Hey" to 0.85f, "Sidekick" to 1.1f)
    assertEquals((0.80f * SAMPLE_RATE).toInt(), WakeCut.cutBefore(close, 1, SAMPLE_RATE, 2 * SAMPLE_RATE))
    // Within the audio.
    assertEquals(SAMPLE_RATE, WakeCut.cutBefore(words("a" to 0f, "Hey" to 5f), 1, SAMPLE_RATE, SAMPLE_RATE))
  }

  @Test
  fun aRequestAfterTheWakeWordIsAddressedToSidekickWhateverItSays() {
    // Instructions only: the line is read for its opening, never for a list of phrases.
    val raw = "Hey Sidekick, text Sam that I'm running late."
    assertTrue(WakeCut.startsWithWake(raw, "Hey Sidekick"))
    assertEquals("text Sam that I'm running late.", WakeCut.strip(raw, "Hey Sidekick"))
    assertFalse(WakeCut.startsWithWake("I told Sam to text Sidekick later", "Hey Sidekick"))
  }
}
