package dev.sidekick.engine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.PI
import kotlin.math.sin

class TurnEndTest {
  private fun TurnEnd.feedN(n: Int, p: Float) = (0 until n).map { feed(p) }

  @Test
  fun asksOnceAfterAShortPauseFollowingRealSpeech() {
    val t = TurnEnd()
    assertTrue(t.feedN(10, 0.9f).all { it == TurnEnd.Step.NONE }) // 320 ms of speech
    val steps = t.feedN(8, 0.1f) // 256 ms quiet
    assertEquals(TurnEnd.Step.CHECK, steps.last())
    assertEquals(1, steps.count { it == TurnEnd.Step.CHECK })
    assertTrue(t.stillPaused(t.pause))
    assertEquals(18 * 32, t.turnMs())
    assertTrue(t.feedN(5, 0.1f).none { it == TurnEnd.Step.CHECK }) // only once per pause
  }

  @Test
  fun speechResumingCancelsTheVerdictAndTheNextPauseAsksAgain() {
    val t = TurnEnd()
    t.feedN(10, 0.9f)
    t.feedN(8, 0.1f)
    val first = t.pause
    t.feed(0.9f)
    assertFalse(t.stillPaused(first))
    assertEquals(TurnEnd.Step.CHECK, t.feedN(8, 0.1f).last())
    assertEquals(first + 1, t.pause)
  }

  @Test
  fun blipsAndInBetweenProbabilitiesDoNotStartAPause() {
    val t = TurnEnd()
    t.feedN(3, 0.9f) // 96 ms: shorter than the VAD's minimum speech
    assertTrue(t.feedN(8, 0.1f).none { it == TurnEnd.Step.CHECK })
    val u = TurnEnd()
    u.feedN(10, 0.9f)
    assertTrue(u.feedN(20, 0.4f).none { it == TurnEnd.Step.CHECK }) // neither speech nor quiet
  }

  @Test
  fun aOneWordReplyOfAboutTwoTenthsOfASecondIsATurn() {
    // "Yes." is about 0.2 s of speech: the VAD's minimum must be under it, or the line was
    // dropped inside the VAD with no log line at all (Pixel 5, reply window).
    assertTrue(TurnEnd.VAD_MIN_SPEECH_SEC <= 0.2f)
    assertEquals((TurnEnd.VAD_MIN_SPEECH_SEC * 1000).toInt(), TurnEnd.MIN_SPEECH_MS)
    val t = TurnEnd()
    assertTrue(t.feedN(7, 0.9f).all { it == TurnEnd.Step.NONE }) // 224 ms
    assertEquals(TurnEnd.Step.CHECK, t.feedN(8, 0.1f).last())
  }

  @Test
  fun theVadsOwnSilenceLimitEndsTheTurn() {
    val t = TurnEnd()
    t.feedN(10, 0.9f)
    t.feedN(19, 0.1f) // 608 ms
    assertEquals(0, t.turnMs())
    assertFalse(t.stillPaused(t.pause))
  }
}

class OwnerBargeTest {
  private val chunk = FloatArray(512) { 0.1f }
  private val chunksFor1_5s = (1.5f * 16000 / 512).toInt() + 1 // 47

