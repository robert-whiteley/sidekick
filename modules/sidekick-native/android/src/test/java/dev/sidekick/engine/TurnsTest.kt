package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class TurnsTest {
  @Test
  fun followUpWindowOpensWhenSidekickFinishesAndClosesAfterEightSeconds() {
    val t = Turns()
    assertFalse(t.isFollowUp(0, 0)) // nothing said yet: the wake word is needed
    t.speaking("The mug is red.", 1_000)
    assertTrue(t.isFollowUp(1_500, 1_500)) // talking over it
    t.finished(3_000)
    assertEquals(Turns.State.FOLLOW_UP, t.state(5_000))
    assertTrue(t.isFollowUp(10_900, 10_900))
    assertFalse(t.isFollowUp(11_100, 11_100))
    assertEquals(Turns.State.IDLE, t.state(11_100))
  }

  @Test
  fun speechThatStartedInTheWindowCountsEvenIfTranscribedLate() {
    val t = Turns()
    t.speaking("Hi.", 0)
    t.finished(1_000)
    assertTrue(t.isFollowUp(8_500, 12_000))
  }

  @Test
  fun speechFromBeforeSidekickSpokeIsNotAReply() {
    val t = Turns()
    t.speaking("Hi.", 5_000)
    t.finished(6_000)
    assertFalse(t.isFollowUp(4_000, 6_500))
  }

  @Test
  fun takingTheQuestionClosesTheWindow() {
    val t = Turns()
    t.speaking("Hi.", 0)
    t.finished(1_000)
    t.questionTaken()
    assertFalse(t.isFollowUp(2_000, 2_000))
    assertFalse(t.active(2_000))
  }

  @Test
  fun bargeInOpensTheWindow() {
    val t = Turns()
    t.speaking("A long answer.", 0)
    t.bargedIn(500)
    assertEquals(Turns.State.FOLLOW_UP, t.state(600))
    assertTrue(t.isFollowUp(400, 2_000))
  }

  @Test
  fun recognisesItsOwnVoice() {
    val t = Turns()
    t.speaking("The capital of France is Paris.", 0)
    assertTrue(t.isEcho("capital of France is Paris"))
    assertFalse(t.isEcho("what about Germany"))
    assertFalse(t.isEcho("Paris")) // one word is too little to tell
  }

  @Test
  fun bargeInDucksOnOnsetAndStopsAfter300ms() {
    val b = BargeIn()
    assertEquals(BargeIn.Action.NONE, b.feed(0.2f))
    assertEquals(BargeIn.Action.DUCK, b.feed(0.9f))
    val actions = (1..9).map { b.feed(0.9f) }
    assertEquals(BargeIn.Action.STOP, actions.last()) // 10 x 32 ms = 320 ms
    assertEquals(BargeIn.Action.NONE, b.feed(0.9f)) // only once
  }

  @Test
  fun bargeInIgnoresEchoBelowThePlaybackThresholdAndShortBlips() {
    val b = BargeIn()
    repeat(20) { assertEquals(BargeIn.Action.NONE, b.feed(0.6f)) }
    repeat(3) { b.feed(0.9f) }
    repeat(4) { b.feed(0.1f) } // > 96 ms pause resets
    assertFalse(b.ducked())
  }

  @Test
  fun splitsStreamedTextIntoSentences() {
    val s = SentenceSplitter()
    assertEquals(emptyList<String>(), s.push("The sky is 3."))
    assertEquals(emptyList<String>(), s.push("5 km"))
    assertEquals(listOf("The sky is 3.5 km up."), s.push(" up. Light"))
    assertEquals(listOf("Light scatters!"), s.push(" scatters! And"))
    assertEquals("And", s.finish())
  }
}

class TurnsStopLaterTest {
  @Test
  fun stoppingAfterTheWindowClosedDoesNotReopenIt() {
    val t = Turns()
    t.speaking("Hi.", 0)
    t.finished(1_000)
    t.finished(60_000) // e.g. Stop pressed a minute later
    assertFalse(t.active(60_001))
  }
}

class OwnVoiceTest {
  private val tail = OwnVoice.TAIL_MS * 16L // samples at 16 kHz
  private val from = 16_000L
  private val last = 80_000L // Sidekick talked for 4 s

  @Test
  fun theEndOfASpokenAnswerIsItsOwnVoice() {
    // Its last sentence: began while it talked, closed by the VAD just after it stopped.
    assertTrue(OwnVoice.isOwn(60_000, 82_000, from, last, tail))
    assertTrue(OwnVoice.isOwn(from, 40_000, from, last, tail))
  }

