package dev.sidekick.engine

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import com.k2fsa.sherpa.onnx.GenerationConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsPocketModelConfig
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/**
 * Sidekick's spoken voice, shared by the app and the background service. Sentences are queued as
 * the answer streams in; each is synthesised with Kyutai Pocket TTS (sherpa-onnx) and streamed to
 * an AudioTrack while it is still being generated.
 *
 * One voice per phone, never switching mid-use: Pocket is timed once in the background (after it
 * is downloaded) and kept only if its first sound comes within [VoiceChoice.MAX_FIRST_SOUND_MS];
 * otherwise, and until that is decided, the system voice speaks. The owner can force either.
 *
 * [Turns] is kept in step so the mic knows when Sidekick is talking (barge-in, echo) and when the
 * follow-up window is open.
 */
object Voice {
  private const val TAG = "SidekickVoice"
  const val DIR = "sherpa-onnx-pocket-tts-int8-2026-01-26"
  private const val PREFS = "sidekick"
  private const val KEY_CHOICE = "voice.choice"
  private const val KEY_MEASURED = "voice.measuredMs"
  private const val KEY_OVERRIDE = "voice.override"
  /** BCP-47 tag of the language Sidekick speaks ("" = the phone's); see language-logic.ts. */
  private const val KEY_LANGUAGE = "voice.language"
  private const val TEST_SENTENCE = "Sure, here is what I found."
  private const val DUCK_VOLUME = 0.25f
  private const val HOLD_GRACE_MS = 300L
  /** How long a sentence waits for the system voice's engine to bind before it is dropped. */
  private const val SYSTEM_BIND_MS = 8_000L
  /** A system voice engine not bound by then is replaced (Google's process may have been frozen). */
  private const val SYSTEM_STALE_MS = 6_000L

  val turns = Turns()

  private val worker = Executors.newSingleThreadExecutor { r -> Thread(r, "sidekick-voice") }
  /** Bumped by [stop]; work queued under an older generation is skipped. */
  private val generation = AtomicInteger(0)
  private val pending = AtomicInteger(0)
  @Volatile private var endRequested = false

  @Volatile private var tts: OfflineTts? = null
  @Volatile private var ttsFailed = false
  @Volatile private var deciding = false
  @Volatile private var decideLater: Context? = null
  /** The voice of the answer being spoken, fixed when its first sentence is queued. */
  @Volatile private var answerGen = -1
  @Volatile private var answerEngine = "system"
  private var reference: FloatArray? = null
  private var referenceRate = 24000
  @Volatile private var track: AudioTrack? = null
  @Volatile private var volume = 1f
  /** Speech speed (1 = normal, 0.5–2): "speak slower / faster" in Settings or by voice. */
  @Volatile private var speechRate = 1f

  fun setRate(r: Float) {
    speechRate = r.coerceIn(0.5f, 2f)
    track?.let { applyRate(it) }
  }

  // Time-stretch (pitch kept) on the neural voice's track.
  private fun applyRate(t: AudioTrack) {
    try {
      t.playbackParams = android.media.PlaybackParams().setSpeed(speechRate).setPitch(1f)
    } catch (e: Exception) {
      Log.w(TAG, "speech speed $speechRate not supported", e)
    }
  }

  /** Context for making the system voice's engine (set before its first use). */
  @Volatile private var systemCtx: Context? = null
  /**
   * The system voice's TextToSpeech, rebuilt when it can't be used (TtsBinding): one that failed
   * to start, isn't bound within [SYSTEM_STALE_MS], or refuses a sentence is shut down and a new
   * one made. It used to be made once: when Google's speech process was frozen at that moment
   * the instance never bound and the system voice stayed silent for the app's run (the same
   * failure as the interpreter's voice, Pixel 5 vc21).
   */
  private val system: TtsBinding<TextToSpeech> =
    TtsBinding(
      create = { onInit ->
        val ctx = systemCtx!!
        lateinit var t: TextToSpeech
        t = TextToSpeech(ctx) { status ->
          if (status == TextToSpeech.SUCCESS) {
            // The language is set once it is bound (setLanguage before that does nothing).
            useLanguage(t, ctx)
          } else {
            Log.w(TAG, "system voice failed to start ($status)")
          }
          onInit(status == TextToSpeech.SUCCESS)
        }
        t.setOnUtteranceProgressListener(systemListener(t))
        t
      },
      shutdown = {
        // Sentences queued on it will never report back.
        systemPending.set(0)
        runCatching { it.shutdown() }
      },
      staleMs = SYSTEM_STALE_MS,
    )
  private val systemPending = AtomicInteger(0)

