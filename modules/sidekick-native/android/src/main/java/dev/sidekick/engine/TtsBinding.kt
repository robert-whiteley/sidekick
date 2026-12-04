package dev.sidekick.engine

import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/**
 * One speech engine instance, rebuilt when it can't be used. [create] makes an instance and calls
 * back once with whether it started (Android's TextToSpeech OnInitListener); [shutdown] frees one.
 * An instance whose start failed, or that hasn't started within [staleMs] of being made, is shut
 * down and replaced on the next [get]. Pure (no Android types); tested in TtsBindingTest. Used by InterpretSpeech.kt.
 */
class TtsBinding<E : Any>(
  private val create: (onInit: (Boolean) -> Unit) -> E,
  private val shutdown: (E) -> Unit,
  private val staleMs: Long,
  /** Fresh instances one [get] may make before giving up (a phone whose engine always fails). */
  private val maxBuilds: Int = 3,
) {
  private class Slot<E : Any>(val bornMs: Long) {
    lateinit var engine: E
    val latch = CountDownLatch(1)
    @Volatile var ok: Boolean? = null
  }

  private val lock = Any()
  private var slot: Slot<E>? = null

  private fun now() = System.nanoTime() / 1_000_000

  /** The bound instance, waiting up to [timeoutMs] (making a new one as needed); null if none bound by then. */
  fun get(timeoutMs: Long): E? {
    val deadline = now() + timeoutMs
    var builds = 0
    while (true) {
      val s =
        synchronized(lock) {
          val cur = slot
          if (cur != null && (cur.ok == true || (cur.ok == null && now() - cur.bornMs < staleMs))) cur
          else {
            if (builds >= maxBuilds) {
              drop(cur)
              return null
            }
            builds++
            drop(cur)
            build() ?: return null
          }
        }
      if (s.ok == true) return s.engine
      val left = deadline - now()
      if (left <= 0) return null
      val untilStale = s.bornMs + staleMs - now()
      s.latch.await(minOf(left, untilStale).coerceAtLeast(1), TimeUnit.MILLISECONDS)
    }
  }

  /** The instance if it is bound now, without waiting or making one. */
  fun ready(): E? = synchronized(lock) { slot?.takeIf { it.ok == true }?.engine }

  /** [engine] can't be used (it refused to speak): it is shut down and the next [get] makes another. */
  fun invalidate(engine: E) {
    synchronized(lock) { if (slot?.let { it.engine === engine } == true) drop(slot) }
  }

  /** Shuts the instance down. */
  fun release() {
    synchronized(lock) { drop(slot) }
  }

  private fun drop(s: Slot<E>?) {
    if (s == null) return
    if (slot === s) slot = null
    // An instance whose create() threw has no engine.
    val e = runCatching { s.engine }.getOrNull() ?: return
    runCatching { shutdown(e) }
  }

  private fun build(): Slot<E>? {
    val s = Slot<E>(now())
    return try {
      s.engine =
        create { ok ->
          s.ok = ok
          s.latch.countDown()
        }
      slot = s
      s
    } catch (e: Throwable) {
      null
    }
  }
}

/**
 * Sentences handed to the engine, by utterance id: each caller hears once, true when the phone
 * started saying it, false when it ended without starting (error, stopped, engine gone).
 */
class Utterances {
  private val waiting = HashMap<String, (Boolean) -> Unit>()

  fun add(id: String, done: (Boolean) -> Unit) {
    synchronized(waiting) { waiting[id] = done }
  }

  fun started(id: String) = take(id)?.invoke(true)

  fun ended(id: String) = take(id)?.invoke(false)

  /** Forgets [id] without telling (the caller reports it). */
  fun drop(id: String) {
    take(id)
  }

  fun failAll() {
    val all = synchronized(waiting) { waiting.values.toList().also { waiting.clear() } }
    all.forEach { it(false) }
  }

  fun size(): Int = synchronized(waiting) { waiting.size }

  private fun take(id: String) = synchronized(waiting) { waiting.remove(id) }
}

/** Which installed voice speaks a language tag. Pure; tested in TtsBindingTest. Used by InterpretSpeech.kt. */
object VoicePick {
  data class Candidate(val name: String, val tag: String, val network: Boolean, val notInstalled: Boolean)

  /** An offline, installed voice for exactly [tag] ("es-ES"), else any installed one for it, else null. */
  fun choose(voices: List<Candidate>, tag: String): String? {
    val same = voices.filter { it.tag.equals(tag, ignoreCase = true) && !it.notInstalled }
    return (same.firstOrNull { !it.network } ?: same.firstOrNull())?.name
  }
}