  @Test
  fun withNoOwnerVoiceTheFirstConfirmedSpeechStops() {
    val g = OwnerBarge()
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.DUCK, true, true, chunk, ownerKnown = false))
    assertEquals(OwnerBarge.Step.STOP, g.feed(BargeIn.Action.STOP, false, true, chunk, ownerKnown = false))
  }

  @Test
  fun withAnOwnerVoiceItCollectsOneAndAHalfSecondsThenAsks() {
    val g = OwnerBarge()
    repeat(9) { g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.STOP, false, true, chunk, true))
    assertTrue(g.holding())
    var step = OwnerBarge.Step.NONE
    var n = 10
    while (step == OwnerBarge.Step.NONE) {
      step = g.feed(BargeIn.Action.NONE, false, true, chunk, true)
      n++
    }
    assertEquals(OwnerBarge.Step.VERIFY, step)
    assertEquals(chunksFor1_5s, n) // the clip starts where the voice was turned down
    assertEquals(n * 512, g.clip().size)
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.NONE, false, true, chunk, true)) // waiting
    assertTrue(g.verified(isOwner = true))
    assertFalse(g.holding())
  }

  @Test
  fun anotherVoiceIsRejectedAndCanBeCheckedAgain() {
    val g = OwnerBarge()
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    repeat(chunksFor1_5s) { g.feed(BargeIn.Action.NONE, false, true, chunk, true) }
    assertFalse(g.verified(isOwner = false))
    assertFalse(g.holding())
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.STOP, false, true, chunk, true))
    assertTrue(g.holding())
  }

  @Test
  fun aBlipOfSpeechIsGivenUpWithoutAVoiceCheck() {
    val g = OwnerBarge()
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    val steps = (0 until 19).map { g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertEquals(OwnerBarge.Step.REJECT, steps.last())
    assertTrue(steps.none { it == OwnerBarge.Step.VERIFY })
  }

  @Test
  fun aShortInterruptionIsCheckedOnWhatWasSaid() {
    // "Stop." alone over an answer (phone, vc18): no check was made and the answer played on.
    val g = OwnerBarge()
    repeat(9) { g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    val steps = (0 until 19).map { g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertEquals(OwnerBarge.Step.VERIFY, steps.last())
    assertEquals(10 * 512, g.clip().size) // the words, not the silence after them
    assertTrue(g.holding())
    assertTrue(g.verified(isOwner = true))
  }

  @Test
  fun sidekicksOwnVoiceIsTakenOutOfTheCheckOverIt() {
    val owner = floatArrayOf(1f, 0f, 0f)
    val echo = floatArrayOf(0f, 1f, 0f)
    // The owner's voice with much of Sidekick's in the clip: 0.20 plain, theirs without it.
    val ownerOver = floatArrayOf(0.2f, 0.98f, 0f)
    assertFalse(OwnerBarge.isOwner(ownerOver, owner))
    assertTrue(OwnerBarge.isOwner(ownerOver, owner, echo))
    // Another voice over Sidekick stays as far from the owner without it.
    val otherOver = floatArrayOf(0.02f, 0.9f, 0.43f)
    assertFalse(OwnerBarge.isOwner(otherOver, owner, echo))
    // Never lower than the plain score; no echo taken, the plain score.
    assertEquals(0.5f, OwnerBarge.score(floatArrayOf(0.5f, 0f, 0.866f), owner, floatArrayOf(1f, 0f, 0f)), 1e-3f)
    assertEquals(Turns.cosine(ownerOver, owner), OwnerBarge.score(ownerOver, owner, null), 0f)
  }

  @Test
  fun aBlipJustBeforeConfirmedSpeechStaysAtTheStartOfTheClip() {
    // The first sound of the words, then a dip under BargeIn's threshold: one clip, not two.
    val g = OwnerBarge()
    repeat(3) { g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    g.feed(BargeIn.Action.NONE, false, false, chunk, true)
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    repeat(chunksFor1_5s - 6) { assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.NONE, false, true, chunk, true)) }
    assertEquals(OwnerBarge.Step.VERIFY, g.feed(BargeIn.Action.NONE, false, true, chunk, true))
    assertEquals(chunksFor1_5s * 512, g.clip().size)
  }

  @Test
  fun aShortStopThatBargeInNeverConfirmsIsStillChecked() {
    // vc21: the owner's "Stop." over an answer, turned down for but never confirmed (dips under
    // 0.7 between its sounds), logged no voice check at all and the answer played on.
    val g = OwnerBarge()
    val steps = mutableListOf<OwnerBarge.Step>()
    repeat(2) { steps += g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    steps += g.feed(BargeIn.Action.NONE, false, true, chunk, true) // 0.5-0.7: speech, no duck
    steps += g.feed(BargeIn.Action.DUCK, true, true, chunk, true)
    steps += g.feed(BargeIn.Action.NONE, false, false, chunk, true)
    repeat(3) { steps += g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    // Then quiet: the voice goes back up, and the clip is checked once the words are over.
    assertFalse(g.holding())
    assertTrue(g.collecting())
    repeat(19) { steps += g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertEquals(OwnerBarge.Step.VERIFY, steps.last())
    assertEquals(1, steps.count { it == OwnerBarge.Step.VERIFY })
    assertEquals(8 * 512, g.clip().size) // up to the last speech, without the quiet after it
    assertTrue(g.holding()) // turned down while it is checked
    assertTrue(g.verified(isOwner = true))
    assertFalse(g.collecting())
  }

  @Test
  fun aLoneBlipOverSidekickIsNotChecked() {
    val g = OwnerBarge()
    val steps = mutableListOf<OwnerBarge.Step>()
    repeat(2) { steps += g.feed(BargeIn.Action.DUCK, true, true, chunk, true) } // 64 ms
    repeat(19) { steps += g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertTrue(steps.all { it == OwnerBarge.Step.NONE })
    assertFalse(g.collecting())
    // Afterwards a new one starts afresh.
    repeat(9) { g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    assertTrue(g.holding())
  }

  @Test
  fun withNoOwnerVoiceAnUnconfirmedBlipIsDroppedAsBefore() {
    val g = OwnerBarge()
    repeat(3) { g.feed(BargeIn.Action.DUCK, true, true, chunk, ownerKnown = false) }
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.NONE, false, true, chunk, ownerKnown = false))
    assertFalse(g.collecting())
    repeat(30) { assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.NONE, false, false, chunk, ownerKnown = false)) }
  }

  @Test
  fun theResidualIsLoggedAsItIsAndAnEchoOfNothingDoesNotHelp() {
    val owner = floatArrayOf(1f, 0f, 0f, 0f)
    val sidekick = floatArrayOf(0f, 1f, 0f, 0f)
    // The owner over Sidekick: plain 0.20; with Sidekick's voice taken out, theirs.
    val ownerOver = floatArrayOf(0.2f, 0.98f, 0f, 0f)
    assertEquals(1f, OwnerBarge.residual(ownerOver, owner, sidekick)!!, 1e-3f)
    assertTrue(OwnerBarge.isOwner(ownerOver, owner, sidekick))
    // A voiceprint of the voice's start-up (mostly silence, shared by every voiceprint) taken
    // out instead: the residual falls under the plain score, and the plain score is all that's left.
    val startUp = floatArrayOf(0.6f, 0.2f, 0.2f, 0.75f)
    val r = OwnerBarge.residual(ownerOver, owner, startUp)!!
    assertTrue(r < 0.30f)
    assertFalse(OwnerBarge.isOwner(ownerOver, owner, startUp))
    assertNull(OwnerBarge.residual(ownerOver, owner, null))
    assertNull(OwnerBarge.residual(ownerOver, owner, floatArrayOf(1f, 0f)))
  }

  /** A voiceprint at cosine [c] from (1, 0). */
  private fun at(c: Float) = floatArrayOf(c, kotlin.math.sqrt(1 - c * c))

  @Test
  fun overSidekickTheOwnerIsTakenAtTheLowerBargeInThreshold() {
    val owner = floatArrayOf(1f, 0f)
    // Phone, vc13: the owner over Sidekick scored 0.40–0.51, another voice 0.10.
    assertTrue(OwnerBarge.isOwner(at(0.40f), owner))
    assertTrue(OwnerBarge.isOwner(at(0.51f), owner))
    assertTrue(OwnerBarge.isOwner(at(0.31f), owner))
    assertFalse(OwnerBarge.isOwner(at(0.29f), owner))
    assertFalse(OwnerBarge.isOwner(at(0.10f), owner))
    assertFalse(OwnerBarge.isOwner(null, owner))
    assertTrue(OwnerBarge.BARGE_IN_VOICE < OwnerBarge.SAME_VOICE)
  }

  /** A short "Stop." over Sidekick: [n] turned-down chunks, then quiet until it is checked. */
  private fun OwnerBarge.shortStop(n: Int = 8, c: FloatArray = chunk): OwnerBarge.Step {
    var step = OwnerBarge.Step.NONE
    repeat(n) { step = feed(BargeIn.Action.DUCK, true, true, c, true) }
    var quiet = 0
    while (step != OwnerBarge.Step.VERIFY && quiet < 40) {
      step = feed(BargeIn.Action.NONE, false, false, chunk, true)
      quiet++
    }
    return step
  }

  @Test
  fun theStartOfTheWordFromJustBeforeIsPutInFrontOfTheClip() {
    // vc23: a lone "Stop." gave 256-384 ms clips; the detector (0.7) is sure only partway in.
    val g = OwnerBarge()
    val word = FloatArray(512) { 0.3f }
    repeat(10) { g.feed(BargeIn.Action.NONE, false, false, chunk, true) } // Sidekick alone
    repeat(3) { g.feed(BargeIn.Action.NONE, false, true, word, true) } // the word's start (0.5-0.7)
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(5))
    assertEquals(8 * 512, g.clip().size) // the 3 chunks before, then the 5 turned down
    assertEquals(0.3f, g.clip()[0])
    assertEquals(3 * 512 * 1000 / 16000, g.preMs())
  }

  @Test
  fun speechFromBeforeIsTakenUpToOneSecondAndNeverMakesABlipACheck() {
    val g = OwnerBarge()
    repeat(60) { g.feed(BargeIn.Action.NONE, false, true, chunk, true) } // ~2 s of "speech"
    // A two-chunk blip: still too little of its own to check, whatever came before it.
    repeat(2) { g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    val steps = (0 until 19).map { g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertTrue(steps.none { it == OwnerBarge.Step.VERIFY })
    val h = OwnerBarge()
    repeat(60) { h.feed(BargeIn.Action.NONE, false, true, chunk, true) }
    assertEquals(OwnerBarge.Step.VERIFY, h.shortStop(6))
    val pre = h.clip().size - 6 * 512
    assertTrue(pre >= OwnerBarge.PRE_MS * 16 && pre < OwnerBarge.PRE_MS * 16 + 512)
  }

  @Test
  fun aShortClipThatWasNotTheOwnersIsPooledWithTheNextOne() {
    // "Stop." (0.01-0.14 alone), then "Stop." again: checked on both, as "Stop, stop." (0.40).
    val g = OwnerBarge()
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(8))
    assertEquals(8 * 512, g.clip().size)
    assertFalse(g.verified(isOwner = false))
    assertTrue(g.holding()) // the voice stays turned down meanwhile
    repeat(10) { g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(9))
    assertEquals(17 * 512, g.clip().size)
    assertEquals(8 * 512 * 1000 / 16000, g.pooledMs())
    assertTrue(g.verified(isOwner = true))
    assertFalse(g.holding())
  }

  @Test
  fun thePoolIsForgottenAfterAFewSecondsAndTheVoiceComesBackUp() {
    val g = OwnerBarge()
    g.shortStop(8)
    g.verified(isOwner = false)
    repeat(OwnerBarge.POOL_MS / 32 + 1) { g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertFalse(g.holding())
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(8))
    assertEquals(8 * 512, g.clip().size)
    assertEquals(0, g.pooledMs())
  }

  @Test
  fun aFullClipThatWasNotTheOwnersIsNotKept() {
    val g = OwnerBarge()
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    repeat(chunksFor1_5s) { g.feed(BargeIn.Action.NONE, false, true, chunk, true) }
    g.verified(isOwner = false)
    assertFalse(g.holding())
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(8))
    assertEquals(0, g.pooledMs())
  }

  @Test
  fun pooledClipsReachTheFullCheckSoonerAndAreCapped() {
    val g = OwnerBarge()
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(20)) // 640 ms
    g.verified(isOwner = false)
    // The next clip is checked once both together reach the voiceprint length.
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    var n = 1
    var step = OwnerBarge.Step.NONE
    while (step == OwnerBarge.Step.NONE) {
      step = g.feed(BargeIn.Action.NONE, false, true, chunk, true)
      n++
    }
    assertEquals(OwnerBarge.Step.VERIFY, step)
    assertEquals(chunksFor1_5s - 20, n)
    assertEquals(chunksFor1_5s * 512, g.clip().size)
    // Not the owner's: this clip was short, so both are kept for the next.
    g.verified(isOwner = false)
    assertTrue(g.holding())
    // A pooled clip already long enough doesn't set off a check on a new clip's first chunk.
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.DUCK, true, true, chunk, true))
    // Several short ones in a row (each checked once it has 160 ms of speech, the pool being
    // long enough): at most MAX_POOL_SEC is checked.
    repeat(12) {
      g.shortStop(10)
      g.verified(isOwner = false)
    }
    g.shortStop(10)
    assertEquals((OwnerBarge.MAX_POOL_SEC * 16000).toInt(), g.clip().size)
  }

  @Test
  fun theClipSaysWhereItBeganSoSidekicksVoiceIsTakenFromBeforeIt() {
    val g = OwnerBarge()
    repeat(4) { g.feed(BargeIn.Action.NONE, false, true, chunk, true) }
    repeat(8) { g.feed(BargeIn.Action.DUCK, true, true, chunk, true) }
    assertEquals(12 * 512, g.startedAgo())
    repeat(3) { g.feed(BargeIn.Action.NONE, false, false, chunk, true) }
    assertEquals(15 * 512, g.startedAgo())
    // EchoWindow: Sidekick "alone" ran right up to the clip's turn-down; taken up to its start.
    val w = EchoWindow(1000)
    w.feed(0, 5000, true)
    val upTo = 5000L - 4 * 512 // the clip began 4 chunks before the turn-down at 5000
    assertEquals(upTo - 1000 until upTo, w.latest(upTo))
  }

  @Test
  fun sidekickSayingTheWakeWordIsRemembered() {
    val t = Turns()
    t.speaking("I'm Sidekick's helper.", 0)
    assertTrue(t.hasSaid("sidekick"))
    assertFalse(t.hasSaid("computer"))
  }

  @Test
  fun aLoneShortWordThatIsNotSidekicksOwnVoiceStopsItFromContext() {
    // vc23: a lone "Stop." can't be told apart by voice (owner 0.01-0.14, bystander -0.07-0.14).
    val g = OwnerBarge()
    assertEquals(OwnerBarge.Step.VERIFY, g.shortStop(8))
    assertTrue(g.isShort())
    assertTrue(g.verified(isOwner = false, notSidekick = true))
    assertTrue(g.byContext) // not the owner's: what follows is checked as usual
    assertFalse(g.holding())
    assertEquals(OwnerBarge.Step.NONE, g.feed(BargeIn.Action.STOP, false, true, chunk, true)) // once
    g.reset()
    assertFalse(g.byContext)
  }

  @Test
  fun aShortWordThatMayBeSidekicksOwnVoiceIsStillOnlyPooled() {
    val g = OwnerBarge()
    g.shortStop(8)
    assertFalse(g.verified(isOwner = false, notSidekick = false))
    assertFalse(g.byContext)
    assertTrue(g.holding())
  }

  @Test
  fun theOwnersShortWordIsStillTheOwnersNotContext() {
    val g = OwnerBarge()
    g.shortStop(8)
    assertTrue(g.verified(isOwner = true, notSidekick = true))
    assertFalse(g.byContext)
  }

  @Test
  fun someoneElseTalkingAtLengthIsStillJudgedByVoiceAlone() {
    val g = OwnerBarge()
    g.feed(BargeIn.Action.STOP, false, true, chunk, true)
    var step = OwnerBarge.Step.NONE
    while (step == OwnerBarge.Step.NONE) step = g.feed(BargeIn.Action.NONE, false, true, chunk, true)
    assertEquals(OwnerBarge.Step.VERIFY, step)
    assertFalse(g.isShort())
    assertFalse(g.verified(isOwner = false, notSidekick = true))
    assertFalse(g.byContext)
  }

  @Test
  fun notOwnVoiceNeedsSidekicksVoiceprintAndAVoiceUnlikeIt() {
    val echo = floatArrayOf(1f, 0f, 0f)
    assertTrue(OwnerBarge.notOwnVoice(floatArrayOf(0f, 1f, 0f), echo))
    assertFalse(OwnerBarge.notOwnVoice(floatArrayOf(1f, 0.2f, 0f), echo)) // Sidekick's own, past the canceller
    assertFalse(OwnerBarge.notOwnVoice(floatArrayOf(0f, 1f, 0f), null)) // its voice not taken yet
    assertFalse(OwnerBarge.notOwnVoice(null, echo))
    assertFalse(OwnerBarge.notOwnVoice(floatArrayOf(0f, 1f), echo))
  }
}

