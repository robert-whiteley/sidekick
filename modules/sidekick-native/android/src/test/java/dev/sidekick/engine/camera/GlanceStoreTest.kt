package dev.sidekick.engine.camera

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class GlanceStoreTest {
  private fun dir(): File = Files.createTempDirectory("glance").toFile()
  private val still = FloatArray(576) { (it % 7) / 10f }
  private val other = FloatArray(576) { (it % 5) / 4f }

  @Test
  fun oneASecondWithTheChangeInTheName() {
    val s = GlanceStore(dir())
    assertTrue(s.due(1_000))
    s.add(1_000, still, ByteArray(100), 5)
    assertFalse(s.due(1_500))
    assertTrue(s.due(2_000))
    s.add(2_000, still, ByteArray(100), 5)
    s.add(3_000, other, ByteArray(100), 5)
    val g = s.between(0, 10_000)
    assertEquals(listOf(1_000L, 2_000L, 3_000L), g.map { it.at })
    // The first has nothing before it (all new), the second is the same view, the third changed.
    assertEquals(1f, g[0].change, 0.001f)
    assertEquals(0f, g[1].change, 0.001f)
    assertTrue(g[2].change > 0.02f)
    assertEquals(3L, s.written)
    assertEquals(300L, s.bytes)
  }

  @Test
  fun keepsAnHourOnly() {
    val s = GlanceStore(dir(), keepMs = 10_000)
    s.add(1_000, still, ByteArray(10), 1)
    s.add(70_000, still, ByteArray(10), 1)
    assertEquals(listOf(70_000L), s.between(0, Long.MAX_VALUE).map { it.at })
  }

  @Test
  fun parsesOnlyItsOwnNames() {
    val g = GlanceStore.parse("12_34.jpg")!!
    assertEquals(12L, g.at)
    assertEquals(0.034f, g.change, 0.0001f)
    assertEquals(null, GlanceStore.parse("12.jpg"))
    assertEquals(null, GlanceStore.parse("12_34.jpg.tmp"))
  }

  @Test
  fun aNewViewGetsAVectorAndTheGlancesAreSearchedByIt() {
    val s = GlanceStore(dir())
    s.add(1_000, still, ByteArray(10), 1)
    assertTrue(s.wantVector(1_000, still))
    // The same view again, or too soon: no vector.
    s.add(2_000, other, ByteArray(10), 1)
    assertFalse(s.wantVector(2_000, other))
    s.add(4_000, still, ByteArray(10), 1)
    assertFalse(s.wantVector(4_000, still))
    s.add(6_000, other, ByteArray(10), 1)
    assertTrue(s.wantVector(6_000, other))
    assertEquals(2, s.waiting())
    // Taken oldest first, within a span when given.
    assertEquals(6_000L, s.nextWanted(5_500, 7_000)!!.at)
    assertEquals(1_000L, s.nextWanted()!!.at)
    assertEquals(null, s.nextWanted())
    s.putVector(1_000, intArrayOf(127, 0, 0))
    s.putVector(6_000, intArrayOf(0, 127, 0))
    val near = s.nearest(floatArrayOf(0.1f, 0.9f, 0f), 0, 10_000, 5)
    assertEquals(listOf(6_000L, 1_000L), near.map { it.first.at })
    assertTrue(near[0].second > 0.9f)
    assertEquals(listOf(1_000L), s.nearest(floatArrayOf(1f, 0f, 0f), 0, 2_000, 5).map { it.first.at })
    assertEquals(2L, s.vectors)
  }

  @Test
  fun vectorsGoWithTheirGlances() {
    val d = dir()
    val s = GlanceStore(d, keepMs = 10_000)
    s.add(1_000, still, ByteArray(10), 1)
    s.putVector(1_000, intArrayOf(1, 2, 3))
    s.add(70_000, other, ByteArray(10), 1)
    assertTrue(java.io.File(d, "70000_1000.jpg").exists() || d.list()!!.any { it.startsWith("70000_") })
    assertFalse(java.io.File(d, "1000.v2").exists())
  }
}
