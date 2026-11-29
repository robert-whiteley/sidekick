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
 * The rules that keep cancel and close away from a conversation that cannot take them (the
 * native library crashes there, it does not throw). A stand-in conversation fails the test at
 * the calls that would have crashed the app.
 */
class ConversationGuardTest {
  private class Fake(val name: String) {
    @Volatile var alive = true
    @Volatile var answering = false
    val cancels = AtomicInteger()
    val closes = AtomicInteger()
    /** What the native library would have crashed on. */
    val crashes = mutableListOf<String>()

    fun cancel() {
      if (!alive) synchronized(crashes) { crashes += "$name: cancel after close" }
      if (!answering) synchronized(crashes) { crashes += "$name: cancel with no answer running" }
      cancels.incrementAndGet()
    }

    fun close() {
      if (!alive) synchronized(crashes) { crashes += "$name: closed twice" }
      if (answering) synchronized(crashes) { crashes += "$name: closed while answering" }
      alive = false
      closes.incrementAndGet()
    }
  }

  private val warnings = mutableListOf<String>()

  private fun guard() =
    ConversationGuard<Fake>(
      isAlive = { it.alive },
      cancelNative = { it.cancel() },
      closeNative = { it.close() },
      warn = { what, _ -> synchronized(warnings) { warnings += what } },
    )

  /** Starts an answer the way LlmEngine.generate does. */
  private fun ConversationGuard<Fake>.answer(c: Fake): ConversationGuard<Fake>.Run {
    val run = begin(c)
    c.answering = true
    run.started()
    return run
  }

  private fun ConversationGuard<Fake>.Run.end(c: Fake) {
    c.answering = false
    finish()
  }

  @Test
  fun cancelWithNothingRunningTouchesNothing() {
    val g = guard()
    val chat = Fake("chat")
    assertFalse(g.cancel())
    assertFalse(g.busy)
    assertEquals(0, chat.cancels.get())
    assertTrue(chat.crashes.isEmpty())
  }

  @Test
  fun cancelReachesOnlyTheRunningConversation() {
    val g = guard()
    val chat = Fake("chat")
    val scratch = Fake("scratch")
    val run = g.answer(scratch)
    assertTrue(g.busy)
    assertTrue(g.isRunning(scratch))
    assertFalse(g.isRunning(chat))
    assertTrue(g.cancel())
    assertEquals(1, scratch.cancels.get())
    assertEquals(0, chat.cancels.get())
    run.end(scratch)
    assertFalse(g.busy)
    assertTrue(chat.crashes.isEmpty() && scratch.crashes.isEmpty())
  }

  @Test
  fun cancelAfterTheAnswerEndedTouchesNothing() {
    val g = guard()
    val chat = Fake("chat")
    g.answer(chat).end(chat)
    assertFalse(g.cancel())
    assertEquals(0, chat.cancels.get())
    assertTrue(chat.crashes.isEmpty())
  }

  @Test
  fun cancelBeforeTheLibraryHasTheMessageWaitsForIt() {
    val g = guard()
    val chat = Fake("chat")
    val run = g.begin(chat)
    // The crash of 27 Nov: a cancel from the JS thread while the answer was only being set up.
    assertTrue(g.cancel())
    assertEquals(0, chat.cancels.get())
    chat.answering = true
    run.started()
    assertEquals(1, chat.cancels.get())
    run.end(chat)
    assertTrue(chat.crashes.isEmpty())
  }

  @Test
  fun cancelWantedForAnAnswerThatNeverStartedIsDropped() {
    val g = guard()
    val chat = Fake("chat")
    val run = g.begin(chat)
    assertTrue(g.cancel())
    run.finish() // sendMessageAsync threw
    run.started() // late: must do nothing
    assertEquals(0, chat.cancels.get())
    assertFalse(g.busy)
    assertTrue(chat.crashes.isEmpty())
  }

