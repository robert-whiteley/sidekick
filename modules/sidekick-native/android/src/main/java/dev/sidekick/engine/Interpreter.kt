package dev.sidekick.engine

import android.content.Context
import android.content.Intent
import android.speech.tts.TextToSpeech
import android.util.Log
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineCanaryModelConfig
import com.k2fsa.sherpa.onnx.OfflineDolphinModelConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineNemoEncDecCtcModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineWhisperModelConfig
import java.io.File

/**
 * Speech-to-text for the interpreter (src/engine/interpreter.ts): the other person's language is
 * heard by Canary 180M flash (German, Spanish, French; told the language), Parakeet v3 (the other
 * European languages), Parakeet ja (a NeMo CTC model, Japanese), Dolphin small (a CTC model,
 * Arabic) or Whisper small (told the language), loaded on demand and released when the
 * conversation ends. When Listen already runs Parakeet v3, that copy is used instead of loading a
 * second one.
 */
object InterpretAsr {
  private const val TAG = "SidekickInterpret"
  private var rec: OfflineRecognizer? = null
  private var key: String? = null

  /**
   * One side's push-to-talk clip → text: [kind] "main" with the usual speech-to-text (the
   * owner's English), the others with [transcribe]. A quiet clip is raised to speech level first
   * (ClipGain). Then the voice detector (Silero, the one Listen uses) decides whether anyone
   * spoke at all: a clip with no speech in it is "" ("Didn't catch that"), never handed to a
   * model that writes something for any sound (Canary, Whisper). The detector is what needs the
   * gain: it goes by level, and on the laptop it found speech in 0 of 24 room-and-noise clips at
   * -70 dBFS as they came and in 24 of 24 once raised, while pink noise alone was never speech
   * at any level (docs/BENCH.md "Interpreter: German heard as English"). The speech models
   * themselves normalise their features per clip, so the gain changes little for them.
   */
  fun hear(ctx: Context, kind: String, dir: String, language: String, audio: FloatArray): String {
    val g = ClipGain.gain(audio)
    val a = ClipGain.apply(audio)
    // Without the speech models (or if the detector fails) the clip goes on as before.
    val speech = runCatching { Speech.engine(ctx, MicLoop.wakeKeywords).speechPieces(a) }.getOrNull()
    Log.i(
      TAG,
      "clip $kind $language: ${"%.1f".format(ClipGain.speechDbfs(audio))} dBFS, gain " +
        "${"%.1f".format(20 * kotlin.math.log10(g.toDouble()))} dB, speech pieces ${speech?.size ?: "?"}",
    )
    if (speech != null && speech.isEmpty()) return ""
    return if (kind == "main") Speech.engine(ctx, MicLoop.wakeKeywords).transcribe(a)
    else transcribe(ctx, kind, dir, language, a)
  }

  /**
   * [kind] "canary", "parakeet", "nemo_ctc", "dolphin" or "whisper"; [dir] the model folder;
   * [language] ISO 639-1 (Canary, Whisper). Parakeet v3 and Dolphin pick the language
   * themselves: neither has a language option in sherpa-onnx (2.0.2) nor a language token to
   * force. When unsure (a speaker across a room, noise) Parakeet v3 falls back to English words:
   * on the laptop, German at 5 dB SNR through a small speaker in a room came out as English in
   * most clips (character error rate 0.57), where Canary told "de" stayed German (0.15). So
   * German, Spanish and French go to Canary with the language set; for the others the chat
   * model judges whether the line is their language (interpreter-heard.ts).
   */
  @Synchronized
  fun transcribe(ctx: Context, kind: String, dir: String, language: String, audio: FloatArray): String {
    val models = Speech.modelsDir(ctx)
    if (kind == "parakeet" && AsrChoice.dir(models) == dir) {
      return Speech.engine(ctx, MicLoop.wakeKeywords).transcribe(audio)
    }
    val k = "$kind|$dir|$language"
    if (key != k) {
      unload()
      rec = build(models, kind, dir, language)
      key = k
    }
    val r = rec!!
    val s = r.createStream()
    try {
      s.acceptWaveform(audio, SAMPLE_RATE)
      r.decode(s)
      return clean(r.getResult(s).text)
    } finally {
      s.release()
    }
  }

  /**
   * The interpreter is opening: loads what the first turn will use, so it is heard as fast as the
   * later ones (Pixel 5, 4 Dec: 7.1 s for the first line, 1.6–2.1 s after). The usual speech
   * models (the owner's English and the voice detector [hear] asks first), then [kind]'s own
   * model unless Listen's copy serves it. A turn that ends meanwhile waits for this load under
   * the same lock and never loads a second copy. Never throws: [hear] reports what is missing.
   */
  @Synchronized
  fun warm(ctx: Context, kind: String, dir: String, language: String) {
    val t0 = System.nanoTime()
    val usual = runCatching { Speech.engine(ctx, MicLoop.wakeKeywords) }.isSuccess
    // Let go after a quiet while: loaded again now rather than at the first line.
    if (usual) runCatching { SpeechEngine.warmAsr() }
    val own =
      runCatching {
        val models = Speech.modelsDir(ctx)
        val k = "$kind|$dir|$language"
        if (kind == "main" || (kind == "parakeet" && AsrChoice.dir(models) == dir)) return@runCatching "shared"
        if (key != k) {
          unload()
          rec = build(models, kind, dir, language)
          key = k
        }
        "loaded"
      }.getOrElse { "failed" }
    Log.i(
      TAG,
      "ahead of the first turn: $kind $language $own, usual speech models ${if (usual) "in" else "not loaded"}, " +
        "${(System.nanoTime() - t0) / 1_000_000} ms",
    )
  }