class AudioRingTest {
  @Test
  fun keepsTheNewestSamples() {
    val r = AudioRing(4)
    r.write(floatArrayOf(1f, 2f, 3f))
    assertArrayEquals(floatArrayOf(2f, 3f), r.last(2), 0f)
    r.write(floatArrayOf(4f, 5f, 6f))
    assertArrayEquals(floatArrayOf(3f, 4f, 5f, 6f), r.last(10), 0f)
  }

  @Test
  fun rangeByAbsoluteIndexSkipsWhatIsGone() {
    val r = AudioRing(4)
    r.write(floatArrayOf(1f, 2f, 3f, 4f, 5f, 6f))
    assertEquals(6L, r.total)
    assertArrayEquals(floatArrayOf(4f, 5f), r.range(3, 5), 0f)
    assertArrayEquals(floatArrayOf(3f, 4f), r.range(0, 4), 0f) // 1, 2 overwritten
    assertArrayEquals(floatArrayOf(), r.range(5, 5), 0f)
  }

  @Test
  fun preRollNeverReachesIntoThePreviousLine() {
    assertEquals(9_600L, PreRoll.start(16_000, 0, 6_400))
    assertEquals(12_000L, PreRoll.start(16_000, 12_000, 6_400))
    assertEquals(0L, PreRoll.start(3_000, 0, 6_400))
  }
}

