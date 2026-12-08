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
}