  @Test
  fun aClosedConversationIsNeverCancelledOrClosedAgain() {
    val g = guard()
    val chat = Fake("chat")
    assertTrue(g.close(chat, "chat"))
    assertTrue(g.close(chat, "chat"))
    assertEquals(1, chat.closes.get())
    // Closed behind the guard's back while it answers (the engine was freed): no cancel either.
    val other = Fake("other")
    val run = g.answer(other)
    other.answering = false
    other.alive = false
    assertFalse(g.cancel())
    assertEquals(0, other.cancels.get())
    run.finish()
    assertTrue(chat.crashes.isEmpty() && other.crashes.isEmpty())
  }

  @Test
  fun theRunningConversationIsNotClosed() {
    val g = guard()
    val chat = Fake("chat")
    val run = g.answer(chat)
    assertFalse(g.close(chat, "chat"))
    assertEquals(0, chat.closes.get())
    assertTrue(warnings.any { it.contains("still running") })
    run.end(chat)
    assertTrue(g.close(chat, "chat"))
    assertEquals(1, chat.closes.get())
    assertTrue(g.close(null, "nothing"))
    assertTrue(chat.crashes.isEmpty())
  }

  @Test
  fun aFailureInTheLibraryIsReportedNotThrown() {
    val g =
      ConversationGuard<Fake>(
        isAlive = { true },
        cancelNative = { throw IllegalStateException("cancel") },
        closeNative = { throw IllegalStateException("close") },
        warn = { what, _ -> warnings += what },
      )
    val chat = Fake("chat")
    val run = g.answer(chat)
    assertFalse(g.cancel())
    run.finish()
    assertTrue(g.close(chat, "chat"))
    assertEquals(listOf("cancel failed", "chat close failed"), warnings)
  }

  @Test
  fun awaitIdleWaitsForTheLastCallback() {
    val g = guard()
    val chat = Fake("chat")
    assertTrue(g.awaitIdle(1))
    val run = g.answer(chat)
    assertFalse(g.awaitIdle(20))
    val t = thread {
      Thread.sleep(30)
      run.end(chat)
    }
    assertTrue(g.awaitIdle(5_000))
    t.join()
    assertFalse(g.busy)
  }

  @Test
  fun aNewAnswerIsNotEndedByTheOldOnesLateCallback() {
    val g = guard()
    val first = Fake("first")
    val second = Fake("second")
    val old = g.answer(first)
    old.end(first)
    val now = g.answer(second)
    old.finish() // a second onDone / onError from the library
    assertTrue(g.busy)
    assertTrue(g.isRunning(second))
    now.end(second)
    assertFalse(g.busy)
  }

  /**
   * The race itself: the JS thread cancels over and over while another thread starts answers,
   * ends them and closes their conversations, as a background pass and a question do.
   */
  @Test
  fun cancelRacingWithStartFinishAndCloseNeverReachesADeadOrIdleConversation() {
    val g = guard()
    val all = mutableListOf<Fake>()
    val stop = CountDownLatch(1)
    val cancelled = AtomicInteger()
    val cancellers =
      List(3) {
        thread {
          while (stop.count > 0) if (g.cancel()) cancelled.incrementAndGet()
        }
      }
    repeat(3_000) { i ->
      val c = Fake("c$i")
      synchronized(all) { all += c }
      val run = g.begin(c)
      // [answering] changes under the same lock the guard holds while it cancels, as the native
      // side's own state does between sendMessageAsync and the last callback.
      c.answering = true
      run.started()
      if (i % 3 == 0) Thread.yield()
      assertFalse(g.close(c, "c$i"))
      stopAnswering(g, c, run)
      assertTrue(g.close(c, "c$i"))
    }
    stop.countDown()
    cancellers.forEach { it.join(5_000) }
    assertTrue(stop.await(1, TimeUnit.SECONDS))
    val crashes = all.flatMap { it.crashes }
    assertEquals(emptyList<String>(), crashes)
    assertTrue(all.all { it.closes.get() == 1 })
  }

  /** Ends [run] so that no cancel is in flight when [c] stops answering. */
  private fun stopAnswering(g: ConversationGuard<Fake>, c: Fake, run: ConversationGuard<Fake>.Run) {
    run.finish()
    // After finish() the guard no longer hands [c] to a cancel; one already inside has returned
    // once any call that takes the guard's lock comes back.
    g.isRunning(c)
    c.answering = false
  }
}
