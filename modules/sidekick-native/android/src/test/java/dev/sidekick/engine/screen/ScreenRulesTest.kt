package dev.sidekick.engine.screen

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenRulesTest {
  @Test
  fun packagesMatchExactlyOrByStarPrefix() {
    assertTrue(ScreenRules.matches("com.monzo.android", "com.monzo*"))
    assertTrue(ScreenRules.matches("com.dashlane", "com.dashlane"))
    assertFalse(ScreenRules.matches("com.dashlane.beta", "com.dashlane"))
    assertFalse(ScreenRules.matches("", "com.x*"))
  }

  @Test
  fun sidekickTheLockScreenAndSystemSecurityAreNeverRead() {
    assertTrue(ScreenRules.excluded("app.ondevice.sidekick", emptyList()))
    assertTrue(ScreenRules.excluded("com.android.systemui", emptyList()))
    assertTrue(ScreenRules.excluded(null, emptyList()))
    assertFalse(ScreenRules.excluded("com.example.news", emptyList()))
    assertTrue(ScreenRules.excluded("com.example.news", listOf("com.example.*")))
  }

  @Test
  fun passwordHiddenAndSensitiveNodesAreSkipped() {
    assertTrue(ScreenRules.skipNode(password = true, visible = true, dataSensitive = false))
    assertTrue(ScreenRules.skipNode(password = false, visible = false, dataSensitive = false))
    assertTrue(ScreenRules.skipNode(password = false, visible = true, dataSensitive = true))
    assertFalse(ScreenRules.skipNode(password = false, visible = true, dataSensitive = false))
  }

  @Test
  fun theTextIsCappedAndRepeatsAreDropped() {
    val out = StringBuilder()
    assertTrue(ScreenRules.append(out, null, "Hello"))
    assertTrue(ScreenRules.append(out, "Hello", "Hello"))
    assertEquals("Hello\n", out.toString())
    val big = "x".repeat(ScreenRules.MAX_CHARS)
    assertFalse(ScreenRules.append(out, "Hello", big))
  }

  @Test
  fun memoryNeedsItsOwnSwitchNoPauseAnUnlockedScreenAndAnAllowedApp() {
    val ok = { memory: Boolean, until: Long, interactive: Boolean, locked: Boolean, pkg: String ->
      ScreenRules.mayRemember(memory, until, 1000L, interactive, locked, pkg, listOf("com.bank*"))
    }
    assertTrue(ok(true, 0L, true, false, "com.news"))
    assertFalse(ok(false, 0L, true, false, "com.news"))
    assertFalse(ok(true, 2000L, true, false, "com.news"))
    assertFalse(ok(true, 0L, false, false, "com.news"))
    assertFalse(ok(true, 0L, true, true, "com.news"))
    assertFalse(ok(true, 0L, true, false, "com.bank.app"))
  }
}