class WhisperMelTest {
  /**
   * 1 s of 440 Hz + 3 kHz. Expected values from transformers' WhisperFeatureExtractor
   * (chunk_length=8, do_normalize=True) on the same audio front-padded to 8 s, as Smart Turn does.
   */
  @Test
  fun matchesTheReferenceFeatureExtractor() {
    val x = FloatArray(16000) { (0.3 * sin(2 * PI * 440 * it / 16000) + 0.1 * sin(2 * PI * 3000 * it / 16000)).toFloat() }
    val f = WhisperMel.features(x)
    assertEquals(80 * 800, f.size)
    fun at(m: Int, t: Int) = f[m * 800 + t]
    assertEquals(-0.12169242f, at(0, 0), 2e-5f) // padding: the floor (max - 8)
    assertEquals(1.8783076f, at(11, 750), 2e-5f) // 440 Hz
    assertEquals(1.7888418f, at(10, 750), 2e-5f)
    assertEquals(1.5155849f, at(54, 750), 2e-5f) // 3 kHz
    assertEquals(0.7930042f, at(11, 699), 2e-5f) // onset, half a window in
    assertEquals(1.8757733f, at(11, 799), 2e-5f)
  }

  @Test
  fun keepsOnlyTheLastEightSeconds() {
    val x = FloatArray(16000) { (0.3 * sin(2 * PI * 440 * it / 16000)).toFloat() }
    val longer = FloatArray(32000) { 0.5f } + FloatArray(112000) + x
    assertArrayEquals(WhisperMel.features(x), WhisperMel.features(longer), 1e-6f)
  }

