package dev.sidekick.engine

import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The interpreter's voice binding (InterpretSpeech.kt): an engine instance that failed to start,
 * hasn't started in time, or refused to speak is shut down and a new one made; a sentence waits
 * for the bound instance. Stand-in engines say when (and whether) they start.
 */
class TtsBindingTest {
  private class Engine(val n: Int) {
    @Volatile var shut = false
  }

  private val made = mutableListOf<Engine>()

  /** [plan] for each new instance: true / false start at once, null never, a Long starts after that many ms. */
  private fun binding(vararg plan: Any?, staleMs: Long = 200) =
    TtsBinding<Engine>(
      create = { onInit ->
        val e = Engine(made.size + 1)
        val p = plan.getOrNull(made.size)
        made += e
        when (p) {
          is Boolean -> onInit(p)
          is Long ->
            thread {
              Thread.sleep(p)
              onInit(true)
            }
        }
        e
      },
      shutdown = { it.shut = true },
      staleMs = staleMs,
    )

  @Test
  fun boundInstanceIsKept() {
    val b = binding(true)
    val e = b.get(100)!!
    assertSame(e, b.get(100))
    assertEquals(1, made.size)
  }

  @Test
  fun failedStartIsShutDownAndRebuilt() {
    val b = binding(false, true)
    val e = b.get(500)
    assertEquals(2, e?.n)
    assertTrue(made[0].shut)
    assertFalse(made[1].shut)
  }

  @Test
  fun speakingWaitsForASlowBind() {
    val b = binding(150L, staleMs = 1_000)
    val e = b.get(1_000)
    assertEquals(1, e?.n)
    assertEquals(1, made.size)
  }

  @Test
  fun timeoutReturnsNothingButKeepsTheInstanceBinding() {
    // The voice check gives up at its limit; the instance still binds and is used next time.
    val b = binding(150L, staleMs = 1_000)
    assertNull(b.get(20))
    assertFalse(made[0].shut)
    assertEquals(1, b.get(1_000)?.n)
    assertEquals(1, made.size)
  }

  @Test
  fun instanceThatNeverBindsIsReplaced() {
    // Google's speech process frozen: the first instance never binds; a new one does.
    val b = binding(null, true, staleMs = 50)
    val e = b.get(1_000)
    assertEquals(2, e?.n)
    assertTrue(made[0].shut)
  }

  @Test
  fun invalidatedInstanceIsReplacedOnNextUse() {
    // A speak error ("not bound to TTS engine") on a bound instance.
    val b = binding(true, true)
    val first = b.get(100)!!
    b.invalidate(first)
    assertTrue(first.shut)
    val second = b.get(100)!!
    assertNotSame(first, second)
    assertNull(b.ready()?.takeIf { it === first })
  }

  @Test
  fun invalidatingAnOldInstanceLeavesTheCurrentOne() {
    val b = binding(true, true)
    val first = b.get(100)!!
    b.invalidate(first)
    val second = b.get(100)!!
    b.invalidate(first)
    assertSame(second, b.ready())
    assertFalse(second.shut)
  }

  @Test
  fun anEngineThatAlwaysFailsGivesUp() {
    val b = binding(false, false, false, false, false)
    assertNull(b.get(1_000))
    assertEquals(3, made.size)
    assertTrue(made.all { it.shut })
  }

  @Test
  fun readyDoesNotWaitOrBuild() {
    val b = binding(true)
    assertNull(b.ready())
    assertEquals(0, made.size)
    b.get(100)
    assertSame(made[0], b.ready())
  }

  @Test
  fun utterancesAnswerOnce() {
    val u = Utterances()
    val heard = mutableListOf<Pair<String, Boolean>>()
    u.add("a") { heard += "a" to it }
    u.add("b") { heard += "b" to it }
    u.add("c") { heard += "c" to it }
    u.started("a")
    u.ended("a") // done after start: already answered
    u.ended("b") // error before start
    u.failAll()
    u.started("c") // gone already
    assertEquals(listOf("a" to true, "b" to false, "c" to false), heard)
    assertEquals(0, u.size())
  }

  @Test
  fun voicePickPrefersAnInstalledOfflineVoiceForTheRegion() {
    val voices =
      listOf(
        VoicePick.Candidate("es-us-x-esd-local", "es-US", network = false, notInstalled = false),
        VoicePick.Candidate("es-es-x-eed-network", "es-ES", network = true, notInstalled = false),
        VoicePick.Candidate("es-es-x-eef-local", "es-ES", network = false, notInstalled = true),
        VoicePick.Candidate("es-es-x-eea-local", "es-ES", network = false, notInstalled = false),
      )
    assertEquals("es-es-x-eea-local", VoicePick.choose(voices, "es-ES"))
    assertEquals("es-es-x-eed-network", VoicePick.choose(voices.filter { it.name != "es-es-x-eea-local" }, "es-ES"))
    assertNull(VoicePick.choose(voices, "de-DE"))
  }
}
