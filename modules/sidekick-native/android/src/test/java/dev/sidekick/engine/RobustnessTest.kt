package dev.sidekick.engine

import org.junit.Assert.assertEquals
import org.junit.Test

class MemoryPressureTest {
  @Test
  fun trimLevelsMapToWhatIsFreed() {
    assertEquals(MemoryPressure.Free.NONE, MemoryPressure.forTrim(0))
    assertEquals(MemoryPressure.Free.ONE_MODEL, MemoryPressure.forTrim(5)) // running moderate
    assertEquals(MemoryPressure.Free.ONE_MODEL, MemoryPressure.forTrim(10)) // running low
    assertEquals(MemoryPressure.Free.ALL, MemoryPressure.forTrim(15)) // running critical
    assertEquals(MemoryPressure.Free.NONE, MemoryPressure.forTrim(20)) // UI hidden: not pressure
    assertEquals(MemoryPressure.Free.ALL, MemoryPressure.forTrim(60)) // moderate
    assertEquals(MemoryPressure.Free.ALL, MemoryPressure.forTrim(80)) // complete
  }

  @Test
  fun leftInTheBackgroundTheChatModelStaysUnlessMemoryIsLow() {
    // Sent about a minute after leaving the app, whatever memory is free (phone, vc18).
    assertEquals(MemoryPressure.Free.ONE_MODEL, MemoryPressure.forTrim(40, lowMemory = false))
    assertEquals(MemoryPressure.Free.ALL, MemoryPressure.forTrim(40, lowMemory = true))
    // ONE_MODEL never frees the chat model.
    assertEquals(
      false,
      MemoryPressure.plan(MemoryPressure.forTrim(40), llmLoaded = true, embedderLoaded = true).llm,
    )
  }

  @Test
  fun oneModelFreesTheEmbedderOnlyWhenBothAreLoaded() {
    assertEquals(
      MemoryPressure.Plan(embedder = true, llm = false),
      MemoryPressure.plan(MemoryPressure.Free.ONE_MODEL, llmLoaded = true, embedderLoaded = true),
    )
    assertEquals(
      MemoryPressure.Plan(embedder = false, llm = false),
      MemoryPressure.plan(MemoryPressure.Free.ONE_MODEL, llmLoaded = false, embedderLoaded = true),
    )
    assertEquals(
      MemoryPressure.Plan(embedder = true, llm = true),
      MemoryPressure.plan(MemoryPressure.Free.ALL, llmLoaded = true, embedderLoaded = true),
    )
    assertEquals(
      MemoryPressure.Plan(embedder = false, llm = false),
      MemoryPressure.plan(MemoryPressure.Free.NONE, llmLoaded = true, embedderLoaded = true),
    )
  }

  @Test
  fun speechToTextGoesWheneverMemoryIsShortAndItIsLoaded() {
    val plan = { free: MemoryPressure.Free, speech: Boolean ->
      MemoryPressure.plan(free, llmLoaded = true, embedderLoaded = false, speechLoaded = speech).speech
    }
    assertEquals(true, plan(MemoryPressure.Free.ONE_MODEL, true))
    assertEquals(true, plan(MemoryPressure.Free.ALL, true))
    assertEquals(false, plan(MemoryPressure.Free.NONE, true))
    assertEquals(false, plan(MemoryPressure.Free.ALL, false))
    // Freeing it does not change what else goes.
    assertEquals(
      MemoryPressure.Plan(embedder = true, llm = false, speech = true),
      MemoryPressure.plan(MemoryPressure.Free.ONE_MODEL, llmLoaded = true, embedderLoaded = true, speechLoaded = true),
    )
  }

  @Test
  fun whileAsksAreListenedForSpeechToTextGoesOnlyWhenMemoryIsCritical() {
    val plan = { free: MemoryPressure.Free ->
      MemoryPressure.plan(free, llmLoaded = true, embedderLoaded = true, speechLoaded = true, voiceInUse = true)
    }
    assertEquals(MemoryPressure.Plan(embedder = true, llm = false, speech = false), plan(MemoryPressure.Free.ONE_MODEL))
    assertEquals(MemoryPressure.Plan(embedder = true, llm = true, speech = true), plan(MemoryPressure.Free.ALL))
  }
}

class StorageGuardTest {
  private val gb = 1_000_000_000L

  @Test
  fun threeLevelsLikeTheApp() {
    val total = 109 * gb
    val reserve = 11 * gb
    assertEquals(StorageGuard.Level.OK, StorageGuard.level(13 * gb, total, reserve))
    assertEquals(StorageGuard.Level.LOW, StorageGuard.level(5 * gb, total, reserve))
    assertEquals(StorageGuard.Level.FULL, StorageGuard.level(gb, total, reserve))
  }

  @Test
  fun floorIs500MbOr1PercentNeverAboveTheReserve() {
    assertEquals(StorageGuard.FLOOR_BYTES, StorageGuard.floor(32 * gb, 3 * gb))
    assertEquals(1_090_000_000L, StorageGuard.floor(109 * gb, 11 * gb))
    assertEquals(200_000_000L, StorageGuard.floor(109 * gb, 200_000_000L))
  }
}
