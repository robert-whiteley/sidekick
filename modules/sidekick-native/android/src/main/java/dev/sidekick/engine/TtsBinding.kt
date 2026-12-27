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

/**
 * Which voices can say a line in the app's language, best first. A speech engine may answer that
 * it knows a language whose voice was never downloaded, and then say nothing: only voices that are
 * on the phone count, and none that needs the internet (what is said may be a person's name).
 * Pure; tested in SpeakVoiceTest. Used by CallAnnounce.kt and Voice.kt.
 */
object SpeakVoice {
  /** [name]: the engine's voice; null: the engine is left as it starts (it lists no voices). */
  data class Pick(val name: String?, val ownLanguage: Boolean)

  private fun language(tag: String) = tag.substringBefore('-').substringBefore('_').lowercase()

  private fun usable(v: VoicePick.Candidate) = !v.network && !v.notInstalled

  /**
   * Whether another language's voice has to speak for [tag]: the engine refused it ([taken]
   * false), or it lists voices for the language and not one of them is downloaded.
   */
  fun needsOther(voices: List<VoicePick.Candidate>, tag: String, taken: Boolean): Boolean {
    val own = voices.filter { language(it.tag) == language(tag) }
    return !taken || (own.isNotEmpty() && own.all { it.notInstalled })
  }

  /**
   * The voices to try for [tag], at most one per step: one for the exact region, one for the
   * language, the phone's default ([default]), one in the phone's language ([phoneTag]), then any
   * other. With no voice list, the engine as it is; empty when no voice is on the phone.
   */
  fun order(voices: List<VoicePick.Candidate>, tag: String, default: String?, phoneTag: String): List<Pick> {
    if (voices.isEmpty()) return listOf(Pick(null, false))
    val on = voices.filter(::usable)
    fun ofLanguage(t: String) = on.filter { language(it.tag) == language(t) }
    val own = ofLanguage(tag)
    val picks =
      listOfNotNull(
        own.firstOrNull { it.tag.equals(tag, ignoreCase = true) },
        own.firstOrNull { it.name == default } ?: own.firstOrNull(),
        on.firstOrNull { it.name == default },
        ofLanguage(phoneTag).firstOrNull(),
        on.firstOrNull(),
      )
    return picks.distinctBy { it.name }.map { Pick(it.name, language(it.tag) == language(tag)) }
  }
}

/**
 * One line said once: each of [voices] is tried until one starts to speak. [say] hands the line to
 * the engine in that voice (false: refused). [ended] is told once: the voice that started, or null
 * when none did. Not thread-safe (called on one thread). Pure; tested in SpeakVoiceTest.
 */
class SayOnce<V : Any>(
  private val voices: List<V>,
  private val say: (V) -> Boolean,
  private val ended: (V?) -> Unit,
) {
  private var at = -1
  private var told = false

  /** The voice being tried. Its number is the utterance's, so a late report of another is ignored. */
  val attempt: Int
    get() = at

  /** It was said, or nothing more will be tried. */
  val over: Boolean
    get() = told

  /** Tries the next voice that takes the line. */
  fun next() {
    if (told) return
    while (++at < voices.size) if (say(voices[at])) return
    tell(null)
  }

  /** The phone began to speak attempt [n]. */
  fun started(n: Int) {
    if (n == at && n in voices.indices) tell(voices[n])
  }

  /** Attempt [n] ended with an error: the next voice, unless it had begun. */
  fun failed(n: Int) {
    if (n == at) next()
  }

  /** The call ended or time ran out: nothing more is tried. */
  fun giveUp() = tell(null)

  private fun tell(v: V?) {
    if (told) return
    told = true
    ended(v)
  }
}
