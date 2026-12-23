package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The sorter's prompt read in at the start (EarlyLoad): only the words this install asks for. */
class StartPromptTest {
  private class MapStore : StartPrompt.Store {
    val map = mutableMapOf<String, String>()
    var writes = 0

    override fun get(key: String): String? = map[key]

    override fun put(values: Map<String, String?>) {
      writes++
      values.forEach { (k, v) -> if (v == null) map.remove(k) else map[k] = v }
    }
  }

  @Test
  fun nothingKeptReadsNothing() {
    assertNull(StartPrompt.load(MapStore(), "21/100"))
  }

  @Test
  fun keptPromptIsReadAtTheNextStartOfTheSameInstall() {
    val s = MapStore()
    assertTrue(StartPrompt.save(s, "SORTER", "21/100"))
    assertEquals("SORTER", StartPrompt.load(s, "21/100"))
  }

  @Test
  fun anUpdateDropsThePromptOfTheInstallBefore() {
    val s = MapStore()
    StartPrompt.save(s, "SORTER v21", "21/100")
    // The update may have changed the prompt's words: none is read until the new JS says which.
    assertNull(StartPrompt.load(s, "22/200"))
    StartPrompt.save(s, "SORTER v22", "22/200")
    assertEquals("SORTER v22", StartPrompt.load(s, "22/200"))
  }

  @Test
  fun theSamePromptAgainIsNotWrittenAgain() {
    val s = MapStore()
    StartPrompt.save(s, "SORTER", "21/100")
    assertFalse(StartPrompt.save(s, "SORTER", "21/100"))
    assertEquals(1, s.writes)
    // Smart home switched on: the sorter's prompt has another line, kept in its place.
    assertTrue(StartPrompt.save(s, "SORTER + smart_home", "21/100"))
    assertEquals("SORTER + smart_home", StartPrompt.load(s, "21/100"))
  }

  @Test
  fun anEmptyPromptIsNeverRead() {
    val s = MapStore()
    StartPrompt.save(s, "", "21/100")
    assertNull(StartPrompt.load(s, "21/100"))
  }

  @Test
  fun thePromptOfTheInstallBeforeIsStillKnownAfterAnUpdate() {
    val s = MapStore()
    assertNull(StartPrompt.before(s))
    StartPrompt.save(s, "SORTER v21", "21/100")
    // Not read as this install's own, but known: it sorts until the new one has been read in.
    assertNull(StartPrompt.load(s, "22/200"))
    assertEquals("SORTER v21", StartPrompt.before(s))
    // Once the new version's prompt is read in, the JS keeps that one.
    StartPrompt.save(s, "SORTER v22", "22/200")
    assertEquals("SORTER v22", StartPrompt.before(s))
    assertEquals("SORTER v22", StartPrompt.load(s, "22/200"))
  }
}