  @Test
  fun sileroWindowPutsTheLast64SamplesInFront() {
    val w = SileroWindow()
    val a = FloatArray(512) { it.toFloat() }
    val first = w.next(a)
    assertEquals(576, first.size)
    assertEquals(0f, first[63])
    assertEquals(0f, first[64])
    val second = w.next(FloatArray(512) { 1000f })
    assertEquals(448f, second[0])
    assertEquals(511f, second[63])
    assertEquals(1000f, second[64])
    w.reset()
    assertEquals(0f, w.next(a)[0])
  }
}

class EchoWindowTest {
  private val need = 1000L

  @Test
  fun theNewestStretchOfSidekickAloneBeforeTheClip() {
    val w = EchoWindow(need)
    // Not heard yet (the voice's start-up), then alone for 1600 samples, then someone talks.
    w.feed(0, 400, alone = false)
    for (i in 0 until 4) w.feed(400L + i * 400, 400, alone = true)
    assertEquals(1000L until 2000L, w.latest(2000))
    w.feed(2000, 400, alone = false)
    // The clip is being checked: the window is the second just before it.
    assertEquals(1000L until 2000L, w.latest(2400))
  }

  @Test
  fun onlyWhatTheMicHoldsAndOnlyLongEnoughStretches() {
    val w = EchoWindow(need)
    w.feed(0, 400, true)
    w.feed(400, 400, true)
    w.feed(800, 400, true) // this chunk is not written yet
    assertNull(w.latest(800))
    assertEquals(200L until 1200L, w.latest(1200))
    w.feed(1200, 400, false)
    w.feed(1600, 400, true) // too short alone
    w.feed(2000, 400, false)
    assertNull(w.latest(2400))
    w.reset()
    assertNull(w.latest(5000))
  }
}

class AwaitReplyTest {
  @Test
  fun aCardOpensTheFollowUpWindowWithNothingSaid() {
    val t = Turns()
    assertFalse(t.active(1000))
    t.awaitReply(1000)
    assertTrue(t.active(1000))
    assertTrue(t.isFollowUp(1500, 1600)) // "Cancel." right after the card
    assertFalse(t.isFollowUp(900, 1600)) // said before the card: not a reply
    assertFalse(t.active(1000 + Turns.FOLLOW_UP_MS + 1))
  }

  @Test
  fun whileSidekickTalksTheEndOfItsVoiceOpensTheWindow() {
    val t = Turns()
    t.speaking("Delete 2 reminders?", 1000)
    t.awaitReply(1500)
    assertEquals(Turns.State.SPEAKING, t.state(1500))
    t.finished(3000)
    assertTrue(t.isFollowUp(3000 + Turns.FOLLOW_UP_MS - 1, 3000 + Turns.FOLLOW_UP_MS - 1))
  }

  @Test
  fun aWindowAlreadyOpenIsKeptAtLeastAsLong() {
    val t = Turns()
    t.speaking("Done.", 0)
    t.finished(1000)
    t.awaitReply(2000)
    assertTrue(t.isFollowUp(500, 2100)) // the exchange's start still counts
    assertTrue(t.active(2000 + Turns.FOLLOW_UP_MS - 1))
  }
}

class MissedWindowTest {
  @Test
  fun aLineJustOutsideTheReplyWindowSaysByHowMuch() {
    val t = Turns()
    t.awaitReply(10_000)
    val closes = 10_000 + Turns.FOLLOW_UP_MS
    assertNull(t.missedWindow(11_500)) // inside: a reply
    assertEquals("began 500 ms after the reply window closed", t.missedWindow(closes + 500))
    assertEquals("began 2000 ms before the reply window opened", t.missedWindow(8_000))
    assertNull(t.missedWindow(closes + Turns.NEAR_MS + 1)) // long after: ordinary talk
  }

  @Test
  fun aLateReplyWithSpokenAnswersOffIsStillNamed() {
    // A card with nothing said aloud: the window opens by awaitReply alone (no speaking, no finished),
    // closes by time, and a "Yes." 4 s later is asked about after the same checks the mic loop makes.
    val t = Turns()
    t.awaitReply(10_000)
    val late = 10_000 + Turns.FOLLOW_UP_MS + 4_000
    assertFalse(t.isFollowUp(late, late + 800)) // the line is not a reply...
    assertEquals("began 4000 ms after the reply window closed", t.missedWindow(late)) // ...and says why
    // The window state is not cleared by the check or by the clock running past the close.
    assertEquals(Turns.State.IDLE, t.state(late + 5_000))
    assertEquals("began 4000 ms after the reply window closed", t.missedWindow(late))
  }

  @Test
  fun nothingIsSaidOnceTheReplyWasTakenOrBeforeAnyWindow() {
    val t = Turns()
    assertNull(t.missedWindow(5_000))
    t.awaitReply(10_000)
    t.questionTaken()
    assertNull(t.missedWindow(10_000 + Turns.FOLLOW_UP_MS + 500))
  }
}

class MicHealthTest {
  private val audio = FloatArray(512) { if (it % 2 == 0) 0.01f else -0.01f }
  private val zeros = FloatArray(512)

