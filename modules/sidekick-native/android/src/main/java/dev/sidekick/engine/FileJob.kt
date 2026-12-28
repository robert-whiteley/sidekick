package dev.sidekick.engine

import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/**
 * A long piece of file work (the export, a backup, a restore): how far it is, which JS reads while it
 * runs, and whether the person asked to stop it. Plain JVM, no Android.
 */
class FileJob {
  class Stopped : Exception("stopped")

  class NoSpace : Exception("no-space")

  @Volatile var done = 0
    private set

  @Volatile var total = 0

  @Volatile private var stop = false

  fun stop() {
    stop = true
  }

  /** Called between pieces of the work, a few hundred kB apart at most, so a stop is quick. */
  fun check() {
    if (stop) throw Stopped()
  }

  /** One more file is done. */
  fun step() {
    done++
    check()
  }

  companion object {
    private val jobs = ConcurrentHashMap<String, FileJob>()

    /**
     * File work has a thread of its own, one job at a time: on the thread every module's async call
     * shares, minutes of copying would hold up all the others.
     */
    private val thread by lazy {
      Executors.newSingleThreadExecutor { r -> Thread(r, "file-jobs").apply { isDaemon = true } }
    }

    fun start(name: String, work: (FileJob) -> Unit) {
      val job = FileJob()
      jobs[name] = job
      thread.execute {
        try {
          work(job)
        } finally {
          jobs.remove(name, job)
        }
      }
    }

    fun find(name: String): FileJob? = jobs[name]

    /** Why [e] ended the work: "stopped", "no-space" (nothing left on that storage) or null. */
    fun reason(e: Throwable): String? =
      generateSequence(e) { it.cause.takeIf { c -> c !== it } }.take(8).firstNotNullOfOrNull {
        when {
          it is Stopped -> "stopped"
          it is NoSpace -> "no-space"
          it.message?.contains("ENOSPC") == true || it.message?.contains("No space left") == true -> "no-space"
          else -> null
        }
      }
  }
}