  /** Told when Sidekick finishes an answer (the follow-up window opens), or is stopped (true). */
  @Volatile var onIdle: ((stopped: Boolean) -> Unit)? = null

  fun speaking(): Boolean {
    if (pending.get() > 0) return true
    val sys = systemPending.get()
    if (sys <= 0) return false
    // A sentence the phone's voice took but never reported back on (no done, error or stop) would
    // keep "speaking" true for good: every line after it is dropped as Sidekick's own echo and the
    // reply window never opens. Past the limit it is counted as finished, and said in the log.
    val now = System.currentTimeMillis()
    if (!VoiceStuck.stuck(sys, systemChangedAt, now, VoiceStuck.LIMIT_MS)) return true
    if (systemPending.compareAndSet(sys, 0)) {
      Log.w(TAG, "system voice: $sys sentence(s) never reported back in ${now - systemChangedAt} ms; counted as finished")
      maybeIdle()
    }
    return pending.get() > 0
  }

  /** When the count of sentences waiting on the phone's voice last changed. */
  @Volatile private var systemChangedAt = 0L

  fun modelReady(ctx: Context): Boolean = File("${Speech.modelsDir(ctx)}/$DIR/lm_main.int8.onnx").canRead()

  data class Info(val choice: String?, val measuredMs: Long?, val override: String, val active: String)

  private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** What was decided for this phone ("pocket" / "system", null until measured), and what speaks now. */
  fun info(ctx: Context): Info {
    val p = prefs(ctx)
    val measured = p.getLong(KEY_MEASURED, -1L).takeIf { it >= 0 }
    return Info(p.getString(KEY_CHOICE, null), measured, p.getString(KEY_OVERRIDE, "auto") ?: "auto", engineName(ctx))
  }

  /** The owner's choice in Settings: "auto" (recommended), "pocket" or "system". */
  fun setOverride(ctx: Context, choice: String) {
    val c = if (choice in VoiceChoice.OVERRIDES) choice else "auto"
    prefs(ctx).edit().putString(KEY_OVERRIDE, c).apply()
    decideSoon(ctx)
  }

  /**
   * The language answers are spoken in ("" = the phone's). Pocket TTS is English only, so any
   * other language uses the system voice in that language.
   */
  fun setLanguage(ctx: Context, tag: String) {
    prefs(ctx).edit().putString(KEY_LANGUAGE, tag).apply()
    system.ready()?.let { useLanguage(it, ctx) }
  }

  /**
   * The system voice in the language of answers. The engine may refuse it, or take it with no
   * voice of it on the phone, and every sentence was then silent: the phone's default voice (or
   * another one on it) speaks instead. A voice that needs the internet, when that is all there
   * is for the language, is left to the engine as before.
   */
  private fun useLanguage(t: TextToSpeech, ctx: Context) {
    runCatching {
        val locale = speakLocale(ctx)
        val tag = locale.toLanguageTag()
        val taken = t.setLanguage(locale) >= TextToSpeech.LANG_AVAILABLE
        val voices = t.voices.orEmpty()
        val known = voices.map(::voiceCandidate)
        if (!SpeakVoice.needsOther(known, tag, taken)) return
        val name =
          SpeakVoice.order(known, tag, t.defaultVoice?.name, Locale.getDefault().toLanguageTag())
            .firstOrNull()
            ?.name
        val set = voices.firstOrNull { it.name == name }?.let { t.setVoice(it) == TextToSpeech.SUCCESS } == true
        Log.w(TAG, "no voice for $tag on the phone; ${if (set) "another of its voices speaks" else "no other voice set"}")
      }
      .onFailure { Log.w(TAG, "system voice language not set", it) }
  }

