package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * A line in a language the phone has no voice for (CallAnnounce.kt, Voice.kt): a voice that is on
 * the phone says it, and it counts as said only once one has started. On the emulator, with the
 * app in German, the engine took the language with no German voice and the call was logged "said".
 */
class SpeakVoiceTest {
  private fun voice(name: String, tag: String, network: Boolean = false, missing: Boolean = false) =
    VoicePick.Candidate(name, tag, network, missing)

  private val german = voice("de-local", "de-DE")
  private val germanMissing = voice("de-local", "de-DE", missing = true)
  private val germanOnline = voice("de-online", "de-DE", network = true)
  private val english = voice("en-us", "en-US")
  private val british = voice("en-gb", "en-GB")

  private fun names(voices: List<VoicePick.Candidate>, tag: String = "de", default: String? = "en-gb") =
    SpeakVoice.order(voices, tag, default, "en-US").map { it.name }

  @Test
  fun theAppsLanguageComesFirstThenThePhonesDefault() {
    assertEquals(listOf("de-local", "en-gb", "en-us"), names(listOf(english, british, german)))
    val picks = SpeakVoice.order(listOf(english, german), "de", null, "en-US")
    assertEquals(listOf(true, false), picks.map { it.ownLanguage })
  }

  @Test
  fun aVoiceNotDownloadedOrOnlineIsNeverTried() {
    assertEquals(listOf("en-gb", "en-us"), names(listOf(germanMissing, germanOnline, english, british)))
    // The default itself is not on the phone: another one that is.
    assertEquals(listOf("en-us"), names(listOf(germanMissing, english), default = "de-local"))
    assertEquals(emptyList<String>(), names(listOf(germanMissing, germanOnline)))
  }

  @Test
  fun anEngineThatListsNoVoicesIsLeftAsItIs() {
    assertEquals(listOf(SpeakVoice.Pick(null, false)), SpeakVoice.order(emptyList(), "de", null, "en-US"))
  }

  @Test
  fun answersNeedAnotherVoiceOnlyWhenTheLanguageHasNone() {
    assertTrue(SpeakVoice.needsOther(listOf(germanMissing, english), "de", taken = true))
    assertTrue(SpeakVoice.needsOther(listOf(english), "de", taken = false))
    assertFalse(SpeakVoice.needsOther(listOf(german, english), "de", taken = true))
    assertFalse(SpeakVoice.needsOther(listOf(germanOnline, germanMissing), "de", taken = true))
    assertFalse(SpeakVoice.needsOther(emptyList(), "de", taken = true))
  }

  private val tried = mutableListOf<String>()
  private val told = mutableListOf<String?>()

  private fun once(vararg voices: String, refuses: Set<String> = emptySet()) =
    SayOnce(voices.toList(), say = { tried += it; it !in refuses }, ended = { told += it })

  @Test
  fun handedOverIsNotSaid() {
    val s = once("de")
    s.next()
    assertEquals(emptyList<String?>(), told)
    assertFalse(s.over)
    s.started(0)
    s.giveUp() // freed after it was said: not told twice
    assertEquals(listOf<String?>("de"), told)
  }

  @Test
  fun aVoiceThatFailsBeforeItStartsGivesWayToTheNext() {
    val s = once("de", "refused", "en", refuses = setOf("refused"))
    s.next()
    s.failed(0)
    assertEquals(listOf("de", "refused", "en"), tried)
    s.started(0) // a late report of the first voice
    assertEquals(emptyList<String?>(), told)
    s.started(2)
    assertEquals(listOf<String?>("en"), told)
  }

  @Test
  fun noVoiceStartedIsNotSaid() {
    val s = once("de")
    s.next()
    s.failed(0)
    assertEquals(listOf<String?>(null), told)
    once().next()
    assertEquals(listOf<String?>(null, null), told)
  }

  @Test
  fun aCallThatEndsFirstIsNotSaidAndAnErrorPartWayIsNotSaidAgain() {
    val ended = once("de", "en")
    ended.next()
    ended.giveUp()
    ended.failed(0)
    assertEquals(listOf("de"), tried)
    assertEquals(listOf<String?>(null), told)
    tried.clear()
    val broke = once("de", "en")
    broke.next()
    broke.started(0)
    broke.failed(0)
    assertEquals(listOf("de"), tried)
  }
}
