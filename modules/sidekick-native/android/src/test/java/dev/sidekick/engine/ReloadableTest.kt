package dev.sidekick.engine

import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The speech-to-text model's coming and going (SpeechEngine): let go when idle, loaded again by
 * the next use, never freed while in use. A stand-in model fails the test where the real one
 * would have been used after release.
 */
class ReloadableTest {
  private class Model(val n: Int) {
    @Volatile var freed = false

    fun run(x: String): String {
      check(!freed) { "model $n used after it was freed" }
      return "$x#$n"
    }
  }

  private var clockMs = 0L
  private val loads = AtomicInteger()
  private val frees = AtomicInteger()
  private val reloads = mutableListOf<Long>()

  private fun model(loadMs: Long = 0) =
    Reloadable(
      load = {
        clockMs += loadMs
        Model(loads.incrementAndGet())
      },
      free = {
        it.freed = true
        frees.incrementAndGet()
      },
      now = { clockMs * 1_000_000 },
      onLoaded = { ms, again -> if (again) reloads += ms },
    )

  @Test
  fun loadsOnFirstUseAndStaysWhileUsed() {
    val m = model()
    assertFalse(m.loaded)
    assertEquals("a#1", m.use { it.run("a") })
    assertTrue(m.loaded)
    clockMs += 60_000
    assertFalse(m.releaseIfIdle(180_000))
    assertEquals("b#1", m.use { it.run("b") })
    // The idle time counts from the last use, not from the load.
    clockMs += 170_000
    assertFalse(m.releaseIfIdle(180_000))
    assertEquals(1, loads.get())
    assertEquals(0, frees.get())
  }

  @Test
  fun idleReleasesAndTheNextUseLoadsAgain() {
    val m = model(loadMs = 2_500)
    m.use { it.run("a") }
    clockMs += 180_000
    assertTrue(m.releaseIfIdle(180_000))
    assertFalse(m.loaded)
    assertEquals(1, frees.get())
    // Nothing to free twice.
    assertFalse(m.releaseIfIdle(180_000))
    assertFalse(m.release())
    // The next line is transcribed by a fresh model: the caller waited, nothing was lost.
    assertEquals("b#2", m.use { it.run("b") })
    assertEquals(listOf(2_500L), reloads)
    assertEquals(2, loads.get())
  }

  @Test
  fun neverFreedWhileInUse() {
    val m = model()
    val inside = CountDownLatch(1)
    val go = CountDownLatch(1)
    var out = ""
    val user =
      thread {
        out =
          m.use {
            inside.countDown()
            go.await(5, TimeUnit.SECONDS)
            it.run("long")
          }
      }
    assertTrue(inside.await(5, TimeUnit.SECONDS))
    clockMs += 1_000_000
    // Memory pressure and the idle check both come while a line is being transcribed: not now,
    // and without waiting for it.
    assertFalse(m.release())
    assertFalse(m.releaseIfIdle(0))
    assertTrue(m.loaded)
    go.countDown()
    user.join(5_000)
    assertEquals("long#1", out)
    assertEquals(0, frees.get())
    assertTrue(m.release())
  }

  @Test
  fun warmLoadsOnceInTheBackground() {
    val m = model()
    val jobs = mutableListOf<() -> Unit>()
    m.warm { jobs += it }
    // A second chunk of the same speech asks again before the load ran: one load only.
    m.warm { jobs += it }
    assertEquals(1, jobs.size)
    jobs.single()()
    assertTrue(m.loaded)
    assertEquals(1, loads.get())
    // Loaded: nothing to do.
    m.warm { jobs += it }
    assertEquals(1, jobs.size)
    // Warmed counts as used: the idle time starts from it.
    clockMs += 1_000
    assertFalse(m.releaseIfIdle(180_000))
    // After a release it can be warmed again.
    assertTrue(m.release())
    m.warm { it() }
    assertEquals(2, loads.get())
  }

  @Test
  fun aFailedWarmLeavesTheNextUseToLoad() {
    var fail = true
    val m =
      Reloadable(
        load = {
          if (fail) error("no memory")
          Model(loads.incrementAndGet())
        },
        free = { it.freed = true },
      )
    m.warm { it() }
    assertFalse(m.loaded)
    fail = false
    m.warm { it() }
    assertTrue(m.loaded)
  }

  @Test
  fun replaceSwapsToTheNewSettingsAndKeepsTheOldOnFailure() {
    var fail = false
    val m =
      Reloadable(
        load = {
          if (fail) error("missing file")
          Model(loads.incrementAndGet())
        },
        free = {
          it.freed = true
          frees.incrementAndGet()
        },
      )
    m.replace()
    assertEquals("a#1", m.use { it.run("a") })
    m.replace()
    assertEquals(1, frees.get())
    assertEquals("a#2", m.use { it.run("a") })
    fail = true
    assertTrue(runCatching { m.replace() }.isFailure)
    // The old one is still there and still works.
    assertEquals("a#2", m.use { it.run("a") })
    assertEquals(1, frees.get())
    // Released: a settings change does not load it (the next use does, with the new settings).
    fail = false
    assertTrue(m.release())
    m.replace(onlyIfLoaded = true)
    assertFalse(m.loaded)
    assertEquals("a#3", m.use { it.run("a") })
  }

  @Test
  fun usesFromManyThreadsWithReleasesBetweenNeverTouchAFreedModel() {
    val m = model()
    val failures = AtomicInteger()
    val start = CountDownLatch(1)
    val users =
      (1..4).map {
        thread {
          start.await()
          repeat(200) {
            runCatching { m.use { it.run("x") } }.onFailure { failures.incrementAndGet() }
          }
        }
      }
    val releaser =
      thread {
        start.await()
        repeat(200) {
          m.release()
          Thread.yield()
        }
      }
    start.countDown()
    (users + releaser).forEach { it.join(10_000) }
    assertEquals(0, failures.get())
  }
}

class AsrKeepTest {
  @Test
  fun quietMinutesLetItGoOnlyWhileNoAsksAreListenedFor() {
    // It was let go between asks and the next one waited 5.5 s for it (phone check, 1 Dec).
    assertFalse(AsrKeep.releaseWhenIdle(voiceInUse = true))
    assertTrue(AsrKeep.releaseWhenIdle(voiceInUse = false))
  }

  @Test
  fun memoryLimitsStillComeFirst() {
    assertTrue(AsrKeep.releaseUnderPressure(critical = true, voiceInUse = true))
    assertFalse(AsrKeep.releaseUnderPressure(critical = false, voiceInUse = true))
    assertTrue(AsrKeep.releaseUnderPressure(critical = false, voiceInUse = false))
  }
}
