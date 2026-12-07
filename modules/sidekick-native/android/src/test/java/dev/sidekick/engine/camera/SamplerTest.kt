package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SamplerTest {
  private val w = 32
  private val h = 18

  /** A scene made of [seed]: the same seed is the same scene (a different one differs a lot). */
  private fun scene(seed: Int) = IntArray(w * h) { ((it * 37 + seed * 101) % 200) + 20 }

  private fun boxBlur(src: IntArray): IntArray =
    IntArray(src.size) { i ->
      val x = i % w
      val y = i / w
      var s = 0
      var n = 0
      for (dy in -1..1) for (dx in -1..1) {
        val xx = x + dx
        val yy = y + dy
        if (xx in 0 until w && yy in 0 until h) {
          s += src[yy * w + xx]
          n++
        }
      }
      s / n
    }

  private fun sample(at: Long, luma: IntArray, sharp: Float = Quality.sharpness(luma, w, h), tag: String = "x") =
    Sample(at, sharp, Quality.dark(luma), 0f, FrameDedupe.signature(luma), tag)

  private fun sampler() = FrameSampler<String>(FrameDedupe(threshold = 0.04f, maxGapMs = 60_000), windowMs = 2_000)

  // --- quality numbers --------------------------------------------------------------------

  @Test fun sharpnessIsHigherForSharpThanBlurred() {
    val sharp = IntArray(w * h) { if ((it % w + it / w) % 2 == 0) 220 else 30 }
    val blurred = boxBlur(boxBlur(sharp))
    assertTrue(Quality.sharpness(sharp, w, h) > Quality.sharpness(blurred, w, h) * 4)
    assertEquals(0f, Quality.sharpness(IntArray(w * h) { 100 }, w, h), 0f)
    assertEquals(0f, Quality.sharpness(IntArray(4), 2, 2), 0f)
  }

  @Test fun darkAndMotionNumbers() {
    assertEquals(1f, Quality.dark(IntArray(10) { 0 }), 0.001f)
    assertEquals(0f, Quality.dark(IntArray(10) { 255 }), 0.001f)
    assertEquals(0.5f, Quality.dark(IntArray(10) { 127 }), 0.01f)
    val a = FrameDedupe.signature(scene(1))
    assertEquals(0f, Quality.motion(null, a), 0f)
    assertEquals(0f, Quality.motion(a, a), 0f)
    val b = FrameDedupe.signature(scene(2))
    assertTrue(Quality.motion(a, b) > 0.2f)
    assertTrue(Quality.motion(a, b) <= 1f)
  }

  // --- the sampler ------------------------------------------------------------------------

  @Test fun theSharpestFrameOfAWindowIsTheOneKept() {
    val s = sampler()
    // Same scene all along (the 32x18 grid cannot tell blur from sharp); the sharpness numbers
    // differ: the blurred frame comes first (walking), a sharp one 600 ms later.
    val sharp = scene(1)
    val blurred = scene(1)
    assertNull(s.offer(sample(0, blurred, sharp = 10f, tag = "blur")).keep)
    val second = s.offer(sample(600, sharp, sharp = 100f, tag = "sharp"))
    assertEquals("blurred", second.reason)
    assertEquals(listOf("blur"), second.dropped.map { it.payload })
    // A third, blurrier frame does not take its place.
    val third = s.offer(sample(1_200, blurred, sharp = 20f, tag = "late"))
    assertEquals("repeat", third.reason)
    // The window closes by time: the sharp one is the memory.
    assertNull(s.flushDue(1_900))
    assertEquals("sharp", s.flushDue(2_000)?.payload)
    assertNull(s.flushDue(5_000))
  }

  @Test fun aBlurredFrameNeverBeatsASharpOneNearIt() {
    val s = sampler()
    s.offer(sample(0, scene(1), sharp = 100f, tag = "sharp"))
    val r = s.offer(sample(500, scene(1), sharp = 15f, tag = "blur"))
    assertEquals("repeat", r.reason)
    assertEquals("sharp", s.flushAll()?.payload)
  }

  @Test fun aSlightlySharperFrameDoesNotSwapTheWindow() {
    val s = sampler()
    s.offer(sample(0, scene(1), sharp = 100f, tag = "a"))
    // 10 % sharper is under the 1.2 gain: not worth swapping.
    assertEquals("repeat", s.offer(sample(400, scene(1), sharp = 110f, tag = "b")).reason)
    assertEquals("a", s.flushAll()?.payload)
  }

  @Test fun aNewSceneClosesTheWindowAndOpensTheNext() {
    val s = sampler()
    assertNull(s.offer(sample(0, scene(1), tag = "one")).keep)
    val r = s.offer(sample(500, scene(2), tag = "two"))
    assertEquals("one", r.keep?.payload)
    assertNull(r.reason)
    assertEquals("two", s.flushAll()?.payload)
    assertEquals(2, s.kept)
  }

  @Test fun anOldWindowGivesItsFrameWhenTheNextOneArrives() {
    val s = sampler()
    s.offer(sample(0, scene(1), tag = "first"))
    // 2.5 s later, same scene: the first window closes; the new frame is a repeat of the last kept.
    val r = s.offer(sample(2_500, scene(1), tag = "next"))
    assertEquals("first", r.keep?.payload)
    assertEquals("repeat", r.reason)
    assertNull(s.flushAll())
  }

  @Test fun aStillSceneStillGetsAKeyframeAtTheMaxGap() {
    val s = FrameSampler<String>(FrameDedupe(0.04f, maxGapMs = 10_000), windowMs = 1_000)
    s.offer(sample(0, scene(1), tag = "a"))
    assertEquals("a", s.flushDue(1_000)?.payload)
    assertEquals("repeat", s.offer(sample(5_000, scene(1), tag = "b")).reason)
    s.offer(sample(10_000, scene(1), tag = "c"))
    assertEquals("c", s.flushDue(11_000)?.payload)
  }

  @Test fun theWakeMarkKeepsAFrameEvenForARepeat() {
    val s = sampler()
    s.offer(sample(0, scene(1), tag = "a"))
    assertEquals("a", s.flushDue(2_000)?.payload)
    // Nothing changed after that, so these are repeats...
    assertEquals("repeat", s.offer(sample(3_000, scene(1), tag = "r1")).reason)
    // ...until the wake word: the next frame within a second is kept anyway.
    s.pin(10_000)
    val r = s.offer(sample(10_200, scene(1), sharp = 50f, tag = "wake"))
    assertNull(r.reason)
    val kept = s.flushDue(12_200)
    assertEquals("wake", kept?.payload)
    assertTrue(kept!!.pinned)
  }

  @Test fun aWakeMarkOnAnOpenWindowPinsIt() {
    val s = sampler()
    s.offer(sample(0, scene(1), sharp = 10f, tag = "a"))
    s.pin(300)
    // The window's frame is pinned; a sharper repeat takes its place and stays pinned.
    s.offer(sample(600, scene(1), sharp = 1_000f, tag = "sharper"))
    val kept = s.flushAll()
    assertEquals("sharper", kept?.payload)
    assertTrue(kept!!.pinned)
  }

  @Test fun theWakeMarkPinsOnlyNearItsTime() {
    val s = sampler()
    s.offer(sample(0, scene(1), tag = "a"))
    assertNotNull(s.flushDue(2_000))
    s.pin(10_000)
    assertEquals("repeat", s.offer(sample(20_000, scene(1), tag = "far")).reason)
  }

  @Test fun resetForgetsEverything() {
    val s = sampler()
    s.offer(sample(0, scene(1), tag = "a"))
    s.reset()
    assertNull(s.flushAll())
    assertNull(s.offer(sample(100, scene(1), tag = "b")).reason)
  }

  @Test fun countsKeptAndDroppedByReason() {
    val s = sampler()
    s.offer(sample(0, scene(1), sharp = 10f))
    s.offer(sample(300, scene(1), sharp = 100f)) // blurred -> replaced
    s.offer(sample(600, scene(1), sharp = 100f)) // repeat
    s.flushAll()
    assertEquals(1, s.kept)
    assertEquals(1, s.droppedBlurred)
    assertEquals(1, s.droppedRepeat)
    assertFalse(s.droppedRepeat == 0)
  }

  // --- the ring ---------------------------------------------------------------------------

  @Test fun theRingKeepsExactlyTheLastThirtySeconds() {
    val r = FrameRing<String>(windowMs = 30_000, maxBytes = 1_000_000)
    val gone = ArrayList<Long>()
    for (i in 0..99) r.add(i * 1_000L, 1_000, 1f, "f$i").forEach { gone.add(it.at) }
    val kept = r.snapshot().map { it.at }
    // Everything up to 30 s old (both ends inclusive).
    assertEquals(69_000L, kept.first())
    assertEquals(99_000L, kept.last())
    assertEquals(31, kept.size)
    assertEquals(kept.sorted(), kept)
    assertEquals(69, gone.size)
    assertEquals(gone.sorted(), gone)
  }

  @Test fun theRingIsBoundedInBytes() {
    // 8 MB of the plan: 100 KB frames at 2 fps for 30 s is 6 MB, under the cap.
    val r = FrameRing<Unit>()
    for (i in 0 until 400) r.add(i * 500L, 100 * 1024, 1f, Unit)
    assertTrue(r.totalBytes() <= 8L * 1024 * 1024)
    assertEquals(61, r.size())
    // A burst of big frames is cut by bytes, newest kept.
    val big = FrameRing<Unit>(windowMs = 30_000, maxBytes = 1_000)
    for (i in 0 until 10) big.add(i * 100L, 400, 1f, Unit)
    assertEquals(2, big.size())
    assertEquals(900L, big.snapshot().last().at)
  }

  @Test fun theNewestFrameIsNeverEvictedEvenIfItAloneIsOverTheCap() {
    val r = FrameRing<Unit>(windowMs = 30_000, maxBytes = 100)
    r.add(0, 500, 1f, Unit)
    assertEquals(1, r.size())
  }

  @Test fun latestAndBetween() {
    val r = FrameRing<String>()
    for (i in 0 until 10) r.add(i * 1_000L, 10, 1f, "f$i")
    assertEquals(listOf("f7", "f8", "f9"), r.latest(3).map { it.payload })
    assertEquals(listOf("f2", "f3", "f4"), r.between(2_000, 4_000).map { it.payload })
    assertTrue(r.latest(0).isEmpty())
  }

  @Test fun framesForAQuestionComeFromAroundTheWakeNotFromTheAnswerTime() {
    val r = FrameRing<String>()
    // 1 frame per second for 30 s; the wake word was at 12 s; now (the answer starts) is 30 s.
    for (i in 0..29) r.add(i * 1_000L, 10, 1f, "f$i")
    val picks = r.around(12_000, 3).map { it.at }
    assertEquals(3, picks.size)
    assertTrue(picks.all { it in 10_500..18_000 })
    assertEquals(picks.sorted(), picks)
    // Spread, not three neighbours.
    assertTrue(picks.last() - picks.first() >= 3_000)
  }

  @Test fun theSharpestFrameOfEachPartWins() {
    val r = FrameRing<String>()
    for (i in 0..9) r.add(i * 1_000L, 10, if (i == 3 || i == 8) 100f else 1f, "f$i")
    val picks = r.around(2_000, 2, beforeMs = 2_000, afterMs = 7_000).map { it.payload }
    // Window 0..9 s in two parts: 0..4.5 and 4.5..9; sharp ones are f3 and f8.
    assertEquals(listOf("f3", "f8"), picks)
  }

  @Test fun fewerFramesThanAskedAreFilledWithTheNearestOthers() {
    val r = FrameRing<String>()
    r.add(0, 10, 1f, "old")
    r.add(20_000, 10, 1f, "new")
    r.add(21_000, 10, 1f, "newer")
    val picks = r.around(21_000, 3).map { it.payload }
    assertEquals(listOf("old", "new", "newer"), picks)
    assertEquals(emptyList<String>(), FrameRing<String>().around(0, 3).map { it.payload })
    assertTrue(r.around(0, 0).isEmpty())
  }

  @Test fun aLiveLookGetsTheSharpestRecentFramesNotJustTheNewest() {
    val r = FrameRing<String>()
    // Frames each half second; the newest two are blurred (a moving hand), f16 a second older is sharp.
    for (i in 0..19) r.add(i * 500L, 10, if (i == 16) 100f else if (i >= 18) 2f else 10f, "f$i")
    assertEquals(listOf("f16"), r.sharpest(1, 9_500).map { it.payload })
    val two = r.sharpest(2, 9_500).map { it.payload }
    assertTrue("f16" in two && "f18" !in two && "f19" !in two)
    // Older than the window is not considered; too few recent frames are filled with the newest.
    val few = FrameRing<String>()
    few.add(0, 10, 50f, "old")
    few.add(20_000, 10, 1f, "new")
    assertEquals(listOf("old", "new"), few.sharpest(2, 20_000).map { it.payload })
    assertTrue(few.sharpest(0, 0).isEmpty())
  }

  @Test fun aLiveLookShowsWhatIsInViewNowNotASharperSceneSecondsBefore() {
    val r = FrameRing<String>()
    // A sign (sharp text) 3 s and 5 s ago, then plain grass and sky (few edges) now.
    r.add(4_000, 10, 90f, "sign")
    r.add(6_000, 10, 95f, "sign2")
    r.add(9_000, 10, 8f, "grass")
    assertEquals(listOf("grass"), r.sharpest(1, 9_000).map { it.payload })
  }

  @Test
  fun lowPowerProfileAnalysesASmallerPictureAndKeepsOneFramePerLongerWindow() {
    assertEquals(1280 to 960, CaptureProfile.analysisSize(false))
    assertEquals(640 to 480, CaptureProfile.analysisSize(true))
    assertTrue(CaptureProfile.windowMs(true) > CaptureProfile.windowMs(false))
    assertEquals(FrameSampler<Int>().windowMs, CaptureProfile.windowMs(false))
    // The config reads the flag from JS, off unless asked.
    assertFalse(CaptureConfig.from(emptyMap()).lowPower)
    assertTrue(CaptureConfig.from(mapOf("lowPower" to true, "videoHeight" to 480, "videoBitrate" to 600_000)).lowPower)
    assertEquals(600_000, CaptureConfig.from(mapOf("videoBitrate" to 600_000)).videoBitrate)
  }
}