  @Test
  fun aDeadRecorderIsOpenedAgainAtOnceThenNotInALoop() {
    // vc23: "dead IAudioRecord" as the question was taken; reads then failed and the mic stayed deaf.
    val h = MicHealth()
    h.opened(0)
    assertEquals(MicHealth.Step.OK, h.read(512, audio, 32))
    assertEquals(MicHealth.Step.REOPEN, h.read(-6, audio, 64))
    assertEquals("read error -6", h.why)
    h.opened(70)
    // Still dead: waits, and tries again only after the gap (then doubling).
    assertEquals(MicHealth.Step.WAIT, h.read(-6, audio, 100))
    assertEquals(MicHealth.Step.WAIT, h.read(-6, audio, 64 + MicHealth.REOPEN_GAP_MS - 1))
    assertEquals(MicHealth.Step.REOPEN, h.read(-6, audio, 64 + MicHealth.REOPEN_GAP_MS))
    assertEquals(MicHealth.Step.WAIT, h.read(-6, audio, 64 + 2 * MicHealth.REOPEN_GAP_MS))
    assertEquals(MicHealth.Step.REOPEN, h.read(-6, audio, 64 + 3 * MicHealth.REOPEN_GAP_MS))
    // Audio again: the next failure is handled at once.
    assertEquals(MicHealth.Step.OK, h.read(512, audio, 20_000))
    assertEquals(MicHealth.Step.REOPEN, h.read(-3, audio, 20_032))
  }

  @Test
  fun silenceOrNothingForTooLongIsAStall() {
    val h = MicHealth()
    h.opened(0)
    assertEquals(MicHealth.Step.OK, h.read(512, audio, 0))
    // Exact zeros (a silenced recorder) are still processed until the stall.
    assertEquals(MicHealth.Step.OK, h.read(512, zeros, 32))
    assertEquals(MicHealth.Step.OK, h.read(512, zeros, 32 + MicHealth.STALL_MS - 1))
    assertEquals(MicHealth.Step.REOPEN, h.read(512, zeros, 32 + MicHealth.STALL_MS))
    assertEquals("only silence (zeros) for ${MicHealth.STALL_MS} ms", h.why)
    val g = MicHealth()
    g.opened(0)
    assertEquals(MicHealth.Step.WAIT, g.read(0, audio, 10))
    assertEquals(MicHealth.Step.REOPEN, g.read(0, audio, 10 + MicHealth.STALL_MS))
  }

  @Test
  fun aQuietRoomIsNotAStall() {
    val h = MicHealth()
    h.opened(0)
    val faint = FloatArray(512) { 1e-6f }
    for (t in 0L..10_000L step 32) assertEquals(MicHealth.Step.OK, h.read(512, faint, t))
    assertFalse(h.stalled(10_000))
  }

  @Test
  fun seenFromAnotherThreadAReadThatBlocksIsAStall() {
    val h = MicHealth()
    assertFalse(h.stalled(100_000)) // never opened
    h.opened(1_000)
    assertFalse(h.stalled(1_000 + MicHealth.STALL_MS - 1))
    assertTrue(h.stalled(1_000 + MicHealth.STALL_MS))
    h.read(512, audio, 5_000)
    assertFalse(h.stalled(5_100))
    h.opened(9_000) // opened again: counted from then
    assertFalse(h.stalled(9_000 + MicHealth.STALL_MS - 1))
  }
}

class BacklogTest {
  private fun chunk(v: Float, n: Int = 512) = FloatArray(n) { v }

  @Test
  fun heardWhileTheModelsLoadedComesBackOldestFirst() {
    // vc23: "Hey Sidekick, …" said while the app started was never heard.
    val b = Backlog()
    b.add(chunk(1f))
    b.add(chunk(2f))
    val into = FloatArray(512)
    assertEquals(512, b.take(into))
    assertEquals(1f, into[0])
    assertEquals(2 * 512 - 512, b.samples)
    assertEquals(512, b.take(into))
    assertEquals(2f, into[511])
    assertNull(b.take(into))
    assertEquals(0, b.samples)
  }

  @Test
  fun keepsOnlyTheNewestWhenTheLoadIsLong() {
    val b = Backlog(maxSamples = 1024)
    for (i in 1..5) b.add(chunk(i.toFloat()))
    assertEquals(1024, b.samples)
    val into = FloatArray(512)
    b.take(into)
    assertEquals(4f, into[0])
  }

  @Test
  fun aShortChunkKeepsItsLength() {
    val b = Backlog()
    b.add(chunk(3f, 100))
    val into = FloatArray(512)
    assertEquals(100, b.take(into))
  }

  @Test
  fun catchingUpTakesInWhatTheRecorderHoldsWithoutWaiting() {
    val b = Backlog()
    b.add(chunk(1f))
    var reads = 0
    b.pull { buf ->
      reads++
      if (reads <= 2) {
        buf.fill(9f)
        buf.size
      } else 0
    }
    assertEquals(3, reads) // stopped at the first read with nothing
    assertEquals(3 * 512, b.samples)
    b.pull { -3 } // an error: nothing added
    assertEquals(3 * 512, b.samples)
    val into = FloatArray(512)
    b.take(into)
    assertEquals(1f, into[0]) // the older audio first
  }

  @Test
  fun clearDropsEverything() {
    val b = Backlog()
    b.add(chunk(1f))
    b.clear()
    assertEquals(0, b.samples)
    assertNull(b.take(FloatArray(512)))
  }
}

class TurnCutTest {
  @Test
  fun aFinishedTurnWithASegmentIsFlushed() {
    assertEquals(TurnCut.How.FLUSH, TurnCut.decide(complete = true, stillPaused = true, vadSpeech = true))
  }

  /** vc24: Smart Turn p=0.99 on a short "Yes.", the main VAD had no segment: the line is cut. */
  @Test
  fun aFinishedTurnTheMainVadNeverOpenedIsCutFromTheMic() {
    assertEquals(TurnCut.How.CUT, TurnCut.decide(complete = true, stillPaused = true, vadSpeech = false))
  }

  @Test
  fun anUnfinishedTurnOrOneThatResumedWaits() {
    assertEquals(TurnCut.How.WAIT, TurnCut.decide(complete = false, stillPaused = true, vadSpeech = false))
    assertEquals(TurnCut.How.WAIT, TurnCut.decide(complete = true, stillPaused = false, vadSpeech = true))
  }
}

class PreRollAfterWakeTest {
  private val sec = 16_000L
  private val max = 6_400 // 400 ms
  private val wakeMax = 24_000 // 1.5 s