  @Test
  fun aReplyThatStartsAsItFinishesAndGoesOnIsHeard() {
    assertFalse(OwnVoice.isOwn(79_000, last + tail + 1, from, last, tail))
  }

  @Test
  fun speechAfterItStoppedOrBeforeItStartedIsNotItsVoice() {
    assertFalse(OwnVoice.isOwn(last, last + 8_000, from, last, tail))
    assertFalse(OwnVoice.isOwn(100_000, 120_000, from, last, tail))
    assertFalse(OwnVoice.isOwn(8_000, 30_000, from, last, tail))
  }

  @Test
  fun nothingIsItsVoiceBeforeItHasTalked() {
    assertFalse(OwnVoice.isOwn(0, 16_000, -1, -1, tail))
  }
}

class BargeThroughGapsTest {
  private val tail = OwnVoice.TAIL_MS * 16L

  @Test
  fun theNextSentenceOfAnAnswerIsTheSameStretchOfItsVoice() {
    // A barge-in check under way goes on while the next sentence is written.
    assertFalse(OwnVoice.newStretch(voiceLast = 80_000, now = 80_000 + tail / 2, tailSamples = tail))
    assertTrue(OwnVoice.newStretch(voiceLast = 80_000, now = 80_000 + tail + 1, tailSamples = tail))
    assertTrue(OwnVoice.newStretch(voiceLast = -1, now = 0, tailSamples = tail))
  }

  @Test
  fun aLineTalkedOverIsCheckedNotDropped() {
    // The owner talked over Sidekick (voice turned down at sample 50 000) in a line 40 000-70 000
    // that closed before the barge-in check decided.
    assertTrue(OwnVoice.talkedOver(overTalkAt = 50_000, segStart = 40_000, segEnd = 70_000))
    assertFalse(OwnVoice.talkedOver(overTalkAt = -1, segStart = 40_000, segEnd = 70_000))
    assertFalse(OwnVoice.talkedOver(overTalkAt = 30_000, segStart = 40_000, segEnd = 70_000))
  }
}

class OwnerAskTest {
  private fun at(sim: Float) = floatArrayOf(sim, kotlin.math.sqrt(1 - sim * sim))
  private val owner = floatArrayOf(1f, 0f)

  @Test
  fun followUpsNeedTheOwnersVoiceOnceItIsKnown() {
    // Someone else's lines after a false wake were all answered (phone check, 1 Dec).
    assertTrue(OwnerAsk.mustCheck(ownerKnown = true, ownerHeard = false, commandsOnly = false, byWake = false))
    assertFalse(OwnerAsk.mustCheck(ownerKnown = false, ownerHeard = false, commandsOnly = false, byWake = false))
    // The barge-in check already found the owner's voice.
    assertFalse(OwnerAsk.mustCheck(ownerKnown = true, ownerHeard = true, commandsOnly = true, byWake = false))
  }

  @Test
  fun theWakeWordNeedsTheOwnersVoiceOnlyWithInstructionsOnly() {
    assertFalse(OwnerAsk.mustCheck(ownerKnown = true, ownerHeard = false, commandsOnly = false, byWake = true))
    assertTrue(OwnerAsk.mustCheck(ownerKnown = true, ownerHeard = false, commandsOnly = true, byWake = true))
  }

  @Test
  fun theOwnerIsNeverTurnedAwayAtTheScoresSeen() {
    assertTrue(OwnerAsk.accepts(at(0.85f), owner)) // clean
    assertTrue(OwnerAsk.accepts(at(0.54f), owner)) // loud noise
    assertTrue(OwnerAsk.accepts(at(0.39f), owner)) // over Sidekick's voice
  }

  @Test
  fun anotherVoiceIsTurnedAway() {
    assertFalse(OwnerAsk.accepts(at(0.03f), owner))
    assertFalse(OwnerAsk.accepts(at(0.22f), owner))
  }

  @Test
  fun aLineWithNoVoiceprintOrNoOwnerKnownIsNotTurnedAway() {
    assertTrue(OwnerAsk.accepts(null, owner))
    assertTrue(OwnerAsk.accepts(at(0.03f), null))
  }

  @Test
  fun aShortLineIsCheckedAgainstALowerFloor() {
    // A two-word bystander line in the follow-up window was answered unchecked (phone, vc17).
    assertFalse(OwnerAsk.accepts(at(0.09f), owner, short = true))
    assertFalse(OwnerAsk.accepts(at(0.03f), owner, short = true))
    // The owner's short line, noisier, still gets through under the full-line floor.
    assertTrue(OwnerAsk.accepts(at(0.25f), owner, short = true))
    assertFalse(OwnerAsk.accepts(at(0.25f), owner))
  }
}
