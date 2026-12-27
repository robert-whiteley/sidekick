package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WakeWatchTest {
  private fun WakeWatch.run(chunks: Int, rms: Float, p: Float = 0.1f, inSpeech: Boolean = false) =
    repeat(chunks) {
      chunk(rms, p)
      detector(inSpeech)
    }

  @Test
  fun nothingIsSaidWithoutAWakeWord() {
    val w = WakeWatch()
    w.run(100, 0.1f)
    w.line()
    assertNull(w.end(5_000))
  }

  @Test
  fun aWindowWithSoundButNoSpeechFoundSaysSo() {
    val w = WakeWatch()
    w.run(60, 0.1f)
    w.wake(1_000)
    w.run(250, 0.01f, p = 0.12f)
    assertEquals(
      "after the wake word: 8000 ms of audio in 8010 ms, 0 ms of it zeros, all listened to; " +
        "loudest -39 dBFS (wake word -19); speech check's highest 0.12; detector in speech 0 ms; 0 line(s)",
      w.end(9_010),
    )
  }

  @Test
  fun audioThatWentSilentIsCounted() {
    val w = WakeWatch()
    w.run(60, 0.1f)
    w.wake(0)
    w.run(50, 0f)
    assertTrue(w.end(1_600)!!.contains("1600 ms of audio in 1600 ms, 1600 ms of it zeros"))
  }

  @Test
  fun audioTheLoopSkippedIsCountedWithItsReason() {
    val w = WakeWatch()
    w.wake(0)
    repeat(10) {
      w.chunk(0.1f, 0.9f)
      w.skipped("push-to-talk")
    }
    assertTrue(w.end(320)!!.contains("320 ms not listened to (push-to-talk)"))
  }

  @Test
  fun speechAndLinesAreCountedAndAnotherWakeWordStartsAfresh() {
    val w = WakeWatch()
    w.wake(0)
    w.run(10, 0.1f, p = 0.9f, inSpeech = true)
    w.line()
    assertTrue(w.end(320)!!.endsWith("speech check's highest 0.90; detector in speech 320 ms; 1 line(s)"))
    assertFalse(w.on)
    w.wake(1_000)
    assertTrue(w.end(1_000)!!.endsWith("speech check's highest not run; detector in speech 0 ms; 0 line(s)"))
  }

  @Test
  fun theWakeWordsLevelIsFromTheLastTwoSecondsOnly() {
    val w = WakeWatch()
    w.run(10, 1f)
    w.run(WakeWatch.BEFORE_MS / BargeIn.CHUNK_MS, 0.001f)
    w.wake(0)
    assertTrue(w.end(0)!!.contains("(wake word -59)"))
  }
}
