package dev.sidekick.engine

import android.util.Log
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.KeywordSpotter
import com.k2fsa.sherpa.onnx.KeywordSpotterConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OnlineModelConfig
import com.k2fsa.sherpa.onnx.OnlineStream
import com.k2fsa.sherpa.onnx.OnlineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingExtractor
import com.k2fsa.sherpa.onnx.SpeakerEmbeddingExtractorConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import java.io.File

const val SAMPLE_RATE = 16000

/** Where each speech model lives inside the models directory (matches src/engine/models.ts). */
class SpeechPaths(modelsDir: String) {
  val vad = "$modelsDir/silero_vad_v6.2.3.onnx"
  private val kwsDir = "$modelsDir/sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
  val kwsEncoder = "$kwsDir/encoder-epoch-12-avg-2-chunk-16-left-64.int8.onnx"
  val kwsDecoder = "$kwsDir/decoder-epoch-12-avg-2-chunk-16-left-64.onnx"
  val kwsJoiner = "$kwsDir/joiner-epoch-12-avg-2-chunk-16-left-64.int8.onnx"
  val kwsTokens = "$kwsDir/tokens.txt"
  /** The chosen speech-to-text folder (language-logic.ts), else English Parakeet v2. */
  private val asrDir = "$modelsDir/${AsrChoice.dir(modelsDir)}"
  val asrEncoder = "$asrDir/encoder.int8.onnx"
  val asrDecoder = "$asrDir/decoder.int8.onnx"
  val asrJoiner = "$asrDir/joiner.int8.onnx"
  val asrTokens = "$asrDir/tokens.txt"
  val speaker = "$modelsDir/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx"

  /** [asrOnly]: just what turning speech into text needs (the keyboard), not the wake word or voices. */
  fun missing(asrOnly: Boolean = false): List<String> =
    (if (asrOnly) listOf(vad, asrEncoder, asrDecoder, asrJoiner, asrTokens)
    else listOf(vad, kwsEncoder, kwsDecoder, kwsJoiner, kwsTokens, asrEncoder, asrDecoder, asrJoiner, asrTokens, speaker))
      .filterNot { File(it).canRead() }
}

/**
 * Which Parakeet build transcribes: v2 (English) or v3 (25 European languages). Saved as a file
 * next to the models so the listen service uses it with the app closed. Falls back to v2 when the
 * chosen folder isn't fully there.
 */
object AsrChoice {
  const val V2 = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8"
  const val V3 = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
  private const val FILE = "asr-model.txt"
  private val PARTS = listOf("encoder.int8.onnx", "decoder.int8.onnx", "joiner.int8.onnx", "tokens.txt")

  fun complete(modelsDir: String, dir: String): Boolean = PARTS.all { File("$modelsDir/$dir/$it").canRead() }

  fun dir(modelsDir: String): String {
    val chosen = runCatching { File(modelsDir, FILE).readText().trim() }.getOrNull()
    return if (chosen == V3 && complete(modelsDir, V3)) V3 else V2
  }

  /** Saves [dir]; false if it isn't one of the builds or isn't downloaded. */
  fun save(modelsDir: String, dir: String): Boolean {
    if (dir != V2 && dir != V3) return false
    if (!complete(modelsDir, dir)) return false
    File(modelsDir, FILE).writeText(dir)
    return true
  }
}

/**
 * The speech models, loaded once per process and kept; everything runs on the CPU. Speech-to-text
 * is the big one: Parakeet 0.6B int8 is a 632 MB file that ONNX Runtime reads into its own
 * memory, not mapped from the file (the same-size Japanese build peaked at 0.9 GB on the laptop,
 * docs/BENCH.md); the other models are tens of MB each. On a Pixel 5 the app is about 1.4 GB
 * bigger with Listen on (phone check, 29 Nov). So speech-to-text alone is let go after
 * [ASR_IDLE_MS] with nothing to transcribe (MemoryWatch asks, and frees it at once when memory is
 * short) and loaded again by the next speech; the voice detector, the wake word and voiceprints
 * stay, so listening itself never stops. While spoken asks are listened for it stays, unless
 * memory is critically short (AsrKeep).
 */
class SpeechEngine(private var paths: SpeechPaths, keywordsFile: File) {
  private var asrThreadsInUse = asrThreads

  /**
   * Speech-to-text (see [Reloadable]): loaded beside the engine on a thread of its own ([get]),
   * let go when idle, loaded again by the next use. Every use is on a worker thread with its audio
   * in hand, never the mic thread, so what is said while it loads waits in the speech queue and is
   * transcribed after. It used to load inside the engine's constructor: the wake word and the
   * voice detector, small and quick, waited for its 632 MB as well, and at a cold start that load
   * shared the CPU with the chat model's ~35 s first prompt read (vc23: a wake ask said then was
   * never heard, no `wake word heard`).
   */
  private val asr =
    Reloadable(
      load = { newAsr(asrThreadsInUse) },
      free = { it.release() },
      onLoaded = { ms, again -> Log.i(TAG, "speech-to-text loaded${if (again) " again" else ""} in $ms ms"); Hw.log("stt", "backend" to "cpu", "init" to "${ms}ms") },
    )

