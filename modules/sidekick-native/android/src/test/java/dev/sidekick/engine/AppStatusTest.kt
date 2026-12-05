package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Test

class AppStatusTest {
  @Test
  fun readsMemoryNowAndPeak() {
    val text = "Name:\tsidekick\nVmPeak:\t 9000000 kB\nVmHWM:\t 3145728 kB\nVmRSS:\t 1048576 kB\nThreads:\t80\n"
    assertEquals(1048576L * 1024 to 3145728L * 1024, AppStatus.parseProcStatus(text))
  }

  @Test
  fun missingLinesAreMinusOne() {
    assertEquals(-1L to -1L, AppStatus.parseProcStatus("Name:\tx\n"))
    assertEquals(-1L to -1L, AppStatus.parseProcStatus("VmRSS:\tmany kB\n"))
  }
}
