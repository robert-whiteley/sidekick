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
  fun aStopByThePersonOpensNoFollowUpWindowButATalkOverDoes() {
    val stopped = Turns()
    stopped.speaking("The mug is red.", 1_000)
    stopped.stoppedByUser(2_000)
    assertEquals(Turns.State.IDLE, stopped.state(2_100)) // the speaker button: no mic listening
    assertFalse(stopped.isFollowUp(2_500, 2_500))
    val talkedOver = Turns()
    talkedOver.speaking("The mug is red.", 1_000)
    talkedOver.bargedIn(2_000)
    talkedOver.stoppedByUser(2_050) // the app's own stop right after must not close the window
    assertEquals(Turns.State.FOLLOW_UP, talkedOver.state(2_100))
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
  fun anAnswerAfterTheVoiceStoppedIsNotEchoEvenIfItRepeatsTheChoices() {
    val t = Turns()
    t.speaking("Which Sam: Sam Okafor or Sam Lee?", 0)
    // While it talks, the same words are its own voice.
    assertTrue(t.isEcho("Sam Lee", 1_000))
    t.finished(3_000)
    // Just after it stopped, still the room's tail.
    assertTrue(t.isEcho("Sam Lee", 3_300))
    // The user's reply, started after the tail: taken.
    assertFalse(t.isEcho("Sam Lee.", 4_000))
    assertFalse(t.isEcho("Sam Okafor", 3_000 + Turns.ECHO_TAIL_MS + 1))
  }

  @Test
  fun aNewAnswerBringsEchoSuppressionBack() {
    val t = Turns()
    t.speaking("Which Sam: Sam Okafor or Sam Lee?", 0)
    t.finished(3_000)
    t.speaking("Texting Sam Lee now.", 10_000)
    assertTrue(t.isEcho("texting Sam Lee", 12_000))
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
  fun bargeInIgnoresSpeechAtTheLevelOfWhatSidekickPlays() {
    val b = BargeIn()
    // Sidekick plays at 0.2 RMS; the mic hears a speech-like 0.04 (its own echo past the canceller).
    repeat(40) { assertEquals(BargeIn.Action.NONE, b.feed(0.95f, 0.04f, 0.2f)) }
    // The user, close to the mic and louder than the leftover echo, stops it in 300 ms.
    val acts = (1..10).map { b.feed(0.95f, 0.15f, 0.2f) }
    assertEquals(BargeIn.Action.STOP, acts.last())
  }

  @Test
  fun bargeInWithoutALevelUsesTheSpeechCheckAlone() {
    val b = BargeIn()
    val acts = (1..10).map { b.feed(0.9f, 0.01f, -1f) }
    assertEquals(BargeIn.Action.STOP, acts.last())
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
  @Test
  fun theSorterIsToldWhoseVoiceAQuestionWasIn() {
    assertEquals("owner", OwnerAsk.speaker(ownerKnown = true, ownerHeard = false, sim = 0.87f))
    assertEquals("owner", OwnerAsk.speaker(ownerKnown = true, ownerHeard = true, sim = null))
    assertEquals("unknown", OwnerAsk.speaker(ownerKnown = false, ownerHeard = false, sim = null))
    // Let through below the full floor (a short line): not said to be the owner.
    assertEquals("unsure", OwnerAsk.speaker(ownerKnown = true, ownerHeard = false, sim = 0.25f))
  }

  private fun at(sim: Float) = floatArrayOf(sim, kotlin.math.sqrt(1 - sim * sim))
  private val owner = floatArrayOf(1f, 0f)

  @Test
  fun asksNeedTheOwnersVoiceOnceItIsKnown() {
    // Someone else's lines after a false wake were all answered (phone check, 1 Dec), and so was
    // a false wake itself, with Instructions only off (phone, vc18): wake word or not, checked.
    assertTrue(OwnerAsk.mustCheck(ownerKnown = true, ownerHeard = false))
    assertFalse(OwnerAsk.mustCheck(ownerKnown = false, ownerHeard = false))
    // The barge-in check already found the owner's voice.
    assertFalse(OwnerAsk.mustCheck(ownerKnown = true, ownerHeard = true))
  }

  @Test
  fun aFalseWakeInAnotherVoiceIsTurnedAway() {
    // "Hey sidekicks are useful in films": 0.18 against the owner's voice (vc18), long or short.
    assertFalse(OwnerAsk.accepts(at(0.18f), owner))
    assertFalse(OwnerAsk.accepts(at(0.18f), owner, short = true))
    // The owner's own wake-word question.
    assertTrue(OwnerAsk.accepts(at(0.79f), owner))
    assertTrue(OwnerAsk.accepts(at(0.79f), owner, short = true))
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
  fun aLineWithNoVoiceprintIsTurnedAwayOnceTheOwnerIsKnown() {
    // A bystander's "Okay." in the follow-up window had no voiceprint and was answered (vc18).
    assertFalse(OwnerAsk.accepts(null, owner))
    assertFalse(OwnerAsk.accepts(null, owner, short = true))
    // No owner voice yet: anyone may ask.
    assertTrue(OwnerAsk.accepts(null, null))
    assertTrue(OwnerAsk.accepts(at(0.03f), null))
  }

  @Test
  fun aShortLineIsRepeatedToTheVoiceprintLength() {
    val c = OwnerAsk.clip(floatArrayOf(1f, 2f, 3f), 8)
    assertTrue(c.contentEquals(floatArrayOf(1f, 2f, 3f, 1f, 2f, 3f, 1f, 2f)))
    val long = FloatArray(10) { it.toFloat() }
    assertTrue(OwnerAsk.clip(long, 8) === long)
    assertEquals(0, OwnerAsk.clip(FloatArray(0), 8).size)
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

class OwnerReplyTest {
  private fun at(sim: Float) = floatArrayOf(sim, kotlin.math.sqrt(1 - sim * sim))
  private val owner = floatArrayOf(1f, 0f)

  @Test
  fun theOwnersShortYesIsTakenInTheirOwnExchange() {
    // vc18: the owner's "Yes." scored 0.11 and was turned away three times in three.
    val r = OwnerReply()
    r.ownerAsked(1_000)
    assertTrue(r.accepts(9_000))
    assertTrue(OwnerAsk.acceptsLine(at(0.11f), owner, short = true, reply = true, ownerContext = r.accepts(9_000)))
    // No voiceprint at all: still the owner's exchange.
    assertTrue(OwnerAsk.acceptsLine(null, owner, short = true, reply = true, ownerContext = true))
  }

  @Test
  fun aBystandersShortReplyAfterAnotherVoiceIsTurnedAway() {
    val r = OwnerReply()
    r.ownerAsked(1_000)
    // Someone else talked since (a full line, far from the owner's voice).
    assertTrue(OwnerReply.isOther(0.12f, 2.4f))
    r.otherVoice(5_000)
    assertFalse(r.accepts(9_000))
    // A bystander's "Okay." at 0.25 (the highest short score seen for another voice) is not taken.
    assertFalse(OwnerAsk.acceptsLine(at(0.25f), owner, short = true, reply = true, ownerContext = false))
    // At the full floor it is the owner's anyway.
    assertTrue(OwnerAsk.acceptsLine(at(0.35f), owner, short = true, reply = true, ownerContext = false))
    // The owner asking again starts a new exchange.
    r.ownerAsked(12_000)
    assertTrue(r.accepts(15_000))
  }

  @Test
  fun theOwnersNameAfterALoneWakeWordIsTakenAtTheScoreItGot() {
    // Phone, 7 Dec 2026: "Hey Sidekick." then "Sam Lee." at 0.16 was dropped as not the owner's
    // voice (the short-line floor is 0.20). The lone wake word was the owner's (OwnerReply.ownerAsked).
    val r = OwnerReply()
    r.ownerAsked(1_000)
    assertTrue(OwnerAsk.acceptsLine(at(0.16f), owner, short = true, reply = true, ownerContext = r.accepts(3_500)))
    // Without the owner's call before it, the same score is still turned away.
    assertFalse(OwnerAsk.acceptsLine(at(0.16f), owner, short = true, reply = true, ownerContext = OwnerReply().accepts(3_500)))
    assertFalse(OwnerAsk.acceptsLine(at(0.16f), owner, short = true, reply = false, ownerContext = false))
  }

  @Test
  fun aReplyJustOverTheShortLimitIsStillJudgedAsAReply() {
    // The clip carries a lead-in and a tail: a two-word reply is 1.5-2 s, not under 1.5 s.
    assertTrue(OwnerAsk.acceptsLine(at(0.16f), owner, short = false, reply = true, ownerContext = true))
    // A line of its own (not a reply) needs the full floor.
    assertFalse(OwnerAsk.acceptsLine(at(0.16f), owner, short = false, reply = false, ownerContext = true))
    // Another voice's 1.7 s line does not end the owner's exchange; a full line of theirs does.
    assertFalse(OwnerReply.isOther(0.10f, 1.7f))
    assertTrue(OwnerReply.isOther(0.10f, 2.5f))
  }

  @Test
  fun anotherVoiceBetweenTheCallAndTheReplyIsStillTurnedAway() {
    val r = OwnerReply()
    r.ownerAsked(1_000)
    r.otherVoice(2_000) // a full line of someone else after the call
    assertFalse(OwnerAsk.acceptsLine(at(0.16f), owner, short = true, reply = true, ownerContext = r.accepts(3_500)))
  }

  @Test
  fun aStopTakenFromContextEndsTheOwnersExchange() {
    // Phone, 7 Dec 2026: a second voice's "Stop." stopped the answer (from context), then its
    // "What's the weather?" at 0.16 was taken as the owner's short reply.
    val r = OwnerReply()
    r.ownerAsked(1_000)
    r.stoppedByContext(6_000)
    assertFalse(r.accepts(9_000))
    assertFalse(OwnerAsk.acceptsLine(at(0.16f), owner, short = true, reply = true, ownerContext = r.accepts(9_000)))
    // The owner's own voice is still taken, and asking again starts a new exchange.
    assertTrue(OwnerAsk.acceptsLine(at(0.35f), owner, short = true, reply = true, ownerContext = false))
    r.ownerAsked(12_000)
    assertTrue(r.accepts(15_000))
  }

  @Test
  fun noOwnersAskMeansNoShortReplies() {
    val r = OwnerReply()
    assertFalse(r.accepts(9_000))
    // An ask long ago no longer counts.
    r.ownerAsked(0)
    assertFalse(r.accepts(OwnerReply.KEEP_MS + 1))
    // A line from before the ask is not a reply to it.
    r.ownerAsked(20_000)
    assertFalse(r.accepts(10_000))
  }

  @Test
  fun theOwnersShortLinesAndUnclearVoicesDoNotEndTheExchange() {
    assertFalse(OwnerReply.isOther(0.05f, 0.8f)) // short: its voiceprint can't tell
    assertFalse(OwnerReply.isOther(0.79f, 2.0f)) // the owner
    assertTrue(OwnerReply.isOwners(0.79f))
    assertFalse(OwnerReply.isOwners(0.18f))
    assertFalse(OwnerReply.isOwners(null))
  }

  @Test
  fun fullLinesAndWakeLinesKeepTheirFloors() {
    assertFalse(OwnerAsk.acceptsLine(at(0.18f), owner, short = false, reply = false, ownerContext = true))
    assertTrue(OwnerAsk.acceptsLine(at(0.86f), owner, short = false, reply = true, ownerContext = false))
    // A short wake-word line: SHORT_VOICE.
    assertFalse(OwnerAsk.acceptsLine(at(0.18f), owner, short = true, reply = false, ownerContext = true))
    assertTrue(OwnerAsk.acceptsLine(at(0.25f), owner, short = true, reply = false, ownerContext = false))
    // No owner voice known: anyone.
    assertTrue(OwnerAsk.acceptsLine(null, null, short = true, reply = true, ownerContext = false))
  }

  @Test
  fun shortAudioIsPaddedWithSilenceAfterIt() {
    val p = SttPad.pad(floatArrayOf(0.5f, -0.5f), 5)
    assertTrue(p.contentEquals(floatArrayOf(0.5f, -0.5f, 0f, 0f, 0f)))
    val long = FloatArray(6)
    assertTrue(SttPad.pad(long, 5) === long)
  }
}

class AskRouteTest {
  @Test
  fun theAppAnswersWhileItsActivityIsAlive() {
    // On screen, or after Home (the activity is kept).
    assertEquals(AskRoute.By.APP, AskRoute.of(jsAnswers = true, appListening = true, appAlive = true, serviceAnswers = true))
  }

  @Test
  fun afterBackTheListenServiceAnswers() {
    // Back destroyed the activity; the app was still sent the questions and answered none (vc18).
    assertEquals(AskRoute.By.SERVICE, AskRoute.of(jsAnswers = true, appListening = true, appAlive = false, serviceAnswers = true))
    // The app's code is gone too (process restarted by the service).
    assertEquals(AskRoute.By.SERVICE, AskRoute.of(jsAnswers = true, appListening = false, appAlive = false, serviceAnswers = true))
  }

  @Test
  fun withNobodyToAnswerItIsNoQuestion() {
    assertEquals(AskRoute.By.NOBODY, AskRoute.of(jsAnswers = true, appListening = true, appAlive = false, serviceAnswers = false))
  }

  // Voice chat (build 32: speech between turns, while thinking and while the voice talked was dropped).
  @Test
  fun voiceChatKeepsEveryLineAQuestionBetweenAndDuringTurns() {
    val t = Turns()
    t.hold(true, 0)
    assertTrue(t.active(60_000)) // the mic stays on, far past the eight seconds
    assertTrue(t.isFollowUp(120_000, 120_000)) // no wake word, long after any answer
    t.questionTaken() // a question was taken: the window does not close while it is thought of
    assertTrue(t.isFollowUp(50_000, 50_000))
    assertTrue(t.active(50_000))
    t.speaking("The mug is red.", 51_000)
    assertTrue(t.isFollowUp(51_500, 51_500)) // talking over the voice
    t.finished(53_000)
    assertEquals(Turns.State.FOLLOW_UP, t.state(500_000))
  }

  @Test
  fun endingVoiceChatClosesTheWindowAtOnce() {
    val t = Turns()
    t.hold(true, 0)
    t.hold(false, 10_000)
    assertFalse(t.active(10_001))
    assertFalse(t.isFollowUp(10_500, 10_500))
    assertFalse(t.held())
  }
}