  /** Whether speech-to-text is in memory now. */
  val asrLoaded: Boolean
    get() = asr.loaded

  /**
   * Speech has begun (or push-to-talk has): load speech-to-text now if it was let go, on a thread
   * of its own, so it is ready or loading when the line ends.
   */
  fun warmAsr() = asr.warm { job -> Thread({ job() }, "sidekick-asr-load").start() }

  private fun newAsr(threads: Int) =
    OfflineRecognizer(
      null,
      OfflineRecognizerConfig(
        featConfig = FeatureConfig(sampleRate = SAMPLE_RATE, featureDim = 80),
        modelConfig =
          OfflineModelConfig(
            transducer =
              OfflineTransducerModelConfig(
                encoder = paths.asrEncoder,
                decoder = paths.asrDecoder,
                joiner = paths.asrJoiner,
              ),
            modelType = "nemo_transducer",
            tokens = paths.asrTokens,
            numThreads = threads,
          ),
      ),
    )

  /** Switches to the speech-to-text build in [modelsDir]'s saved choice (waits for a running one). */
  @Synchronized
  fun reloadAsr(modelsDir: String) {
    val next = SpeechPaths(modelsDir)
    if (next.asrEncoder == paths.asrEncoder) return
    val old = paths
    paths = next
    try {
      asr.replace()
    } catch (e: Throwable) {
      paths = old
      throw e
    }
  }

  /** Reloads speech-to-text with [threads] CPU threads (waits for a running transcription). */
  @Synchronized
  fun setAsrThreads(threads: Int) {
    if (threads == asrThreadsInUse) return
    val before = asrThreadsInUse
    asrThreadsInUse = threads
    try {
      asr.replace(onlyIfLoaded = true)
    } catch (e: Throwable) {
      asrThreadsInUse = before
      throw e
    }
  }

  val speaker =
    SpeakerEmbeddingExtractor(null, SpeakerEmbeddingExtractorConfig(model = paths.speaker, numThreads = 1))

  private val kws =
    KeywordSpotter(
      null,
      KeywordSpotterConfig(
        featConfig = FeatureConfig(sampleRate = SAMPLE_RATE, featureDim = 80),
        modelConfig =
          OnlineModelConfig(
            transducer =
              OnlineTransducerModelConfig(
                encoder = paths.kwsEncoder,
                decoder = paths.kwsDecoder,
                joiner = paths.kwsJoiner,
              ),
            tokens = paths.kwsTokens,
            modelType = "zipformer2",
            numThreads = 1,
          ),
        keywordsFile = keywordsFile.absolutePath,
      ),
    )

  /**
   * [minSpeechSec]: speech shorter than this is not a segment at all (sherpa drops it with no
   * trace). The mic loop passes [TurnEnd.VAD_MIN_SPEECH_SEC] so a one-word reply ("Yes.", about
   * 0.2 s) is a line that is heard and logged; 0.3 s lost it silently.
   */
  fun newVad(minSilenceSec: Float = 0.6f, minSpeechSec: Float = 0.3f): Vad =
    Vad(
      null,
      VadModelConfig(
        sileroVadModelConfig =
          SileroVadModelConfig(
            model = paths.vad,
            threshold = 0.5f,
            minSilenceDuration = minSilenceSec,
            minSpeechDuration = minSpeechSec,
            windowSize = VAD_WINDOW,
            maxSpeechDuration = 25f,
          ),
        sampleRate = SAMPLE_RATE,
        numThreads = 1,
      ),
    )

  /** A wake-word stream for [keywords] (sherpa format, one per line). */
  fun newWakeStream(keywords: String): OnlineStream = kws.createStream(keywords.replace("\n", "/"))

  /** Feeds audio to the wake-word spotter; returns true when the wake word was heard. */
  fun wakeHeard(stream: OnlineStream, samples: FloatArray): Boolean {
    stream.acceptWaveform(samples, SAMPLE_RATE)
    var heard = false
    while (kws.isReady(stream)) {
      kws.decode(stream)
      if (kws.getResult(stream).keyword.isNotEmpty()) {
        heard = true
        kws.reset(stream)
      }
    }
    return heard
  }

  @Synchronized
  fun transcribe(samples: FloatArray): String =
    asr.use { rec ->
      val s = rec.createStream()
      try {
        s.acceptWaveform(samples, SAMPLE_RATE)
        rec.decode(s)
        rec.getResult(s).text.trim()
      } finally {
        s.release()
      }
    }

  /** A detector with a shorter pause, for cutting a finished line where the voice changes. */
  private val pieceVad by lazy { newVad(LineSplit.PAUSE_SEC) }

