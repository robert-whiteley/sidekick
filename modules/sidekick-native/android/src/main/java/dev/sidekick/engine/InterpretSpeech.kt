package dev.sidekick.engine

import android.content.Context
import android.content.Intent
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/** An engine's voice as the pure pickers read it (TtsBinding.kt). */
internal fun voiceCandidate(v: android.speech.tts.Voice) =
  VoicePick.Candidate(
    v.name,
    v.locale.toLanguageTag(),
    v.isNetworkConnectionRequired,
    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED in v.features.orEmpty(),
  )

/**
 * The interpreter's voice (src/engine/interpreter.ts): the phone's speech engine, kept bound for
 * the app's run and rebuilt when it isn't.
 *
 * It used to be expo-speech's one TextToSpeech, made once and never again. On a Pixel 5 (vc21)
 * Google's speech process was frozen when the interpreter opened; that instance never bound, every
 * sentence logged "speak failed: not bound to TTS engine", and reopening the interpreter didn't
 * help. Here an instance that failed to start, is still not bound after [STALE_MS], or refuses to
 * speak is shut down and a new one made ([TtsBinding]); a sentence waits for the bound instance.
 * The JS side is told when a sentence really started (onStart), not when it was handed over.
 */
object InterpretSpeech {
  private const val TAG = "SidekickInterpret"
  /** How long a sentence waits for the engine to bind before it is given up (not spoken). */
  private const val BIND_MS = 10_000L
  /** An instance not bound by then is replaced (Google's process may have been frozen). */
  private const val STALE_MS = 6_000L

  @Volatile private var app: Context? = null
  private val worker = Executors.newSingleThreadExecutor { r -> Thread(r, "interpret-voice") }
  private val ids = AtomicInteger(0)
  private val utterances = Utterances()

  private val binding: TtsBinding<TextToSpeech> =
    TtsBinding<TextToSpeech>(
      create = { onInit ->
        Log.i(TAG, "binding the speech engine")
        val t = TextToSpeech(app!!) { s ->
          if (s != TextToSpeech.SUCCESS) Log.w(TAG, "speech engine failed to start ($s)")
          onInit(s == TextToSpeech.SUCCESS)
        }
        t.setOnUtteranceProgressListener(listener(t))
        t
      },
      shutdown = {
        utterances.failAll()
        runCatching { it.shutdown() }
      },
      staleMs = STALE_MS,
    )

  private fun listener(t: TextToSpeech): UtteranceProgressListener =
    object : UtteranceProgressListener() {
      override fun onStart(id: String?) {
        id?.let(utterances::started)
      }

      override fun onDone(id: String?) {
        id?.let { utterances.ended(it) }
      }

      override fun onStop(id: String?, interrupted: Boolean) {
        id?.let { utterances.ended(it) }
      }

      @Deprecated("Deprecated in Java")
      override fun onError(id: String?) {
        id?.let { utterances.ended(it) }
      }

      override fun onError(id: String?, code: Int) {
        Log.w(TAG, "sentence not spoken (error $code)")
        id?.let { utterances.ended(it) }
        // The engine went away under us: the next sentence gets a new instance.
        if (code == TextToSpeech.ERROR_SERVICE) binding.invalidate(t)
      }
    }

  /**
   * Speaks [text] in [tag] (BCP-47) at [rate] after what is queued. [done] gets true once the
   * phone starts saying it, false if it couldn't (no engine bound in time, no voice, an error,
   * or stopped first).
   */
  fun say(ctx: Context, text: String, tag: String, rate: Float, done: (Boolean) -> Unit) {
    app = ctx.applicationContext
    worker.execute {
      // A second try with a fresh instance when the first refuses ("not bound").
      for (attempt in 0..1) {
        val t = binding.get(BIND_MS)
        if (t == null) {
          Log.w(TAG, "speech engine not bound after $BIND_MS ms; sentence not spoken")
          break
        }
        val id = "interpret-${ids.incrementAndGet()}"
        try {
          when (useLanguage(t, tag)) {
            null -> {} // not bound after all: rebuild below
            false -> {
              Log.w(TAG, "no voice for $tag; sentence not spoken")
              done(false)
              return@execute
            }
            true -> {
              t.setSpeechRate(rate)
              utterances.add(id, done)
              if (t.speak(text, TextToSpeech.QUEUE_ADD, null, id) == TextToSpeech.SUCCESS) return@execute
              utterances.drop(id)
            }
          }
        } catch (e: Throwable) {
          utterances.drop(id)
          Log.w(TAG, "speak failed", e)
        }
        Log.w(TAG, "speech engine refused the sentence; rebuilding it (try ${attempt + 1})")
        binding.invalidate(t)
      }
      done(false)
    }
  }

  /** Stops speaking now; queued sentences are dropped. */
  fun stop() {
    runCatching { binding.ready()?.stop() }
    utterances.failAll()
  }

  /**
   * Picks the voice for [tag]: an installed offline voice for the exact region when there is one,
   * else the engine's voice for the language. True if set, false if the phone has none, null
   * when the engine answers as if it isn't bound (no voice list).
   */
  private fun useLanguage(t: TextToSpeech, tag: String): Boolean? {
    val voices = t.voices ?: return null
    val name =
      VoicePick.choose(
        voices.map(::voiceCandidate),
        tag,
      )
    val voice = name?.let { n -> voices.firstOrNull { it.name == n } }
    if (voice != null && t.setVoice(voice) == TextToSpeech.SUCCESS) return true
    return t.setLanguage(Locale.forLanguageTag(tag)) >= TextToSpeech.LANG_AVAILABLE
  }

  /**
   * "ready" (an installed offline voice), "download" (the engine has one but it isn't on the
   * phone yet), "missing" (no voice for this language), "pending" (the engine isn't bound yet:
   * ask again) or "none" (no speech engine on the phone at all).
   */
  fun status(ctx: Context, tag: String, waitMs: Long = 4_000): String {
    app = ctx.applicationContext
    val t = binding.get(waitMs) ?: return if (noEngine(ctx)) "none" else "pending"
    return try {
      val voices = t.voices
      if (voices == null) {
        // Bound by its callback but not answering: a new instance for the next check.
        binding.invalidate(t)
        return "pending"
      }
      val locale = Locale.forLanguageTag(tag)
      val same = voices.filter { it.locale.language == locale.language }
      val offline = same.filter { !it.isNetworkConnectionRequired }
      if (offline.any { TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }) return "ready"
      if (same.isNotEmpty()) return "download"
      when (t.isLanguageAvailable(locale)) {
        TextToSpeech.LANG_MISSING_DATA -> "download"
        TextToSpeech.LANG_NOT_SUPPORTED -> "missing"
        else -> "ready"
      }
    } catch (e: Throwable) {
      Log.w(TAG, "voice check failed", e)
      binding.invalidate(t)
      "pending"
    }
  }

  private fun noEngine(ctx: Context): Boolean =
    runCatching {
        ctx.packageManager.queryIntentServices(Intent(TextToSpeech.Engine.INTENT_ACTION_TTS_SERVICE), 0).isEmpty()
      }
      .getOrDefault(false)
}