  private fun speakLocale(ctx: Context): Locale {
    val tag = prefs(ctx).getString(KEY_LANGUAGE, "") ?: ""
    return if (tag.isBlank()) Locale.getDefault() else Locale.forLanguageTag(tag)
  }

  /** Which voice answers now: "pocket" or "system". */
  fun engineName(ctx: Context): String {
    val p = prefs(ctx)
    return VoiceChoice.active(
      override = p.getString(KEY_OVERRIDE, "auto") ?: "auto",
      decided = p.getString(KEY_CHOICE, null),
      pocketUsable = !ttsFailed && modelReady(ctx) && VoiceChoice.pocketSpeaks(speakLocale(ctx).language),
    )
  }

  /**
   * Times Pocket's first sound once, in the background, when it is downloaded and not yet decided.
   * Runs on the voice thread, so it never overlaps speech.
   */
  fun decideSoon(ctx: Context) {
    val app = ctx.applicationContext
    if (deciding || prefs(app).getString(KEY_CHOICE, null) != null || !modelReady(app)) return
    deciding = true
    worker.execute {
      try {
        val ms = measureFirstSound(app)
        val choice = VoiceChoice.decide(ms)
        prefs(app).edit().putString(KEY_CHOICE, choice).putLong(KEY_MEASURED, ms ?: -1L).apply()
        Log.i(TAG, "voice for this phone: $choice (Pocket first sound ${ms ?: "failed"} ms)")
        if (choice == "system") releaseTts()
      } catch (t: Throwable) {
        Log.w(TAG, "voice timing failed", t)
      } finally {
        deciding = false
      }
    }
  }

  /** Best first-sound time of two silent runs (the first includes warm-up); null if Pocket fails. */
  private fun measureFirstSound(ctx: Context): Long? {
    val engine = loadTts(ctx) ?: return null
    val cfg =
      GenerationConfig().apply {
        referenceAudio = reference
        referenceSampleRate = referenceRate
      }
    var best: Long? = null
    repeat(2) {
      val start = System.nanoTime()
      var first = -1L
      engine.generateWithConfigAndCallback(
        TEST_SENTENCE,
        cfg,
        TtsChunks {
          if (first < 0) first = (System.nanoTime() - start) / 1_000_000
          0 // first chunk is enough: stop generating
        },
      )
      if (first >= 0) best = minOf(best ?: first, first)
    }
    return best
  }

  private fun releaseTts() {
    val t = tts ?: return
    tts = null
    runCatching { t.release() }
  }

  /** Starts an answer; pass the result to [say] so a stopped answer can't speak again. */
  fun begin(): Int = generation.get()

  /** Queues one sentence of the answer started with [begin] (dropped if it was stopped since). */
  fun say(ctx: Context, sentence: String, answer: Int = generation.get()) {
    val text = sentence.replace(Regex("[*_`#>]+"), "").replace(Regex("\\[(.*?)\\]\\(.*?\\)"), "$1").trim()
    val gen = answer
    if (text.isEmpty() || gen != generation.get()) return
    val app = ctx.applicationContext
    endRequested = false
    pending.incrementAndGet()
    focusCtx = app
    AudioSession.get(app)
    syncSession()
    turns.speaking(text, System.currentTimeMillis())
    MicLoop.startConversation(app)
    // The voice is chosen once per answer: it never changes between its sentences.
    if (answerGen != gen) {
      answerGen = gen
      answerEngine = engineName(app)
      // Not now (it would hold up this answer): once it has been spoken.
      if (answerEngine == "system") decideLater = app
    }
    val engineForAnswer = answerEngine
    worker.execute {
      try {
        if (gen != generation.get()) return@execute
        if (engineForAnswer != "pocket" || !speakNeural(app, text, gen)) speakSystem(app, text, gen)
      } catch (t: Throwable) {
        Log.w(TAG, "speak failed", t)
      } finally {
        if (pending.decrementAndGet() == 0) maybeIdle()
        syncSession()
      }
    }
  }