  /** Speech spans (sample ranges) inside a finished line, split at pauses of LineSplit.PAUSE_SEC. */
  @Synchronized
  fun speechPieces(samples: FloatArray): List<Pair<Int, Int>> {
    val vad = pieceVad
    vad.reset()
    val out = mutableListOf<Pair<Int, Int>>()
    fun drain() {
      while (!vad.empty()) {
        val seg = vad.front()
        vad.pop()
        val start = seg.start.toInt()
        out.add(start to minOf(samples.size, start + seg.samples.size))
      }
    }
    var i = 0
    while (i + VAD_WINDOW <= samples.size) {
      vad.acceptWaveform(samples.copyOfRange(i, i + VAD_WINDOW))
      drain()
      i += VAD_WINDOW
    }
    vad.flush()
    drain()
    return out
  }

  /** Words with their start times (seconds), for sharing one transcription out to a line's parts. */
  @Synchronized
  fun transcribeWords(samples: FloatArray): List<Pair<String, Float>> =
    asr.use { rec ->
      val s = rec.createStream()
      try {
        s.acceptWaveform(samples, SAMPLE_RATE)
        rec.decode(s)
        val r = rec.getResult(s)
        LineSplit.words(r.tokens, r.timestamps)
      } finally {
        s.release()
      }
    }

  private val speakerLock = Any()

  /** Voice fingerprint for clustering speakers; null if the clip is too short. */
  fun voiceprint(samples: FloatArray): FloatArray? =
    synchronized(speakerLock) { // the speech worker and the barge-in check both call it
      val s = speaker.createStream()
      try {
        s.acceptWaveform(samples, SAMPLE_RATE)
        s.inputFinished()
        if (speaker.isReady(s)) speaker.compute(s) else null
      } finally {
        s.release()
      }
    }

  companion object {
    const val VAD_WINDOW = 512
    private const val TAG = "SidekickSpeech"

    /**
     * Speech-to-text is let go after this long with nothing to transcribe. Three minutes: a
     * conversation's pauses are far shorter, so it stays loaded through one, and a quiet room
     * gives the memory back soon. Not a setting: a shorter or longer time only changes when the
     * first line after a quiet while gets its text (it waits for the load), never what is heard.
     */
    const val ASR_IDLE_MS = 3 * 60_000L

    /** Whether speech-to-text is in memory (false too when the speech models never loaded). */
    val asrInMemory: Boolean
      get() = instance?.asrLoaded == true

    /** Lets speech-to-text go if nothing was transcribed for [idleMs]; true if it was freed now. */
    fun releaseAsrIfIdle(idleMs: Long = ASR_IDLE_MS): Boolean {
      val freed = instance?.asr?.releaseIfIdle(idleMs) == true
      if (freed) Log.i(TAG, "speech-to-text released (idle ${idleMs / 1000} s)")
      return freed
    }

    /** Memory is short: lets speech-to-text go unless it is transcribing; true if freed now. */
    fun releaseAsr(): Boolean = instance?.asr?.release() == true

    /** Loads speech-to-text again now if the speech models are loaded and it was let go. */
    fun warmAsr() {
      instance?.warmAsr()
    }

    /** Parakeet CPU threads; set from JS (speed bench) before or after loading. */
    @Volatile var asrThreads = 4

    @Volatile private var instance: SpeechEngine? = null

    /** The engine when it is already loaded (the keyboard reuses it), else null: never loads. */
    fun loaded(): SpeechEngine? = instance

    /** Sets the Parakeet thread count (1-8); reloads it now if the models are already loaded. */
    fun configureAsrThreads(threads: Int) {
      asrThreads = threads.coerceIn(1, 8)
      instance?.setAsrThreads(asrThreads)
    }

    /** Saves the speech-to-text build ([AsrChoice]) and switches to it now if loaded. */
    fun configureAsrModel(modelsDir: String, dir: String): Boolean {
      if (!AsrChoice.save(modelsDir, dir)) return false
      instance?.reloadAsr(modelsDir)
      return true
    }

    /**
     * Loads the models on first use. [keywords] is written to the file sherpa requires. Returns
     * once the wake word, voice detector and voiceprints are in; speech-to-text loads on a thread
     * of its own, and its first use waits for it.
     */
    @Synchronized
    fun get(modelsDir: String, cacheDir: File, keywords: String): SpeechEngine {
      instance?.let { return it }
      val paths = SpeechPaths(modelsDir)
      val missing = paths.missing()
      check(missing.isEmpty()) { "Speech models missing: ${missing.joinToString { File(it).name }}" }
      val kwFile = File(cacheDir, "keywords.txt").apply { writeText(keywords + "\n") }
      return SpeechEngine(paths, kwFile).also {
        instance = it
        it.setAsrThreads(asrThreads) // in case it changed while loading
        // The wake word and the voice detector are ready now; speech-to-text follows.
        it.warmAsr()
      }
    }
  }
}
