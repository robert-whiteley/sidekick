package dev.sidekick.engine

import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * Keeps cancel and close away from a conversation that is not in a state to take them.
 *
 * LiteRT-LM's conversations are native objects: cancelling one that was closed, that another
 * thread is closing, or that has no answer running, and closing one whose answer still runs, all
 * end in a native crash, not an exception (SIGSEGV in cancelProcess called from the JS thread,
 * Pixel 5, 27 Nov). So:
 *  - [cancel] reaches only the one conversation with an answer running, and only while it lives;
 *  - cancel, close and "which one is running" share one lock, so none of them sees the others
 *    half done;
 *  - [close] never closes the running conversation (the caller stops it and waits first);
 *  - nothing here throws: a failure in the library is reported through [warn].
 *
 * Generic over the conversation type so the rules are tested on the JVM without the library
 * (ConversationGuardTest).
 */
class ConversationGuard<C : Any>(
  private val isAlive: (C) -> Boolean,
  private val cancelNative: (C) -> Unit,
  private val closeNative: (C) -> Unit,
  private val warn: (String, Throwable?) -> Unit = { _, _ -> },
) {
  /** One answer, from just before it is handed to the library until its last callback. */
  inner class Run internal constructor(internal val conversation: C) {
    internal val done = CountDownLatch(1)
    /** The library has taken the message: from here a cancel can reach it. */
    internal var live = false
    /** A cancel came before [started]; it is applied as soon as the answer has started. */
    internal var cancelWanted = false

    /** The message was handed to the library (sendMessageAsync returned). */
    fun started() {
      synchronized(lock) {
        if (current === this) {
          live = true
          if (cancelWanted) cancelLocked(this)
        }
      }
    }

    /** The answer is over (done, failed, or never started). Safe to call more than once. */
    fun finish() {
      synchronized(lock) {
        if (current === this) current = null
      }
      done.countDown()
    }
  }

  private val lock = Any()
  private var current: Run? = null

  /** Marks [conversation] as the one about to answer. Call [Run.started], then [Run.finish]. */
  fun begin(conversation: C): Run {
    val run = Run(conversation)
    synchronized(lock) { current = run }
    return run
  }

  /** Whether an answer is running (or about to). */
  val busy: Boolean
    get() = synchronized(lock) { current != null }

  /** Whether [conversation] is the one answering now. */
  fun isRunning(conversation: C?): Boolean =
    synchronized(lock) { conversation != null && current?.conversation === conversation }

  /**
   * Stops the running answer, if there is one. True if a cancel was sent or noted for an answer
   * that is still starting; false when nothing runs (then nothing native is touched).
   */
  fun cancel(): Boolean {
    return synchronized(lock) {
      val run = current
      if (run == null) {
        false
      } else if (!run.live) {
        run.cancelWanted = true
        true
      } else {
        cancelLocked(run)
      }
    }
  }

  private fun cancelLocked(run: Run): Boolean {
    val c = run.conversation
    return try {
      if (isAlive(c)) {
        cancelNative(c)
        true
      } else {
        false
      }
    } catch (t: Throwable) {
      warn("cancel failed", t)
      false
    }
  }

  /**
   * Waits until no answer runs, at most [timeoutMs]. True if idle. The wait is outside the lock:
   * the answer's last callback needs it to finish.
   */
  fun awaitIdle(timeoutMs: Long): Boolean {
    val run = synchronized(lock) { current } ?: return true
    return run.done.await(timeoutMs, TimeUnit.MILLISECONDS)
  }

  /**
   * Closes [conversation] unless it is answering right now or already closed. True if it is
   * closed afterwards (or was null); false if it was left open because its answer still runs.
   */
  fun close(conversation: C?, what: String): Boolean {
    conversation ?: return true
    return synchronized(lock) {
      if (current?.conversation === conversation) {
        warn("$what not closed: its answer is still running", null)
        false
      } else {
        try {
          if (isAlive(conversation)) closeNative(conversation)
        } catch (t: Throwable) {
          warn("$what close failed", t)
        }
        true
      }
    }
  }
}