  /** The answer is complete: when the queue drains, the follow-up window opens. */
  fun end(answer: Int = generation.get()) {
    if (answer != generation.get()) return
    endRequested = true
    if (!speaking()) maybeIdle()
  }

  /**
   * Stops talking now. [reply]: the follow-up window opens (the owner talked over it, barge-in,
   * and their words are the reply). The Stop button and the speaker toggle pass false: a stop
   * the person asked for closes the exchange and opens no microphone ("Listening…" after the
   * speaker was tapped, owner's phone, build 32).
   */
  fun stop(reply: Boolean = true) {
    generation.incrementAndGet()
    endRequested = true
    track?.let {
      runCatching {
        it.pause()
        it.flush()
      }
    }
    runCatching { system.ready()?.stop() }
    systemPending.set(0)
    volume = 1f
    hold.stop()
    if (reply) turns.finished(System.currentTimeMillis()) else turns.stoppedByUser(System.currentTimeMillis())
    onIdle?.invoke(true)
  }

  /**
   * Opens the follow-up window with nothing said (an answer, a card or a question of Sidekick's
   * was only shown): the mic hears the next line as a reply, as after a spoken answer
   * ([Turns.awaitReply]).
   */
  fun listenForReply(ctx: Context) {
    turns.awaitReply(System.currentTimeMillis())
    // A mic that gives no audio is opened again here (MicLoop.kickIfStalled); its state is logged,
    // so a reply that leaves no line can be told from a mic that heard nothing (vc23).
    MicLoop.startConversation(ctx.applicationContext)
    Log.i(TAG, "reply window open: a card waits for a yes or no (${MicLoop.describe()})")
  }

  /** Turns the voice down while the user might be starting to talk over it. */
  fun duck(on: Boolean) {
    volume = if (on) DUCK_VOLUME else 1f
    track?.let { runCatching { it.setVolume(volume) } }
    if (on) Log.d(TAG, "ducked")
  }

  /** The headset-button media session says PLAYING only while we speak (errors included). */
  private fun syncSession() = hold.update(speaking())

  @Volatile private var focusCtx: Context? = null
  private var focusRequest: android.media.AudioFocusRequest? = null
  private val graceExec = java.util.concurrent.Executors.newSingleThreadScheduledExecutor { r ->
    Thread(r, "voice-hold").apply { isDaemon = true }
  }

