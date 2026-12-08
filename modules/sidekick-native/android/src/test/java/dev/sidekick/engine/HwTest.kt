package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class HwTest {
  private class Mem : BackendGuard.Store {
    val m = HashMap<String, String>()
    override fun get(key: String) = m[key]
    override fun put(key: String, value: String?) {
      if (value == null) m.remove(key) else m[key] = value
    }
  }

  @Test
  fun lineHoldsOnlyLabelsAndNumbers() {
    assertEquals("[hw] llm backend=gpu init=4115ms", Hw.line("llm", "backend" to "gpu", "init" to "4115ms"))
    assertEquals("[hw] ocr", Hw.line("ocr"))
    assertEquals("12.3", Hw.rate(12.34))
    assertEquals("-", Hw.rate(0.0))
  }

  @Test
  fun aBackendThatKilledTheAppIsSkippedOnThatBuildOnly() {
    val s = Mem()
    val g = BackendGuard(s, "b1")
    g.starting("gpu")
    // The process dies here; the next start settles it.
    val next = BackendGuard(s, "b1")
    next.settleCrash()
    assertTrue(next.isBad("gpu"))
    assertFalse(next.isBad("cpu"))
    assertFalse(BackendGuard(s, "b2").isBad("gpu")) // a new build tries again
  }

  @Test
  fun aFinishedTryLeavesNothingBad() {
    val s = Mem()
    val g = BackendGuard(s, "b1")
    g.starting("gpu")
    g.finished()
    g.settleCrash()
    assertFalse(g.isBad("gpu"))
    assertNull(s.get(BackendGuard.TRYING))
  }

  @Test
  fun cpuIsNeverMarked() {
    val s = Mem()
    val g = BackendGuard(s, "b1")
    g.starting("cpu")
    assertNull(s.get(BackendGuard.TRYING))
  }

  @Test
  fun gpuNamesComeFromTheLibraryList() {
    val text = "# comment\nlibOpenCL.so\nlibvulkan.so nopreload\nlibc.so\n\nlibOpenCL-pixel.so\n"
    assertEquals(listOf("libOpenCL.so", "libvulkan.so", "libOpenCL-pixel.so"), GpuProbe.gpuNames(text))
  }
}