  /**
   * Whisper sometimes adds bracketed sound tags ("[Music]", "(laughs)"); they aren't speech.
   * Canary writes a space before punctuation, sometimes twice ("Orten .", "ist ? ?"); one mark
   * is kept, against the word.
   */
  private fun clean(t: String): String =
    t.replace(Regex("\\[[^\\]]*\\]|\\([^)]*\\)"), " ")
      .replace(Regex("\\s+"), " ")
      .replace(Regex(" ?([.,!?;:])(?: \\1)*"), "$1")
      .trim()

  private fun build(models: String, kind: String, dir: String, language: String): OfflineRecognizer {
    val d = "$models/$dir"
    val model =
      if (kind == "whisper") {
        val size = dir.removePrefix("sherpa-onnx-whisper-")
        OfflineModelConfig(
          whisper =
            OfflineWhisperModelConfig(
              encoder = "$d/$size-encoder.int8.onnx",
              decoder = "$d/$size-decoder.int8.onnx",
              language = language,
              task = "transcribe",
            ),
          tokens = "$d/$size-tokens.txt",
          modelType = "whisper",
          numThreads = 4,
        )
      } else if (kind == "canary") {
        // Told the language both ways: the same language in and out is transcription (with
        // "de" in and "en" out it would translate).
        OfflineModelConfig(
          canary =
            OfflineCanaryModelConfig(
              encoder = "$d/encoder.int8.onnx",
              decoder = "$d/decoder.int8.onnx",
              srcLang = language,
              tgtLang = language,
              usePnc = true,
            ),
          tokens = "$d/tokens.txt",
          numThreads = 4,
        )
      } else if (kind == "dolphin") {
        OfflineModelConfig(
          dolphin = OfflineDolphinModelConfig(model = "$d/model.int8.onnx"),
          tokens = "$d/tokens.txt",
          numThreads = 4,
        )
      } else if (kind == "nemo_ctc") {
        OfflineModelConfig(
          nemo = OfflineNemoEncDecCtcModelConfig(model = "$d/model.int8.onnx"),
          modelType = "nemo_ctc",
          tokens = "$d/tokens.txt",
          numThreads = 4,
        )
      } else {
        OfflineModelConfig(
          transducer =
            OfflineTransducerModelConfig(
              encoder = "$d/encoder.int8.onnx",
              decoder = "$d/decoder.int8.onnx",
              joiner = "$d/joiner.int8.onnx",
            ),
          modelType = "nemo_transducer",
          tokens = "$d/tokens.txt",
          numThreads = 4,
        )
      }
    check(File(model.tokens).canRead()) { "Speech model missing: $dir" }
    Log.i(TAG, "loading $kind $dir $language")
    return OfflineRecognizer(
      null,
      OfflineRecognizerConfig(featConfig = FeatureConfig(sampleRate = SAMPLE_RATE, featureDim = 80), modelConfig = model),
    )
  }

  @Synchronized
  fun unload() {
    rec?.release()
    rec = null
    key = null
  }
}

/** Whether the phone has an offline voice for a language, and where to get one. */
object InterpretVoices {
  /**
   * "ready", "download", "missing", "pending" (the speech engine isn't bound yet: ask again) or
   * "none" (no speech engine at all). Asked of the instance that speaks (InterpretSpeech), so a
   * slow start of the engine is waited for once, not reported as no engine.
   */
  fun status(ctx: Context, tag: String): String = InterpretSpeech.status(ctx, tag)

  /**
   * Opens the voice download screen of the phone's default speech engine (the one [status] asks
   * and the translations are spoken with). The bare intent can open another engine's screen
   * (Google's on a phone whose default is Samsung's), where an installed voice changes nothing;
   * so the default engine is asked first, then whichever engine answers.
   */
  fun openInstall(ctx: Context): Boolean {
    val engine = runCatching {
        android.provider.Settings.Secure.getString(ctx.contentResolver, android.provider.Settings.Secure.TTS_DEFAULT_SYNTH)
      }
      .getOrNull()
    fun open(pkg: String?) =
      runCatching {
          val i = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
          if (pkg != null) i.setPackage(pkg)
          ctx.startActivity(i)
          true
        }
        .getOrDefault(false)
    return (!engine.isNullOrBlank() && open(engine)) || open(null)
  }
}