  /**
   * Audio focus (music ducks under the answer) and the media session's PLAYING state are held
   * across the sentences of an answer, with a short grace period, and let go when it ends.
   */
  private val hold =
    SpeechHold(
      graceMs = HOLD_GRACE_MS,
      schedule = { ms, task ->
        val f = graceExec.schedule({ runCatching(task) }, ms, java.util.concurrent.TimeUnit.MILLISECONDS)
        ({ f.cancel(false); Unit })
      },
      acquire = {
        dev.sidekick.engine.usb.MediaButtons.setPlaying(true)
        runCatching {
          val am = focusCtx?.getSystemService(android.media.AudioManager::class.java)
          val req =
            android.media.AudioFocusRequest.Builder(android.media.AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
              .setAudioAttributes(
                AudioAttributes.Builder()
                  .setUsage(AudioAttributes.USAGE_ASSISTANT)
                  .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                  .build()
              )
              .setOnAudioFocusChangeListener {}
              .build()
          if (am != null) {
            am.requestAudioFocus(req)
            focusRequest = req
          }
        }
      },
      release = {
        dev.sidekick.engine.usb.MediaButtons.setPlaying(false)
        runCatching {
          focusRequest?.let { focusCtx?.getSystemService(android.media.AudioManager::class.java)?.abandonAudioFocusRequest(it) }
        }
        focusRequest = null
      },
    )

  /** Whether the voice holds focus now (the media session reads this). */
  fun holding(): Boolean = hold.isHeld

  private fun maybeIdle() {
    if (!endRequested || speaking()) return
    turns.finished(System.currentTimeMillis())
    onIdle?.invoke(false)
    decideLater?.let {
      decideLater = null
      decideSoon(it)
    }
  }

  // --- Neural voice (Pocket TTS) ---

  private fun loadTts(ctx: Context): OfflineTts? {
    tts?.let { return it }
    if (ttsFailed || !modelReady(ctx)) return null
    return try {
      val d = "${Speech.modelsDir(ctx)}/$DIR"
      val cfg =
        OfflineTtsConfig(
          model =
            OfflineTtsModelConfig(
              pocket =
                OfflineTtsPocketModelConfig(
                  lmFlow = "$d/lm_flow.int8.onnx",
                  lmMain = "$d/lm_main.int8.onnx",
                  encoder = "$d/encoder.onnx",
                  decoder = "$d/decoder.int8.onnx",
                  textConditioner = "$d/text_conditioner.onnx",
                  vocabJson = "$d/vocab.json",
                  tokenScoresJson = "$d/token_scores.json",
                ),
              numThreads = 2,
            ),
        )
      val ref = Wav.readMono(File("$d/test_wavs/bria.wav"))
      reference = ref.first
      referenceRate = ref.second
      OfflineTts(null, cfg).also { tts = it }
    } catch (t: Throwable) {
      Log.w(TAG, "Pocket TTS failed to load; using the system voice", t)
      ttsFailed = true
      null
    }
  }

  /** Speaks [text] with Pocket TTS; false if it failed to load (the system voice says it). */
  private fun speakNeural(ctx: Context, text: String, gen: Int): Boolean {
    val engine = loadTts(ctx) ?: return false
    val out = ensureTrack(engine.sampleRate())
    val cfg =
      GenerationConfig().apply {
        referenceAudio = reference
        referenceSampleRate = referenceRate
      }
    // Left over from a stopped answer: never play it.
    if (out.playState != AudioTrack.PLAYSTATE_PLAYING) out.flush()
    val start = System.nanoTime()
    var firstChunkMs = -1L
    var playNs = 0L
    val audio =
      engine.generateWithConfigAndCallback(
        text,
        cfg,
        TtsChunks { chunk ->
          if (gen != generation.get()) return@TtsChunks 0 // stopped: end generation
          if (firstChunkMs < 0) firstChunkMs = (System.nanoTime() - start) / 1_000_000
          if (out.playState != AudioTrack.PLAYSTATE_PLAYING) out.play()
          val w0 = System.nanoTime()
          noteLevel(chunk)
          out.write(chunk, 0, chunk.size, AudioTrack.WRITE_BLOCKING)
          playNs += System.nanoTime() - w0
          1
        },
      )
    if (gen != generation.get()) return true
    // Wall time includes waiting for playback (blocking writes), so the speed signal is how long
    // the first sound took.
    val audioSec = audio.samples.size.toFloat() / audio.sampleRate
    val vkey = printKey(ctx, "pocket")
    if (TtsPrint.wants(vkey)) TtsPrint.offer(vkey, Resampler(audio.sampleRate).process(audio.samples))
    Log.i(TAG, "pocket: ${"%.2f".format(audioSec)} s audio, first sound $firstChunkMs ms")
    // Time spent making sound, without the waiting for the speaker to play what was written.
    val synthMs = ((System.nanoTime() - start) - playNs) / 1_000_000
    Hw.log("tts", "backend" to "cpu", "synthOnly" to "${synthMs}ms", "audio" to "${(audioSec * 1000).toLong()}ms", "firstSound" to "${firstChunkMs}ms")
    if (pending.get() <= 1) drain(out)
    return true
  }

  private fun ensureTrack(rate: Int): AudioTrack {
    track?.takeIf { it.sampleRate == rate }?.let { return it }
    track?.release()
    val min = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT)
    val t =
      AudioTrack.Builder()
        .apply { AudioSession.id.takeIf { it != 0 }?.let { setSessionId(it) } } // the mic's session: the echo canceller's reference
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(playbackUsage())
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
        )
        .setAudioFormat(
          AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
            .setSampleRate(rate)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()
        )
        // ~250 ms: small, so stopping is near-instant and little is left to flush.
        .setBufferSizeInBytes(maxOf(min, rate / 4 * 4))
        .setTransferMode(AudioTrack.MODE_STREAM)
        .build()
    t.setVolume(volume)
    if (speechRate != 1f) applyRate(t)
    dev.sidekick.engine.usb.AudioRoutes.applyOutput(t) // headphones / chosen speaker
    track = t
    return t
  }

  /** Waits until everything written has been heard (or [stop] was called). */
  private fun drain(t: AudioTrack) {
    val gen = generation.get()
    val deadline = System.currentTimeMillis() + 2000
    var last = -1
    while (gen == generation.get() && System.currentTimeMillis() < deadline) {
      val head = t.playbackHeadPosition
      if (head == last) break // nothing more is playing
      last = head
      Thread.sleep(60)
    }
  }

  // --- System voice (fallback) ---

  /**
   * Speaks [text] with the phone's voice, waiting for its engine to bind. A sentence the engine
   * refuses ("not bound to TTS engine") is tried once more on a new engine.
   */
  private fun speakSystem(ctx: Context, text: String, gen: Int) {
    systemCtx = ctx.applicationContext
    for (attempt in 0..1) {
      val t = system.get(SYSTEM_BIND_MS)
      if (t == null) {
        Log.w(TAG, "system voice not bound after $SYSTEM_BIND_MS ms; sentence not spoken")
        return
      }
      // Stopped while it waited for the engine: not said.
      if (gen != generation.get()) return
      systemChangedAt = System.currentTimeMillis()
      systemPending.incrementAndGet()
      val ok =
        try {
          val params =
            Bundle().apply {
              putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume)
              AudioSession.id.takeIf { it != 0 }?.let { putInt(TextToSpeech.Engine.KEY_PARAM_SESSION_ID, it) }
            }
          t.setAudioAttributes(
            AudioAttributes.Builder().setUsage(playbackUsage()).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
          )
          t.setSpeechRate(speechRate)
          val said = t.speak(text, TextToSpeech.QUEUE_ADD, params, "s${System.nanoTime()}") == TextToSpeech.SUCCESS
          if (said) learnSystemPrint(ctx, t, text)
          said
        } catch (e: Throwable) {
          Log.w(TAG, "system speak failed", e)
          false
        }
      if (ok) return
      systemDone()
      Log.w(TAG, "system voice refused the sentence; rebuilding it (try ${attempt + 1})")
      system.invalidate(t)
    }
  }

  /**
   * How loud Sidekick's own voice is now (RMS 0..1 of the samples it plays), for the barge-in
   * level check; unknown for the system voice (it gives no samples).
   */
  @Volatile private var playLevel = 0f
  @Volatile private var playLevelAt = 0L

  private fun noteLevel(chunk: FloatArray) {
    playLevel = BargeIn.rms(chunk)
    playLevelAt = System.currentTimeMillis()
  }

  /** The level Sidekick's voice plays at, or -1 when not known (system voice, or nothing played just now). */
  fun playbackLevel(): Float = if (System.currentTimeMillis() - playLevelAt < 400) playLevel else -1f

  /**
   * In voice chat Sidekick plays on the voice-communication path, the one the platform echo
   * canceller on the mic (also voice communication, same audio session) takes as its reference.
   */
  private fun playbackUsage() =
    if (turns.held()) AudioAttributes.USAGE_VOICE_COMMUNICATION else AudioAttributes.USAGE_ASSISTANT

  /** The voice a voiceprint is kept for: its engine and language. */
  private fun printKey(ctx: Context, engine: String) = engine + ":" + speakLocale(ctx).toLanguageTag()

  /**
   * Sidekick's system voice synthesized to a file once (the same text it speaks) for its voiceprint
   * (TtsPrint); the file is read when done and deleted. Never played, never kept.
   */
  private fun learnSystemPrint(ctx: Context, t: TextToSpeech, text: String) {
    val key = printKey(ctx, "system")
    if (!TtsPrint.wants(key)) return
    val f = File(ctx.cacheDir, "tts-print-${System.nanoTime()}.wav")
    try {
      if (t.synthesizeToFile(text, Bundle(), f, "p${System.nanoTime()}") != TextToSpeech.SUCCESS) return
    } catch (e: Throwable) {
      return
    }
    Thread {
      try {
        var last = -1L
        var tries = 0
        // The file is finished when it stops growing.
        while (tries++ < 40) {
          Thread.sleep(250)
          val n = f.length()
          if (n > 44 && n == last) break
          last = n
        }
        if (f.length() > 44) TtsPrint.offer(key, Wav.read16kMono(f))
      } catch (e: Throwable) {
        Log.w(TAG, "voiceprint of the system voice not taken", e)
      } finally {
        f.delete()
      }
    }.apply { isDaemon = true; start() }
  }

  /** The file synthesis for the voiceprint is not a sentence of the answer. */
  private fun isPrint(id: String?) = id?.startsWith("p") == true

  private fun systemListener(t: TextToSpeech): UtteranceProgressListener =
    object : UtteranceProgressListener() {
      override fun onStart(id: String?) {}

      override fun onDone(id: String?) { if (!isPrint(id)) systemDone() }

      @Deprecated("Deprecated in Java")
      override fun onError(id: String?) { if (!isPrint(id)) systemDone() }

      override fun onError(id: String?, code: Int) {
        if (isPrint(id)) return
        Log.w(TAG, "system voice: sentence not spoken (error $code)")
        systemDone()
        // The engine went away: the next sentence gets a new one; nothing queued on it will end.
        if (code == TextToSpeech.ERROR_SERVICE) {
          Log.w(TAG, "system voice lost its engine; rebuilding it")
          system.invalidate(t)
          maybeIdle()
        }
      }

      override fun onStop(id: String?, interrupted: Boolean) { if (!isPrint(id)) systemDone() }
    }

  private fun systemDone() {
    systemChangedAt = System.currentTimeMillis()
    if (systemPending.get() > 0 && systemPending.decrementAndGet() == 0) maybeIdle()
    syncSession()
  }
}

