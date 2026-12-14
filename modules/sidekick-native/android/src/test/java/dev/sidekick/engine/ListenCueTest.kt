package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ListenCueTest {
  // AudioManager.RINGER_MODE_* : SILENT 0, VIBRATE 1, NORMAL 2 (android.jar is not on the JVM test path)
  @Test
  fun soundOnlyWhenTheRingerIsOnAndNotDisturbIsOff() {
    assertEquals(ListenCueLogic.How.TONE, ListenCueLogic.how(2, 1, true))
    assertEquals(ListenCueLogic.How.TONE, ListenCueLogic.how(2, 0, true))
    assertEquals(ListenCueLogic.How.BUZZ, ListenCueLogic.how(0, 1, true))
    assertEquals(ListenCueLogic.How.BUZZ, ListenCueLogic.how(1, 1, true))
    assertEquals(ListenCueLogic.How.BUZZ, ListenCueLogic.how(2, 3, true))
    assertEquals(ListenCueLogic.How.NONE, ListenCueLogic.how(2, 1, false))
  }

  @Test
  fun theToneIsShortQuietAndEndsAtSilence() {
    for (k in listOf("start", "stop", "turn")) {
      val s = ListenCueLogic.samples(k)
      assertTrue(s.size * 1000 / ListenCueLogic.RATE <= 110)
      assertTrue(s.maxOf { kotlin.math.abs(it.toInt()) } < 0.2 * Short.MAX_VALUE)
      assertTrue(kotlin.math.abs(s.last().toInt()) < 600)
    }
    assertTrue(ListenCueLogic.samples("nope").isEmpty())
  }
}
