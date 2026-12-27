package dev.sidekick.engine.camera

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PipelineMeterTest {
  private class F(val name: String, val sig: FloatArray?, val sharp: Float)

  private fun grid(v: Float) = FloatArray(16) { v }

  @Test fun theModelIsShownOneFrameOfEachScene() {
    val still = grid(0.1f)
    val moved = FloatArray(16) { if (it < 8) 0.5f else -0.3f }
    val frames =
      listOf(
        F("a", still, 1f),
        F("b", still, 3f), // same scene, sharper: stands for it
        F("c", still, 2f),
        F("d", moved, 1f), // the scene changed
        F("e", moved, 1f),
      )
    val out = SceneSkip.distinct(frames, { it.sig }, { it.sharp })
    assertEquals(listOf("b", "d"), out.map { it.name })
  }

  @Test fun aSmallChangeIsANewSceneAndAFrameWithNoSignatureIsKept() {
    val a = grid(0f)
    // One block of sixteen changed: a small thing came into view.
    val b = FloatArray(16) { if (it == 0) 0.2f else 0f }
    val out = SceneSkip.distinct(listOf(F("a", a, 1f), F("b", b, 1f), F("n", null, 1f), F("n2", null, 1f)), { it.sig }, { it.sharp })
    assertEquals(listOf("a", "b", "n", "n2"), out.map { it.name })
    assertEquals(emptyList<F>(), SceneSkip.distinct(emptyList<F>(), { it.sig }, { it.sharp }))
  }

  /** A 160×120 picture of a wall with a dark edge, with each pixel's own [noise] (grey levels) from [seed]. */
  private fun wall(seed: Long, noise: Double = 4.0, exposure: Int = 0, cup: Boolean = false): IntArray {
    val r = java.util.Random(seed)
    return IntArray(160 * 120) {
      val x = it % 160
      val y = it / 160
      val base = if (cup && x in 60 until 72 && y in 50 until 64) 90 else if (x < 40) 60 else 150
      (base + exposure + r.nextGaussian() * noise).toInt().coerceIn(0, 255)
    }
  }

  private fun cells(luma: IntArray) = SceneCells.of(luma, 160, 120)

  @Test fun aStillSceneIsTheSameThroughTheCamerasNoiseAndExposure() {
    val first = cells(wall(1))
    for (seed in 2L..40L) assertTrue("frame $seed", SceneCells.same(first, cells(wall(seed))))
    assertTrue(SceneCells.same(first, cells(wall(50, exposure = 8))))
    // What the encoder does on it: one frame every 8 s for a minute, most of them not encoded.
    var encodedAt = -1L
    var reused = 0
    for (i in 0L..7L) {
      val same = encodedAt >= 0 && SceneCells.same(first, cells(wall(100 + i)))
      if (IndexPace.reuseVector(same, i * 9_000 - encodedAt, false)) reused++ else encodedAt = i * 9_000
    }
    assertTrue("reused $reused of 8", reused >= 6)
  }

  @Test fun aSmallThingPutDownIsAnotherScene() {
    assertEquals(false, SceneCells.same(cells(wall(1)), cells(wall(2, cup = true))))
  }

  @Test fun nothingToCompareIsNeverTheSame() {
    assertEquals(false, SceneCells.same(null, cells(wall(1))))
    assertEquals(false, SceneCells.same(FloatArray(0), FloatArray(0)))
    assertEquals(false, SceneCells.same(cells(wall(1)), SceneCells.of(IntArray(80 * 60), 80, 60)))
    assertEquals(0, SceneCells.of(IntArray(9), 3, 3).size)
  }

  @Test fun theLineComesOnceAMinuteWithEachStagesRate() {
    val m = PipelineMeter(periodMs = 60_000)
    assertNull(m.lineIfDue(0, 0, 15))
    for (i in 0 until 600) m.frameSeen(i * 100L, 1_000)
    repeat(30) { m.frameKept() }
    repeat(20) { m.encoded(300) }
    repeat(10) { m.reused() }
    m.forModel(4, 3)
    repeat(900) { m.videoFrame(10_000) }
    assertNull(m.lineIfDue(59_000, 20_000, 15))
    val line = m.lineIfDue(60_000, 31_000, 15)!!
    assertTrue(line, line.startsWith("[camera-meter] 60 s: camera 10.00 fps, kept 0.50 fps, "))
    assertTrue(line, line.contains("picture encoder 0.33 fps busy 10.0% avg 300 ms"))
    assertTrue(line, line.contains("unchanged not encoded 0.17 fps"))
    assertTrue(line, line.contains("question frames 4 asked 3 same scene skipped"))
    assertTrue(line, line.contains("video 15.00/15 fps 1200 kbit/s"))
    assertTrue(line, line.endsWith("cpu 50% of a core"))
    // A new period starts at the next frame; nothing is said without frames.
    assertNull(m.lineIfDue(200_000, 40_000, 15))
    m.frameSeen(200_000, 40_000)
    assertTrue(m.lineIfDue(260_000, 40_000, 0)!!.contains("video off"))
  }
}