/**
 * sherpa-onnx's native code calls `invoke([F)Ljava/lang/Integer;` on the chunk callback by name. A
 * plain lambda is rewritten by R8 in release builds (the app aborted on the first spoken answer),
 * so this named class is kept as-is (consumer-rules.pro).
 */
class TtsChunks(private val onChunk: (FloatArray) -> Int) : (FloatArray) -> Int {
  override fun invoke(samples: FloatArray): Int = onChunk(samples)
}

/** The one-voice-per-phone rule. Pure; tested. */
object VoiceChoice {
  /** Pocket is kept only if a short sentence's first sound comes within this. */
  const val MAX_FIRST_SOUND_MS = 1000L
  val OVERRIDES = setOf("auto", "pocket", "system")

  /** From the timing run: null (Pocket failed) or too slow means the system voice. */
  fun decide(firstSoundMs: Long?): String =
    if (firstSoundMs != null && firstSoundMs <= MAX_FIRST_SOUND_MS) "pocket" else "system"

  /** Pocket TTS only speaks English. [language] is an ISO 639 code ("en", "de"). */
  fun pocketSpeaks(language: String): Boolean = language.isEmpty() || language == "en"

  /** The voice that speaks: the owner's override, else the decision; system until decided. */
  fun active(override: String, decided: String?, pocketUsable: Boolean): String {
    val want = if (override == "pocket" || override == "system") override else decided ?: "system"
    return if (want == "pocket" && pocketUsable) "pocket" else "system"
  }
}
