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
    // One cell of sixteen moved: mean difference 0.0125, motion 0.06, over the same-scene line.
    val b = FloatArray(16) { if (it == 0) 0.2f else 0f }
    val out = SceneSkip.distinct(listOf(F("a", a, 1f), F("b", b, 1f), F("n", null, 1f), F("n2", null, 1f)), { it.sig }, { it.sharp })
    assertEquals(listOf("a", "b", "n", "n2"), out.map { it.name })
    assertEquals(emptyList<F>(), SceneSkip.distinct(emptyList<F>(), { it.sig }, { it.sharp }))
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
