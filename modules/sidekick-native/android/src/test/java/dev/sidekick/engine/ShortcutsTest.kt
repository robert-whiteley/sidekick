package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ShortcutsTest {
  @Test
  fun askMicCameraInterpreterComeFirst() {
    assertEquals(listOf("ask", "mic", "camera", "interpreter"), AppShortcuts.shown(4).map { it.id })
  }

  @Test
  fun everyShortcutHasItsOwnIdAndLabels() {
    val all = AppShortcuts.all
    assertEquals(all.size, all.map { it.id }.toSet().size)
    assertEquals(all.size, all.map { it.short }.toSet().size)
    // Android cuts a short label after about 10 characters and a long one after about 25.
    assertTrue(all.all { it.short.length <= 13 && it.long.length <= 25 })
  }

  @Test
  fun linksCarryOnlyAnEntryKind() {
    for (s in AppShortcuts.all) assertTrue(Regex("sidekick://\\?entry=[a-z]+").matches(AppShortcuts.link(s)))
    assertEquals("sidekick://?entry=listen", AppShortcuts.link(AppShortcuts.all.first { it.id == "mic" }))
  }

  @Test
  fun aLauncherWithLittleRoomStillGetsOne() {
    assertEquals(listOf("ask"), AppShortcuts.shown(0).map { it.id })
    assertEquals(AppShortcuts.all, AppShortcuts.shown(15))
  }

  @Test
  fun theShareTargetIsPublishedOnEveryLauncher() {
    // The sharing shortcut is the first one, so even a launcher with room for one publishes it.
    assertEquals(Shortcuts.SHARE_ID, AppShortcuts.shown(1).single().id)
    assertEquals("dev.sidekick.engine.category.SHARE_TARGET", Shortcuts.SHARE_CATEGORY)
  }
}
