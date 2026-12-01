package dev.sidekick.engine

import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

/**
 * A big model that is let go when nothing has used it for a while and loaded again by the next
 * use (speech-to-text: SpeechEngine). One lock covers use, load and release, so:
 *  - a use never sees a released model: it loads it first, and the caller waits for that with
 *    the audio it already holds (nothing is dropped; the mic thread never calls [use]);
 *  - a release never waits behind a running use and never frees a model in use: busy means
 *    "not now" ([releaseIfIdle] and [release] return false).
 *
 * Generic and clocked from outside so the rules are tested on the JVM without the model
 * (ReloadableTest).
 */
class Reloadable<T : Any>(
  private val load: () -> T,
  private val free: (T) -> Unit,
  private val now: () -> Long = System::nanoTime,
  /** Told how long each load took (ms) and whether it was a reload after a release. */
  private val onLoaded: (ms: Long, again: Boolean) -> Unit = { _, _ -> },
) {
  private val lock = ReentrantLock()
  /** Written only under [lock]; read without it by [loaded] (the mic thread must never wait). */
  @Volatile private var value: T? = null
  private var lastUse = now()
  private var released = false
  private val warming = AtomicBoolean(false)

  /** Whether the model is in memory now. Never waits (not even for a running use). */
  val loaded: Boolean
    get() = value != null

  private fun ensure(): T {
    value?.let { return it }
    val t0 = now()
    val v = load()
    value = v
    onLoaded((now() - t0) / 1_000_000, released)
    released = false
    return v
  }

  /** Runs [body] with the model, loading it first if it was released. */
  fun <R> use(body: (T) -> R): R =
    lock.withLock {
      val v = ensure()
      try {
        body(v)
      } finally {
        lastUse = now()
      }
    }

  /**
   * Loads the model through [run] (a background thread) if it is not in memory, so a use that is
   * about to come (speech just began) finds it ready or loading. One at a time; never throws here.
   */
  fun warm(run: (() -> Unit) -> Unit) {
    if (value != null) return
    if (!warming.compareAndSet(false, true)) return
    try {
      run {
        try {
          lock.withLock {
            ensure()
            lastUse = now()
          }
        } catch (_: Throwable) {
          // The use that follows loads it again and reports the failure.
        } finally {
          warming.set(false)
        }
      }
    } catch (_: Throwable) {
      warming.set(false)
    }
  }

  /** Frees the model if nothing has used it for [idleMs]. True if it was freed now. */
  fun releaseIfIdle(idleMs: Long): Boolean = releaseWhen { (now() - lastUse) / 1_000_000 >= idleMs }

  /** Frees the model unless it is in use right now (memory pressure). True if it was freed now. */
  fun release(): Boolean = releaseWhen { true }

  private fun releaseWhen(due: () -> Boolean): Boolean {
    if (!lock.tryLock()) return false
    try {
      val v = value ?: return false
      if (!due()) return false
      value = null
      released = true
      free(v)
      return true
    } finally {
      lock.unlock()
    }
  }

  /**
   * Loads the model again with the settings [load] reads now (another build, another thread
   * count), then frees the old one; waits for a running use. If the new one fails to load the old
   * one stays. With [onlyIfLoaded], a released model stays released (the next use loads it).
   */
  fun replace(onlyIfLoaded: Boolean = false) {
    lock.withLock {
      val old = value
      if (old == null && onlyIfLoaded) return
      val next = load()
      value = next
      released = false
      lastUse = now()
      old?.let(free)
    }
  }
}

/**
 * When speech-to-text (over 1 GB) may be let go. While spoken asks are listened for (Listen on
 * and not auto-paused, or a spoken conversation going on), the next ask must not wait for it to
 * load again: it was let go between asks after a few quiet minutes (with Instructions only on,
 * nothing but asks is transcribed, so every gap between asks counted as quiet), and the next ask
 * waited over 5 s for it (phone check, 1 Dec: "speech-to-text loaded again in 5462 ms"). Memory
 * limits still come first: when memory is critically short it goes even then.
 */
object AsrKeep {
  /** Whether a few quiet minutes ([SpeechEngine.ASR_IDLE_MS]) let it go. */
  fun releaseWhenIdle(voiceInUse: Boolean): Boolean = !voiceInUse

  /**
   * Whether memory pressure lets it go: always when [critical]; at the lower level (one big
   * model must go: the embedder, see MemoryPressure.plan) only while asks are not listened for.
   */
  fun releaseUnderPressure(critical: Boolean, voiceInUse: Boolean): Boolean = critical || !voiceInUse
}
