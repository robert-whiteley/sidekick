package dev.sidekick.engine.camera

import dev.sidekick.engine.camera.UnbindWatch.Action
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UnbindWatchTest {
  @Test fun boundUseCasesAreLeftAlone() = assertEquals(Action.NONE, UnbindWatch.decide(bound = true, rebinds = 0))

  @Test fun unboundUseCasesAreBoundAgain() = assertEquals(Action.REBIND, UnbindWatch.decide(bound = false, rebinds = 0))

  @Test fun givesUpWhenSomethingKeepsUnbindingThem() {
    assertEquals(Action.REBIND, UnbindWatch.decide(false, UnbindWatch.MAX_REBINDS - 1))
    assertEquals(Action.GIVE_UP, UnbindWatch.decide(false, UnbindWatch.MAX_REBINDS))
  }

  @Test fun silenceCountsFromTheLastFrameOrTheStart() {
    assertFalse(UnbindWatch.silent(nowMs = 5_000, lastFrameAtMs = 0, startedAtMs = 0))
    assertTrue(UnbindWatch.silent(nowMs = 10_000, lastFrameAtMs = 0, startedAtMs = 0))
    assertFalse(UnbindWatch.silent(nowMs = 12_000, lastFrameAtMs = 9_000, startedAtMs = 0))
  }
}