  @Test
  fun aLineThatBeganLateAfterTheWakeWordReachesBackToTheDetectionPoint() {
    // Spotter fired at 10 s; the VAD noticed speech at 11.2 s: audio from 10 s, not 10.8 s.
    assertEquals(10 * sec, PreRoll.startAfterWake(112 * sec / 10, 0, max, 10 * sec, wakeMax))
  }

  @Test
  fun neverMoreThanTheLimitBeforeTheSpeech() {
    assertEquals(125 * sec / 10 - wakeMax, PreRoll.startAfterWake(125 * sec / 10, 0, max, 10 * sec, wakeMax))
  }

  @Test
  fun neverIntoTheLineBeforeIt() {
    assertEquals(105 * sec / 10, PreRoll.startAfterWake(112 * sec / 10, 105 * sec / 10, max, 10 * sec, wakeMax))
  }

  @Test
  fun noWakeWordOrALineBeforeItIsThePlainPreRoll() {
    assertEquals(PreRoll.start(16_000, 0, max), PreRoll.startAfterWake(16_000, 0, max, -1, wakeMax))
    assertEquals(PreRoll.start(16_000, 0, max), PreRoll.startAfterWake(16_000, 0, max, 20_000, wakeMax))
  }

  @Test
  fun aLineBeginningRightAfterTheDetectionKeepsTheUsualPreRoll() {
    // 200 ms after the spotter fired: the usual 400 ms pre-roll is already past the detection point.
    assertEquals(11 * sec - max, PreRoll.startAfterWake(11 * sec, 0, max, 11 * sec - 3_200, wakeMax))
  }
}

class PreRollFromBurstTest {
  private val sec = 16_000L

  @Test
  fun aLineReachesBackToTheFirstWordTheVadLeftOut() {
    // First heard 900 ms before the VAD's start; 300 ms of lead goes with it.
    assertEquals(10 * sec - 19_200, PreRoll.fromBurst(10 * sec - 6_400, 10 * sec, 0, 10 * sec - 14_400, 4_800, 48_000))
  }

  @Test
  fun neverIntoTheLineBeforeNorPastTheLimitNorWithoutABurst() {
    val usual = 10 * sec - 6_400
    assertEquals(9 * sec, PreRoll.fromBurst(usual, 10 * sec, 9 * sec, 8 * sec, 4_800, 48_000))
    assertEquals(7 * sec, PreRoll.fromBurst(usual, 10 * sec, 0, 2 * sec, 4_800, 48_000))
    assertEquals(usual, PreRoll.fromBurst(usual, 10 * sec, 0, -1, 4_800, 48_000))
    assertEquals(usual, PreRoll.fromBurst(usual, 10 * sec, 0, 11 * sec, 4_800, 48_000))
  }
}

class LookBackTest {
  private val sec = 16_000L
  private val max = LookBack.MS * 16

  @Test
  fun aSoftFirstWordHeardBeforeTheDetectorOpenedIsWithinReach() {
    // Opened 800 ms late, the latest seen in bench/voice/onset.py: the usual 400 ms do not reach it.
    val said = 10 * sec
    val segStart = said + 12_800
    val from = PreRoll.start(segStart, 0, PreRoll.MS * 16)
    assertTrue(from > said)
    assertTrue(LookBack.start(from, segStart, 0, -1, max) <= said)
  }

  @Test
  fun neverIntoTheLineBeforeNorSidekicksOwnVoice() {
    val from = 10 * sec - 6_400
    assertEquals(9 * sec, LookBack.start(from, 10 * sec, 9 * sec, 8 * sec, max))
    assertEquals(9 * sec + 100, LookBack.start(from, 10 * sec, 8 * sec, 9 * sec + 100, max))
    // Nothing to add: the line's own start.
    assertEquals(from, LookBack.start(from, 10 * sec, from, -1, max))
    assertEquals(0L, LookBack.start(0, 4_000, 0, -1, max))
  }

  @Test
  fun aJoinedLineKeepsWhatWasBeforeItsFirstPart() {
    val hold = TurnHold()
    hold.hold(floatArrayOf(1f), 5, false, 100, lead = floatArrayOf(9f))
    val joined = hold.join(TurnHold.Held(floatArrayOf(2f), 6, false, floatArrayOf(8f)))
    assertArrayEquals(floatArrayOf(1f, 2f), joined.audio, 0f)
    assertArrayEquals(floatArrayOf(9f), joined.lead, 0f)
  }
}

class TurnLineOutTest {
  @Test
  fun aVerdictAfterTheVadsOwnLineCutsNothingAgain() {
    val t = TurnEnd()
    repeat(20) { t.feed(0.9f) }
    val asked = (1..12).any { t.feed(0.1f) == TurnEnd.Step.CHECK }
    assertTrue(asked)
    val id = t.pause
    assertEquals(TurnCut.How.CUT, TurnCut.decide(complete = true, stillPaused = t.stillPaused(id), vadSpeech = false))
    t.lineOut()
    assertEquals(TurnCut.How.WAIT, TurnCut.decide(complete = true, stillPaused = t.stillPaused(id), vadSpeech = false))
  }
}

class SpeechBurstTest {
  private fun SpeechBurst.run(chunks: Int, p: Float, lineCut: Boolean = false): List<SpeechBurst.Ended> =
    (1..chunks).mapNotNull { feed(p, lineCut) }

  @Test
  fun aWordOfTwoTenthsThatNoLineCameOfIsFoundAfterTheVadsSilence() {
    val b = SpeechBurst()
    assertTrue(b.run(7, 0.9f).isEmpty()) // 224 ms of "Yes."
    // Not before the VAD's own silence limit and its margin have passed.
    assertTrue(b.run(23, 0.1f).isEmpty())
    val ended = b.run(2, 0.1f).single()
    assertTrue(ended.missed)
    assertEquals(224, ended.speechMs)
  }

  @Test
  fun speechThatAlreadyGotItsLineIsNotCutAgain() {
    val b = SpeechBurst()
    b.run(7, 0.9f)
    assertTrue(b.feed(0.1f, lineCut = true) == null)
    val ended = b.run(30, 0.1f).single()
    assertTrue(ended.covered)
    assertFalse(ended.missed)
  }

  @Test
  fun aBlipUnderTheMinimumIsNotAWord() {
    val b = SpeechBurst()
    b.run(3, 0.9f) // 96 ms
    // Kept a while, then dropped with a reason: never a line.
    val ended = b.run(200, 0.1f)
    assertEquals(listOf(true, false), ended.map { it.kept })
    assertTrue(ended.none { it.missed })
    assertEquals(0, b.startedAgoMs)
  }

  @Test
  fun aFirstBurstTooShortIsKeptForTheLineThatGoesOn() {
    val b = SpeechBurst()
    b.run(3, 0.9f) // 96 ms, then a pause of 1.3 s
    assertTrue(b.run(40, 0.1f).single().kept)
    b.run(4, 0.9f)
    val ended = b.run(30, 0.1f).single()
    assertTrue(ended.missed)
    assertEquals(224, ended.speechMs)
    // The line is cut from the first burst on.
    assertEquals((3 + 40 + 4 + 25) * 32, ended.spanMs)
  }

  @Test
  fun aSoftLineAfterOneSureMomentIsALine() {
    val b = SpeechBurst()
    b.run(2, 0.6f) // 64 ms
    b.run(20, 0.4f) // said quietly, under the threshold and over the quiet one
    assertTrue(b.run(30, 0.1f).single().missed)
  }

  @Test
  fun aQuestionScoredAsSpeechForAMomentOnlyIsALineWhenItsSoundGoesOn() {
    val b = SpeechBurst()
    b.run(3, 0.6f) // 96 ms
    // Then 1.2 s said just as loud, scored low: not ended in the middle of it.
    assertTrue((1..38).mapNotNull { b.feed(0.2f, lineCut = false, loud = true) }.isEmpty())
    assertTrue(b.run(30, 0.1f).single().missed)
  }

  @Test
  fun aShortLoudNoiseOrALoudOneNeverScoredAsSpeechIsNotALine() {
    val b = SpeechBurst()
    b.run(2, 0.6f)
    (1..18).forEach { b.feed(0.2f, lineCut = false, loud = true) } // a squeak of 0.6 s
    assertTrue(b.run(200, 0.1f).none { it.missed })
    (1..60).forEach { assertTrue(b.feed(0.3f, lineCut = false, loud = true) == null) }
    assertEquals(0, b.waitingMs)
  }

  @Test
  fun theRoomsOwnSoundIsNotLoudAndSpeechOverItIs() {
    val room = RoomLevel()
    repeat(100) { assertFalse(room.loud(0.002f)) }
    repeat(90) { assertTrue(room.loud(0.02f)) } // three seconds of it
    assertFalse(room.loud(0.002f))
    assertFalse(RoomLevel().loud(0.0005f))
  }

  @Test
  fun twoKnocksAreNotALine() {
    val b = SpeechBurst()
    b.run(2, 0.9f)
    b.run(30, 0.1f)
    b.run(2, 0.9f)
    assertTrue(b.run(200, 0.1f).none { it.missed })
  }

  @Test
  fun aBurstDoesNotEndWhileTheMainVadIsInSpeech() {
    val b = SpeechBurst()
    b.run(2, 0.9f)
    assertTrue((1..60).mapNotNull { b.feed(0.1f, lineCut = false, vadSpeech = true) }.isEmpty())
    b.feed(0.1f, lineCut = true)
    assertTrue(b.run(30, 0.1f).single().covered)
  }

  @Test
  fun aLineCutAfterAKeptBurstTakesItAlong() {
    val b = SpeechBurst()
    b.run(3, 0.9f)
    b.run(30, 0.1f)
    b.feed(0.1f, lineCut = true)
    assertEquals(34 * 32, b.startedAgoMs) // for the line being handled now
    b.feed(0.1f, lineCut = false)
    assertEquals(0, b.startedAgoMs)
  }

  @Test
  fun aPauseInsideASentenceDoesNotEndTheBurst() {
    val b = SpeechBurst()
    b.run(10, 0.9f)
    assertTrue(b.run(15, 0.1f).isEmpty()) // 480 ms of quiet, then speech again
    assertTrue(b.run(10, 0.9f).isEmpty())
    val ended = b.run(30, 0.1f).single()
    assertEquals(640, ended.speechMs)
  }

  @Test
  fun speechStillWithoutALineIsKnownWhenTheWindowCloses() {
    val b = SpeechBurst()
    assertEquals(0, b.waitingMs)
    b.run(10, 0.9f)
    assertEquals(320, b.waitingMs)
    b.feed(0.9f, lineCut = true)
    assertEquals(0, b.waitingMs)
  }

  @Test
  fun quietBeforeAnySpeechIsNothing() {
    val b = SpeechBurst()
    assertTrue(b.run(100, 0.05f).isEmpty())
    assertFalse(b.began)
  }

  @Test
  fun theChunkThatBeginsABurstSaysSo() {
    val b = SpeechBurst()
    b.feed(0.1f, false)
    assertFalse(b.began)
    b.feed(0.8f, false)
    assertTrue(b.began)
    b.feed(0.8f, false)
    assertFalse(b.began)
  }
}

class VoiceStuckTest {
  @Test
  fun aSentenceWithNoReportForLongIsStuckButAFreshOneIsNot() {
    assertFalse(VoiceStuck.stuck(1, 1_000, 5_000, VoiceStuck.LIMIT_MS))
    assertTrue(VoiceStuck.stuck(1, 1_000, 1_000 + VoiceStuck.LIMIT_MS + 1, VoiceStuck.LIMIT_MS))
    assertFalse(VoiceStuck.stuck(0, 0, 1_000_000, VoiceStuck.LIMIT_MS))
  }
}
