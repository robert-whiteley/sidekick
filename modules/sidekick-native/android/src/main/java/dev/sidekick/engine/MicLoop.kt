package dev.sidekick.engine

import android.annotation.SuppressLint
import android.content.Context
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.util.Log
import android.os.Process
import java.io.File
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.LinkedBlockingDeque
import java.util.concurrent.RejectedExecutionHandler
import java.util.concurrent.ThreadFactory
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import kotlin.math.log10
import kotlin.math.sqrt
import org.json.JSONArray
import org.json.JSONObject

/**
 * The one microphone reader in the app. Runs while something needs it: background listening
 * (wake word + ambient transcripts) and/or push-to-talk. The mic thread only runs the wake word and
 * the VAD; heavy work (speech-to-text, then the voiceprint) happens on one worker thread behind a
 * bounded queue, so the mic thread never waits and audio is never dropped.
 */
object MicLoop {
  private const val TAG = "SidekickMic"
  /** After the wake word, how long to wait for the question to start. */
  private const val QUESTION_WINDOW_MS = 8000L

  @Volatile var ambient = false
    private set
  /**
   * Push-to-talk audio not yet turned into text. A long one (dictation runs until the mic is
   * tapped again) is settled into [pttDone] part by part while the user talks (PttCut), so this
   * stays short. The list, [pttDone] and [pttSamples] are only touched under [pttLock].
   */
  @Volatile private var ptt: MutableList<FloatArray>? = null
  private val pttLock = Any()
  /** The words of the parts already settled. */
  private val pttDone = StringBuilder()
  private val micLevel = MicLevel()
  /** Live words while the user talks (push-to-talk, or a spoken question): see Partials. */
  @Volatile var partialsEnabled = true
  @Volatile private var pttWantsPartials = true
  /** Settle a long push-to-talk as it goes (not the interpreter: its languages use other models). */
  @Volatile private var pttSettles = true
  /** Samples in [ptt]. */
  private var pttSamples = 0
  /** [pttSamples] at the last look (mic thread): smaller now means a part was settled. */
  private var pttSeen = 0
  private val pttPartials = PartialPolicy()
  private val questionPartials = PartialPolicy()
  /** The captions screen is open: every line heard is shown there (see [Captions]). */
  @Volatile var captions = false
    private set
  private val captionPartials = PartialPolicy(intervalMs = Captions.PARTIAL_MS)
  @Volatile private var paused = false
  @Volatile private var running = false
  private var thread: Thread? = null
  /** True while the mic loop holds the microphone (the system recogniser then answers "busy"). */
  val busy: Boolean
    get() = running && thread?.isAlive == true
  /** Segments waiting for speech-to-text. Far behind only after minutes of talk; the oldest is dropped then (a line the user said in voice chat is never dropped before that). */
  private const val MAX_QUEUED_SEGMENTS = 32
  /** The speech worker's queue: a question goes to its front (see [transcribeFirst]). */
  private val segments = LinkedBlockingDeque<Runnable>(MAX_QUEUED_SEGMENTS)
  private val worker =
    ThreadPoolExecutor(
      1,
      1,
      0L,
      TimeUnit.MILLISECONDS,
      segments,
      ThreadFactory { r -> Thread(r, "sidekick-speech") },
      RejectedExecutionHandler { r, pool ->
        if (!pool.isShutdown) {
          Log.w(TAG, "speech worker behind; dropping the oldest segment")
          pool.queue.poll()
          pool.execute(r)
        }
      },
    )

  /**
   * A spoken question (after the wake word, or a reply in a conversation) is transcribed before
   * lines of ambient talk still waiting: behind a backlog of those (each with its voiceprints) the
   * answer started seconds late. When the queue is full the oldest waiting line is dropped.
   */
  private fun transcribeFirst(job: Runnable) {
    worker.prestartCoreThread()
    if (!segments.offerFirst(job)) {
      Log.w(TAG, "speech worker behind; dropping the oldest segment for a question")
      segments.pollFirst()
      segments.offerFirst(job)
    }
  }

  /**
   * A question was taken and its answer has not started speaking yet: the mic stays on the
   * call-style input with the echo canceller (see [openRecorder]), so the canceller is already
   * running when Sidekick starts to talk instead of starting afresh with its first words, which
   * is when the owner most often talks over it. Cleared once Sidekick talks.
   */
  @Volatile private var answerPendingUntil = 0L
  private const val ANSWER_PENDING_MS = 60_000L

  /**
   * Short jobs off the mic thread: Smart Turn and the barge-in voice check. Only the newest
   * matters, so a backlog drops the oldest.
   */
  private val quick =
    ThreadPoolExecutor(
      1,
      1,
      0L,
      TimeUnit.MILLISECONDS,
      ArrayBlockingQueue(2),
      ThreadFactory { r -> Thread(r, "sidekick-turn") },
      ThreadPoolExecutor.DiscardOldestPolicy(),
    )
  /** (pause id, probability the turn is complete) from Smart Turn. */
  @Volatile private var turnVerdict: Pair<Int, Float>? = null
  /** The barge-in check's answer: (check id, the owner's voice, not Sidekick's own voice). */
  @Volatile private var ownerVerdict: Triple<Int, Boolean, Boolean>? = null
  @Volatile private var smartTurnFailed = false

  /** Shorter segments are skipped (the VAD's own minimum is [TurnEnd.VAD_MIN_SPEECH_SEC] and drops blips without a line; a line of 0.15 s to 0.4 s reaches here and is logged). */
  private const val MIN_TRANSCRIBE_SEC = 0.4f
  /**
   * A likely question (after the wake word, or in the follow-up window) is kept down to this: a
   * one-word reply ("Yes.") can be shorter than [MIN_TRANSCRIBE_SEC]. Its audio is padded for
   * speech-to-text ([SttPad]).
   */
  private const val MIN_QUESTION_SEC = 0.15f
  /** Whose conversation it is, for short replies in the follow-up window (OwnerReply). */
  private val ownerReply = OwnerReply()
  /**
   * Below this level a segment is digital near-silence. Parakeet still transcribes normal speech
   * at -78 dBFS (measured), so a higher "quiet" cut would drop real, distant speech.
   */
  private const val MIN_TRANSCRIBE_DBFS = -80.0
  /** Voiceprints of shorter clips are unreliable (CAM++ EER 13% on noisy 1.5 s clips). */
  private const val MIN_VOICEPRINT_SEC = OwnerBarge.MIN_VOICEPRINT_SEC
  /**
   * Journal lines down to this length get a voiceprint too. JS only lets clips under
   * MIN_VOICEPRINT_SEC join a clearly closest known voice (never the owner, never learned from),
   * so short lines aren't all "Someone".
   */
  private const val MIN_LINE_VOICEPRINT_SEC = 0.5f
  /** How much of Sidekick's voice, alone in the mic, its own voiceprint is taken from. */
  private const val ECHO_PRINT_SEC = 1.5f
  /** How much of a line is read to see whether it opens with the wake word (Instructions only). */
  private const val OPENING_SEC = 3f
  /**
   * Sidekick counts as talking from when its first sentence is handed to the voice; its sound
   * reaches the mic later (the system voice's start-up, the speaker). Its own voiceprint is not
   * taken from before this, unless the mic hears speech sooner.
   */
  private const val VOICE_START_MS = 600L
  /** A line closed while talked over is checked from this long ("Stop."): BargeIn's confirmation. */
  private const val MIN_HELD_SEC = BargeIn.CONFIRM_MS / 1000f
  /** Short replies that still get a voiceprint: consent needs to know which voice said yes. */
  private val AGREEMENT =
    Regex(
      "^(yes|yeah|yep|yup|sure|of course|ok|okay|fine|go ahead|no problem|absolutely|that's fine|that is fine|i don't mind|no i don't mind|not at all)\\b",
      RegexOption.IGNORE_CASE,
    )

  /** Settings pushed from JS. */
  // "Hey Sidekick" or plain "Sidekick" (one keyword per line; gigaspeech KWS tokens).
  @Volatile var wakeKeywords = "▁HE Y ▁ SIDE K IC K :2.0 #0.15 @HEY_SIDEKICK\n▁ SIDE K IC K :2.0 #0.15 @SIDEKICK"
  @Volatile var wakePhrase = "hey sidekick"
  // The most private values until JS (or the saved copy) says otherwise: nothing ambient is kept.
  @Volatile var recordAmbient = false
  /** Instructions only: transcribe nothing but wake-word questions and follow-ups. */
  @Volatile var commandsOnly = true

  /** (event name, payload) — set by the module so JS hears about wakes and questions. */
  @Volatile var listener: ((String, Map<String, Any?>) -> Unit)? = null
  /** Called with a spoken question when JS isn't there to answer it (app in background). */
  @Volatile var nativeAnswerer: ((question: String, followUp: Boolean) -> Unit)? = null
  @Volatile var jsAnswers = false
  /**
   * Whether the app's activity is alive (the module sets it). Back destroys it while the app's
   * code may still run, and questions sent to the app then went unanswered: see [AskRoute].
   */
  @Volatile var appAlive = true

  @Volatile private var awaitingQuestionUntil = 0L
  /** The wake word ([WakeCut.Tag.id]) last answered (speech thread only). */
  private var wakeTaken = -1L

  /** Why ambient listening is auto-paused (quiet hours, a paused place), or null. */
  @Volatile var pauseReason: String? = null
    private set
  /** Told when [pauseReason] changes (the service updates its notification). */
  @Volatile var onPauseChange: ((String?) -> Unit)? = null
  private const val PAUSE_CHECK_MS = 10_000L
  /** Audio kept from just before Smart Turn's first speech chunk (the VAD reacts a little late). */
  private const val TURN_PREROLL_MS = 300
  /** The recorder's own buffer: what is said while the mic thread is held up (a model loading or answering on every core) waits in it instead of being lost. */
  private const val REC_BUFFER_SEC = 4
  /** How far before the VAD's start a line may reach back to its first burst of speech. */
  private const val BURST_PREROLL_MS = SpeechBurst.KEEP_MS + 1000

  fun startAmbient(ctx: Context) {
    ambient = true
    ensureRunning(ctx)
  }

  fun stopAmbient() {
    ambient = false
    pauseReason = null
    stopIfIdle()
  }

  /**
   * The captions screen opened: the loop runs with the speech models and every line heard is
   * sent to it (`onCaption`), with Listen on or off. Nothing more is kept than Listen keeps.
   */
  fun startCaptions(ctx: Context) {
    captions = true
    captionPartials.reset()
    SpeechEngine.warmAsr()
    Log.i(TAG, "captions on (Listen ${if (ambient) "on" else "off"})")
    ensureRunning(ctx)
  }

  fun stopCaptions() {
    if (!captions) return
    captions = false
    Log.i(TAG, "captions off")
    stopIfIdle()
  }

  /**
   * Push-to-talk; [partials] = live words while talking (off for the interpreter's other
   * languages, whose audio is transcribed whole by another model). Nothing here ends it: no
   * silence, pause or end-of-turn check runs on push-to-talk audio; it records until [stopPtt].
   */
  fun startPtt(ctx: Context, partials: Boolean = true) {
    Partials.next()
    pttWantsPartials = partials
    pttSettles = partials
    synchronized(pttLock) {
      pttSamples = 0
      pttDone.setLength(0)
      // Nothing from before the tap is kept: the list starts empty. What is said after it is
      // held by the recorder's own buffer until the loop reads it.
      val list = mutableListOf<FloatArray>()
      ptt = list
    }
    // First of all: the recorder opens (and starts buffering) before anything else is set up, so
    // nothing said after the tap is lost (the recorder's own buffer holds it until it is read).
    ensureRunning(ctx)
    pttPartials.reset()
    // Speech-to-text may have been let go while it was quiet: load it while the user talks.
    SpeechEngine.warmAsr()
    // A question is starting: the camera keeps what is in view.
    runCatching { dev.sidekick.engine.camera.LiveCapture.markWake() }
    // Not loaded at all yet (the first press of a start): the load begins with the press, not
    // with the first live words. Not for the interpreter's other languages (another model).
    if (partials) SpeechAtStart.onMicPressed(ctx)
  }

  /** What push-to-talk heard: the words of the parts already settled, and the audio after them. */
  class PttHeard(val text: String, val audio: FloatArray)

  /** Ends push-to-talk. A part being settled right now is not waited for: its audio is in the result. */
  fun stopPtt(): PttHeard {
    val heard =
      synchronized(pttLock) {
        val chunks = ptt ?: return PttHeard("", FloatArray(0))
        ptt = null
        val h = PttHeard(pttDone.toString(), concat(chunks))
        pttDone.setLength(0)
        pttSamples = 0
        h
      }
    Partials.next() // the final text replaces any partial still being decoded
    // Only the owner holds the mic button: the conversation that follows is theirs (OwnerReply).
    if (heard.audio.isNotEmpty() || heard.text.isNotEmpty()) ownerReply.ownerAsked(System.currentTimeMillis())
    stopIfIdle()
    return heard
  }

  /**
   * One microphone chunk of push-to-talk (mic thread): kept, and now and then the words so far
   * are worked out on the partial thread. Once [PttCut.SETTLE_AFTER] of audio waits, the part up
   * to a pause is transcribed once and kept as text, so a long dictation stays quick to finish.
   */
  private fun feedPtt(ctx: Context, list: MutableList<FloatArray>, samples: FloatArray, nowMs: Long) {
    val waiting =
      synchronized(pttLock) {
        list.add(samples)
        pttSamples += samples.size
        pttSamples
      }
    if (waiting < pttSeen) pttPartials.reset() // a part was settled: the clip is shorter again
    pttSeen = waiting
    val settle = pttSettles && waiting >= PttCut.SETTLE_AFTER
    val words = partialsEnabled && pttWantsPartials
    if (!settle && !words) return
    if (Partials.isBusy) return
    if (!settle && !pttPartials.due(nowMs, waiting, false)) return
    pttPartials.started(nowMs, waiting)
    val sofar = synchronized(pttLock) { concat(list) }
    Partials.run { current ->
      val engine = runCatching { Speech.engine(ctx, wakeKeywords) }.getOrNull() ?: return@run
      val cut = if (settle) PttCut.at(sofar) else -1
      val text =
        if (cut > 0) {
          val part = engine.transcribe(sofar.copyOfRange(0, cut))
          synchronized(pttLock) {
            // Ended meanwhile: stopPtt took this audio with it, so nothing is settled twice.
            if (ptt !== list) return@run
            PttCut.dropFirst(list, cut)
            pttSamples -= cut
            val all = PttCut.join(pttDone.toString(), part)
            pttDone.setLength(0)
            pttDone.append(all)
            all
          }
        } else {
          val rest = engine.transcribe(sofar)
          synchronized(pttLock) { if (ptt === list) PttCut.join(pttDone.toString(), rest) else "" }
        }
      if (words && text.isNotBlank() && current() && ptt === list) {
        emit("onPartialTranscript", mapOf("text" to text, "source" to "ptt"))
      }
    }
  }

  /**
   * Loads the speech models (seconds, the first time Listen starts) on a thread of their own
   * while the mic thread keeps reading, so a push-to-talk started meanwhile loses none of its
   * audio. It used to wait behind the load with the microphone unread: the first words of a
   * message spoken right after switching Listen on were dropped.
   *
   * What was heard meanwhile (the last [Backlog.MAX_SEC]) goes into [backlog]: the loop hears it
   * first, wake word and all, so "Hey Sidekick, …" said while the app starts (and the chat model
   * reads its first prompt, ~35 s on a Pixel 5) is still a question (vc23: it was never heard).
   */
  private fun loadEngine(ctx: Context, rec: AudioRecord, backlog: Backlog): SpeechEngine? {
    val t0 = System.currentTimeMillis()
    val loaded = java.util.concurrent.atomic.AtomicReference<Result<SpeechEngine>?>(null)
    val loader =
      Thread({ loaded.set(runCatching { Speech.engine(ctx, wakeKeywords) }) }, "sidekick-speech-load").apply { start() }
    val chunk = FloatArray(SpeechEngine.VAD_WINDOW)
    while (loader.isAlive) {
      val n = FrameReader.readExact(chunk) { off, len -> rec.read(chunk, off, len, AudioRecord.READ_BLOCKING) }
      if (n <= 0) {
        Thread.sleep(10)
        continue
      }
      val samples = chunk.copyOf(n)
      val inPtt = ptt
      // Push-to-talk keeps its own audio; anything else waits for the wake word and the VAD.
      if (inPtt != null) feedPtt(ctx, inPtt, samples, System.currentTimeMillis()) else backlog.add(samples)
    }
    val engine = loaded.get()?.onFailure { emitError(it) }?.getOrNull()
    if (engine != null) {
      Log.i(TAG, "speech models ready for the mic in ${System.currentTimeMillis() - t0} ms; ${backlog.samples * 1000L / SAMPLE_RATE} ms heard meanwhile is listened to now")
    } else {
      backlog.clear()
    }
    return engine
  }

  /** Mute processing while Sidekick itself is talking, so it doesn't transcribe its own voice. */
  fun setPaused(p: Boolean) {
    paused = p
  }

  /** Keeps the mic (and speech models) on for a reply while Sidekick speaks and just after. */
  fun startConversation(ctx: Context) {
    kickIfStalled()
    ensureRunning(ctx)
  }

  /**
   * Voice chat (the conversational mode): the mic stays on with the call input and the platform
   * echo canceller, every line is a question, and talking over the voice stops it. Unlike a
   * push-to-talk turn, a turn ends on the speech pause (a few hundred ms), not on a long silence,
   * and speech while the answer is thought of or spoken is heard, never dropped.
   */
  fun startVoiceChat(ctx: Context) {
    // Through a connected headset (LE Audio, Bluetooth call link, USB or wired) when there is one.
    Headset.route(ctx)
    Voice.turns.hold(true, System.currentTimeMillis())
    // The owner holds this conversation: short replies are theirs without a voiceprint of their own.
    ownerReply.ownerAsked(System.currentTimeMillis())
    kickIfStalled()
    ensureRunning(ctx)
  }

  /** Voice chat's mute: while on, the mic hears silence (a button in the app; ends with the chat). */
  @Volatile private var voiceMuted = false

  /** Mutes or unmutes the mic for voice chat. Only while a voice chat is going on. */
  fun setVoiceMuted(on: Boolean) {
    voiceMuted = on && Voice.turns.active(System.currentTimeMillis())
  }

  /** Ends voice chat: the window closes, and the mic goes off if nothing else needs it. */
  fun stopVoiceChat(ctx: Context? = null) {
    voiceMuted = false
    if (ctx != null) Headset.release(ctx)
    Voice.turns.hold(false, System.currentTimeMillis())
    stopIfIdle()
  }

  /** The mic loop's recorder and its health (set on the mic thread once the models are in). */
  @Volatile private var recNow: AudioRecord? = null
  @Volatile private var health: MicHealth? = null
  @Volatile private var callInputNow = false

  /**
   * The mic gave no audio for a while (a read blocked on a dead recorder): stopping the recorder
   * from here ends that read, and the mic loop opens it again (MicHealth).
   */
  private fun kickIfStalled() {
    val h = health ?: return
    val now = System.currentTimeMillis()
    if (!busy || !h.stalled(now)) return
    Log.w(TAG, "mic gave no audio for ${now - h.lastAudioAt} ms: opening it again")
    runCatching { recNow?.stop() }
  }

  /** How the mic is now, for the log: on or off, which input, when it last gave audio. */
  fun describe(now: Long = System.currentTimeMillis()): String {
    if (!busy) return "mic off"
    val input = if (callInputNow) "call input" else "speech input"
    val h = health ?: return "mic on, speech models loading"
    val last = h.lastAudioAt.takeIf { it >= 0 }?.let { "audio ${now - it} ms ago" } ?: "no audio yet"
    return "mic on, $input, $last"
  }

  private fun needed(now: Long) = MicNeed.needed(ambient, captions, ptt != null, Voice.turns.active(now))

  /**
   * Whether spoken asks are listened for now: Listen on (and not auto-paused), or a spoken
   * conversation going on. Speech-to-text then stays loaded (AsrKeep).
   */
  val voiceInUse: Boolean
    get() = busy && ((ambient && pauseReason == null) || Voice.turns.active(System.currentTimeMillis()))

  private fun stopIfIdle() {
    if (!needed(System.currentTimeMillis())) running = false
  }

  /**
   * During a conversation the mic uses the call-style input with the platform echo canceller, so
   * Sidekick's own voice is mostly removed before the VAD hears it. Otherwise the plain
   * speech-recognition input (no call processing, best for transcripts).
   */
  /** The platform noise suppressor on the open recorder's session, or null. */
  private var noiseSuppressor: NoiseSuppressor? = null

  @SuppressLint("MissingPermission")
  private fun openRecorder(conversation: Boolean): Pair<AudioRecord, AcousticEchoCanceler?> {
    val minBuf =
      AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT)
    val source = if (conversation) MediaRecorder.AudioSource.VOICE_COMMUNICATION else MediaRecorder.AudioSource.VOICE_RECOGNITION
    val session = AudioSession.id
    // In a conversation the mic joins the audio session Sidekick's voice plays in, so the echo
    // canceller attached to it has that playback as its reference.
    val rec =
      if (conversation && session != 0)
        AudioRecord.Builder()
          .setAudioSource(source)
          .setAudioFormat(
            AudioFormat.Builder()
              .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
              .setSampleRate(SAMPLE_RATE)
              .setChannelMask(AudioFormat.CHANNEL_IN_MONO)
              .build()
          )
          .setBufferSizeInBytes(maxOf(minBuf, SAMPLE_RATE * 4 * REC_BUFFER_SEC))
          .also { b ->
            // AudioRecord.Builder.setSessionId exists from Android 14 (API 34); older phones keep the recorder's own session.
            runCatching { AudioRecord.Builder::class.java.getMethod("setSessionId", Int::class.javaPrimitiveType).invoke(b, session) }
          }
          .build()
      else
        AudioRecord(source, SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT, maxOf(minBuf, SAMPLE_RATE * 4 * REC_BUFFER_SEC))
    val aec =
      if (conversation && AcousticEchoCanceler.isAvailable()) {
        runCatching { AcousticEchoCanceler.create(rec.audioSessionId)?.apply { enabled = true } }.getOrNull()
      } else null
    if (conversation)
      Log.i(
        TAG,
        "mic input: call, audio session ${rec.audioSessionId} (voice plays in ${session}), platform echo canceller ${if (!AcousticEchoCanceler.isAvailable()) "not offered" else if (aec?.enabled == true) "on" else "failed"}",
      )
    // The phone's own noise suppressor on this input too, where it offers one: the plain
    // speech-recognition input has none by default, and in loud noise the wake word was lost
    // (phone, 1 Dec: 0 of 3 at noise 0.4). Measured only on a phone (a cloud bench has no such
    // effect); a software suppressor (GTCRN) lost asks in every noise (bench/voice/wake_noise.py).
    noiseSuppressor?.release()
    noiseSuppressor =
      if (NoiseSuppressor.isAvailable()) runCatching { NoiseSuppressor.create(rec.audioSessionId)?.apply { enabled = true } }.getOrNull()
      else null
    Log.i(TAG, "mic noise suppressor: ${if (!NoiseSuppressor.isAvailable()) "not offered" else if (noiseSuppressor?.enabled == true) "on" else "failed"}")
    dev.sidekick.engine.usb.AudioRoutes.applyInput(rec) // best connected mic (USB > headset > phone)
    rec.startRecording()
    return rec to aec
  }

  @SuppressLint("MissingPermission") // JS asks for RECORD_AUDIO before starting either mode.
  @Synchronized
  private fun ensureRunning(ctx: Context) {
    if (running && thread?.isAlive == true) return
    running = true
    val app = ctx.applicationContext
    thread =
      Thread({ loop(app) }, "sidekick-mic").apply { start() }
  }

  @SuppressLint("MissingPermission")
  private fun loop(ctx: Context) {
    val turns = Voice.turns
    AudioSession.get(ctx)
    var conversation = turns.active(System.currentTimeMillis())
    var (rec, aec) = openRecorder(conversation)
    // Push-to-talk alone needs no models here (its text is worked out when it ends).
    val wantedEngine = ambient || conversation || captions
    // Heard while the speech models loaded: listened to first (see loadEngine).
    val backlog = Backlog()
    val engine = if (wantedEngine) loadEngine(ctx, rec, backlog) else null
    val health = MicHealth().also { it.opened(System.currentTimeMillis()) }
    this.health = health
    recNow = rec
    callInputNow = conversation
    // The loop ended because nothing needs the mic (not an error): see the end of the loop.
    var idle = false
    // Listen (or a spoken conversation) began while a push-to-talk-only loop was running: that
    // loop has no models, so it hands over to a fresh one once the push-to-talk is done.
    var restart = false
    // Raised only after the models are loaded: ONNX Runtime's worker threads are created at load
    // and inherit the creating thread's priority, and speech-to-text must not compete with the mic.
    Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
    val vad = engine?.newVad(minSpeechSec = TurnEnd.VAD_MIN_SPEECH_SEC)
    // Separate VAD for per-chunk speech probability: talking over Sidekick, and Smart Turn's pauses.
    val probVad = engine?.newVad()
    val probWindow = SileroWindow()
    val barge = BargeIn()
    val ownerGate = OwnerBarge()
    var ownerCheck = 0
    val turnEnd = TurnEnd()
    // Speech in the reply window that the VAD never made a line of is cut from the mic's audio.
    val burst = SpeechBurst()
    val roomLevel = RoomLevel()
    var wasQuestionMode = false
    // What the mic gave after the wake word, one log line per wake word.
    val watch = WakeWatch()
    // Where (absolute, as in [heard]) the last line cut by [burst] ended: a VAD line for the same speech is not a second.
    var burstCutEnd = 0L
    var burstCut: FloatArray? = null
    // "Still listening": a line that sounded unfinished waits a moment for its rest (TurnGrace).
    val turnHold = TurnHold(SAMPLE_RATE)
    var segTurnP: Float? = null
    val heard = AudioRing(WhisperMel.SAMPLES)
    OwnerVoice.load(ctx)
    var wasTalking = false
    var bargedIn = false
    // The mic samples (absolute, as in [heard]) taken while Sidekick last talked: see OwnVoice.
    var voiceFrom = -1L
    var voiceLast = -1L
    // The last mic sample (absolute) at which someone was talking over Sidekick, or -1.
    var overTalkAt = -1L
    // This stretch's own-voice voiceprint is taken.
    var echoTaken = false
    // Where Sidekick was last heard alone in the mic (EchoWindow), and whether its sound has
    // reached the mic yet this stretch.
    val echoWin = EchoWindow((ECHO_PRINT_SEC * SAMPLE_RATE).toLong())
    var voiceHeard = false
    var ducked = false
    var wake = engine?.newWakeStream(wakeKeywords)
    var keywordsInUse = wakeKeywords
    val chunk = FloatArray(SpeechEngine.VAD_WINDOW)
    // One bad frame is skipped and logged; only a run of them stops listening.
    val vadFailures = FailureBudget()
    var samplesSeen = 0L
    // Absolute index (in [heard]) of the VAD's sample 0, and where the last line ended.
    var vadBase = 0L
    var lastLineEnd = 0L
    var pauseCheckedAt = 0L
    // Where (absolute, as in [heard]) the wake word was last heard, or -1: see WakeCut.
    var wakeAt = -1L
    val wakeWindow = QUESTION_WINDOW_MS * SAMPLE_RATE / 1000
    // Captions: where (absolute, as in [heard]) the line being said began, or -1.
    var captionFrom = -1L
    try {
      fun reopen(call: Boolean) {
        runCatching { rec.stop() }
        aec?.release()
        noiseSuppressor?.release()
        noiseSuppressor = null
        rec.release()
        openRecorder(call).let { rec = it.first; aec = it.second }
        recNow = rec
        callInputNow = call
        health.opened(System.currentTimeMillis())
      }
      while (running) {
        // Catching up on the backlog: the recorder (about 1 s of buffer) is emptied into it as it
        // goes, so nothing newer overflows while the older audio is heard.
        if (backlog.samples > 0) backlog.pull { rec.read(it, 0, it.size, AudioRecord.READ_NON_BLOCKING) }
        // Always a whole frame: the VAD fails on any other size (Frames.kt).
        val n = backlog.take(chunk) ?: FrameReader.readExact(chunk) { off, len -> rec.read(chunk, off, len, AudioRecord.READ_BLOCKING) }
        when (health.read(n, chunk, System.currentTimeMillis())) {
          // The recorder died or went silent: opened again, or the reply that follows is lost.
          MicHealth.Step.REOPEN -> {
            Log.w(TAG, "mic recorder opened again (${health.why})")
            runCatching { reopen(conversation) }.onFailure { Log.w(TAG, "mic recorder could not be opened again", it) }
            continue
          }
          // An error code returns at once: without a wait this loop would spin a core.
          MicHealth.Step.WAIT -> {
            Thread.sleep(10)
            continue
          }
          MicHealth.Step.OK -> {}
        }
        // A part of a frame (the recorder gave out mid-frame) is dropped, never fed on short.
        if (n != chunk.size) continue
        val samples = if (n == chunk.size) chunk.copyOf() else chunk.copyOf(n)
        // Muted in voice chat: the loop runs on and hears silence, so nothing said is kept, heard
        // or taken as talking over Sidekick, and the voice goes on. Nothing leaves the mic loop.
        if (voiceMuted) java.util.Arrays.fill(samples, 0f)
        samplesSeen += n
        val nowMs = System.currentTimeMillis()
        ptt?.let { feedPtt(ctx, it, samples, nowMs) }
        val inConversation = turns.active(nowMs)
        // The orb in the app moves with the voice while the user is being listened to.
        if (ptt != null || (inConversation && !Voice.speaking())) micLevel.feed(samples, nowMs)?.let { emit("onMicLevel", mapOf("level" to it)) }
        // The call-style input from the question until the answer has been spoken.
        val callInput = inConversation || nowMs < answerPendingUntil
        if (!needed(nowMs)) {
          idle = true
          break
        }
        if (!wantedEngine && ptt == null && (ambient || inConversation || captions)) {
          restart = true
          break
        }
        if (callInput != conversation && ptt == null) {
          conversation = callInput
          val reopenAt = System.currentTimeMillis()
          reopen(conversation)
          Log.i(TAG, "mic recorder opened as ${if (conversation) "call" else "ambient"} input (${System.currentTimeMillis() - reopenAt} ms; audio in that gap is not heard)")
          continue
        }
        val talking = Voice.speaking()
        if (talking) answerPendingUntil = 0L
        // A gap between two sentences of one answer is still the same stretch of its voice, and a
        // barge-in check under way goes on through it (OwnVoice.newStretch).
        if (talking && !wasTalking && OwnVoice.newStretch(voiceLast, heard.total, OwnVoice.TAIL_MS * SAMPLE_RATE / 1000L)) {
          barge.reset()
          ownerGate.reset()
          ownerCheck++
          probVad?.reset()
          probWindow.reset()
          turnEnd.reset()
          stretch++
          overTalkAt = -1L
          voiceFrom = heard.total
          echoTaken = false
          echoPrint = null
          echoWin.reset()
          voiceHeard = false
        }
        // Set here, or by the speech thread when a held line turned out to be the owner's.
        bargedIn = bargedStretch == stretch
        if (talking) voiceLast = heard.total + samples.size
        if (talking != wasTalking) Log.i(TAG, if (talking) "voice started" else "voice stopped")
        wasTalking = talking
        // The user is talking over Sidekick: stop the voice and the answer; what they say becomes
        // the next question, with the conversation kept.
        fun bargeIn(why: String, byOwner: Boolean = false) {
          if (bargeInNow(ctx, why, stretch, byOwner)) bargedIn = true
        }
        // A spoken question is coming: after the wake word, or a reply in a conversation.
        val questionMode = ptt == null && (nowMs <= awaitingQuestionUntil || inConversation)
        if (questionMode != wasQuestionMode) {
          wasQuestionMode = questionMode
          Log.i(TAG, "reply window ${if (questionMode) "seen by the mic loop" else "closed for the mic loop"} (talking=$talking, call input=$conversation, speech check=${probVad != null})")
        }
        val speechP =
          if (probVad != null && ptt == null && (talking || questionMode)) vadFailures.guard(-1f, { Log.w(TAG, "speech check skipped a frame", it) }) { probVad.compute(probWindow.next(samples)) } else -1f
        // The window is over, or its question was taken.
        if (watch.on && nowMs > awaitingQuestionUntil) watch.end(nowMs)?.let { Log.i(TAG, it) }
        watch.chunk(BargeIn.rms(samples), speechP)
        val loud = roomLevel.loud(BargeIn.rms(samples))
        if (talking && speechP >= 0f && engine != null && !bargedIn) {
          val action = barge.feed(speechP, BargeIn.rms(samples), Voice.playbackLevel())
          val owner = OwnerVoice.centroid
          when (ownerGate.feed(action, barge.ducked(), speechP >= TurnEnd.SPEECH, samples, owner != null)) {
            OwnerBarge.Step.STOP -> bargeIn("no owner voice yet")
            OwnerBarge.Step.VERIFY -> {
              val clip = ownerGate.clip()
              val id = ownerCheck
              // Sidekick alone just before the clip began (the speech put in front of it
              // included): its voice as the clip holds it (EchoWindow). [heard] doesn't hold this
              // chunk yet.
              val clipStart = heard.total + samples.size - ownerGate.startedAgo()
              val before = echoWin.latest(clipStart)?.let { heard.range(it.first, it.last + 1) }
              val pooled = ownerGate.pooledMs()
              val pre = ownerGate.preMs()
              val short = ownerGate.isShort()
              quick.execute { checkOwner(engine, clip, id, before, pooled, pre, short) }
            }
            OwnerBarge.Step.REJECT -> barge.reset()
            OwnerBarge.Step.NONE -> {}
          }
          ownerVerdict?.let { (id, isOwner, notSidekick) ->
            ownerVerdict = null
            if (id == ownerCheck) {
              // A lone short word that isn't Sidekick's own voice stops its output from context
              // (OwnerBarge.verified); not as the owner's, so what follows is checked as usual.
              if (ownerGate.verified(isOwner, notSidekick)) {
                if (ownerGate.byContext) {
                  ownerReply.stoppedByContext(System.currentTimeMillis())
                  bargeIn("short word over Sidekick, taken from context", byOwner = false)
                }
                else bargeIn("owner's voice", byOwner = true)
              } else barge.reset()
            }
          }
          // Someone is talking over Sidekick now: a line closed meanwhile is checked, not dropped.
          if (!bargedIn && owner != null && (barge.ducked() || ownerGate.collecting())) overTalkAt = heard.total
          // Sidekick's own voice as the mic hears it, alone, for the owner check over it
          // (OwnerBarge.score): from when its sound reached the mic (speech in the mic, or the
          // voice's start-up time gone by), never while anyone talked over it (EchoWindow).
          if (speechP >= TurnEnd.QUIET || heard.total - voiceFrom >= VOICE_START_MS * SAMPLE_RATE / 1000) voiceHeard = true
          echoWin.feed(heard.total, samples.size, voiceHeard && !bargedIn && !barge.ducked() && !ownerGate.collecting())
          if (!echoTaken && owner != null) {
            echoWin.latest(heard.total)?.let { r ->
              echoTaken = true
              val own = heard.range(r.first, r.last + 1)
              val id = stretch
              quick.execute { takeEchoPrint(engine, own, id) }
            }
          }
          val duck = !bargedIn && (barge.ducked() || ownerGate.holding())
          if (duck != ducked) Voice.duck(duck)
          ducked = duck
        } else if (ducked) {
          Voice.duck(false)
          ducked = false
        }
        if (ambient && nowMs - pauseCheckedAt >= PAUSE_CHECK_MS) {
          pauseCheckedAt = nowMs
          val reason = Places.pauseReason()
          if (reason != pauseReason) {
            pauseReason = reason
            // Never which place: only that it paused.
            Log.i(TAG, if (reason == null) "listening again (the pause by quiet hours or a place is over)" else "listening paused by quiet hours or a place${if (vad?.isSpeechDetected() == true) "; the line being said is dropped" else ""}")
            if (reason != null) {
              vad?.reset()
              vadBase = heard.total
            }
            runCatching { onPauseChange?.invoke(reason) }
            emit("onListenPause", mapOf("reason" to reason))
          }
        }
        // Auto-paused: nothing is heard or kept (push-to-talk still works). The captions screen
        // still shows what is said: shown only, never kept (Captions).
        if (engine == null || vad == null || ptt != null) {
          watch.skipped("push-to-talk")
          continue
        }
        if (!Captions.hears(ambient, pauseReason != null, inConversation, captions)) {
          watch.skipped("listening paused")
          continue
        }
        if (paused && !inConversation) {
          watch.skipped("muted while Sidekick talks")
          continue
        }
        if (keywordsInUse != wakeKeywords) {
          wake?.release()
          wake = engine.newWakeStream(wakeKeywords)
          keywordsInUse = wakeKeywords
        }
        if (wake != null && Captions.wakeWord(ambient, pauseReason != null, inConversation) && engine.wakeHeard(wake, samples)) {
          Log.i(TAG, "wake word heard (talking=$talking)")
          // A question is coming: no frame starts embedding now (a question waits for the one being made).
          dev.sidekick.engine.camera.LiveCapture.questionComing()
          if (!talking) {
            awaitingQuestionUntil = System.currentTimeMillis() + QUESTION_WINDOW_MS
            wakeAt = heard.total + samples.size
            engine.warmAsr()
            // The camera keeps what was in view now and stops background work for the answer.
            runCatching { dev.sidekick.engine.camera.LiveCapture.markWake() }
            emit("onWake", emptyMap())
          } else if (!bargedIn && !turns.hasSaid(WakeCut.normalize(wakePhrase).split(" ").last())) {
            // The wake word always interrupts (short clips can't be told apart by voice), unless
            // Sidekick itself just said it.
            awaitingQuestionUntil = System.currentTimeMillis() + QUESTION_WINDOW_MS
            wakeAt = heard.total + samples.size
            runCatching { dev.sidekick.engine.camera.LiveCapture.markWake() }
            bargeIn("wake word")
          } else {
            Log.i(TAG, "wake word not acted on: ${if (bargedIn) "Sidekick was already stopped" else "Sidekick had just said its own name"}")
          }
          if (nowMs <= awaitingQuestionUntil) {
            watch.end(nowMs)?.let { Log.i(TAG, it) }
            watch.wake(nowMs)
          }
        }
        vadFailures.guard(Unit, { Log.w(TAG, "VAD skipped a frame", it) }) { vad.acceptWaveform(samples) }
        heard.write(samples)
        watch.detector(vad.isSpeechDetected())
        // Someone began to speak after a quiet while: speech-to-text loads again now, so it is
        // ready (or nearly) when the line ends. The line itself waits in the speech queue.
        if (!engine.asrLoaded && vad.isSpeechDetected()) engine.warmAsr()
        // The spoken question so far, shown as it is said (the final text comes from the segment).
        if (partialsEnabled && questionMode && (!talking || bargedIn) && vad.isSpeechDetected()) {
          val ms = minOf(maxOf(turnEnd.turnMs(), 0) + TURN_PREROLL_MS, WhisperMel.SECONDS * 1000)
          val qn = ms * (SAMPLE_RATE / 1000)
          if (questionPartials.due(nowMs, qn, Partials.isBusy)) {
            questionPartials.started(nowMs, qn)
            Partials.offer(heard.last(qn), "question", { engine }, { raw -> if (startsWithWake(raw)) WakeCut.strip(raw, wakePhrase) else raw.trim() }) {
              partialShown = true
              emit("onPartialTranscript", it)
            }
          }
        } else if (!vad.isSpeechDetected()) {
          questionPartials.reset()
        }
        // Captions: the line being said, shown while it is said (the line itself follows).
        if (captions && partialsEnabled && !questionMode && !talking && vad.isSpeechDetected()) {
          if (captionFrom < 0) captionFrom = heard.total - samples.size
          val cn = Captions.partialSamples(heard.total, captionFrom, TURN_PREROLL_MS * (SAMPLE_RATE / 1000), PartialPolicy.MAX_SAMPLES)
          if (captionPartials.due(nowMs, cn, Partials.isBusy) && !Thermal.hot(ctx)) {
            captionPartials.started(nowMs, cn)
            val clip = heard.last(cn)
            val startedMs = nowMs - cn * 1000L / SAMPLE_RATE
            Partials.run { current ->
              val text = engine.transcribe(clip).trim()
              if (text.isNotBlank() && current() && captions) {
                emit("onPartialTranscript", mapOf("text" to text, "source" to "captions", "at" to startedMs.toDouble()))
              }
            }
          }
        } else if (captionFrom >= 0) {
          captionFrom = -1L
          captionPartials.reset()
        }
        // Smart Turn: on a short pause in a spoken question, end the turn now if it sounds finished.
        var endNow = false
        var cutMs = 0
        if (questionMode && speechP >= 0f && (!talking || bargedIn) && !smartTurnFailed) {
          if (turnEnd.feed(speechP) == TurnEnd.Step.CHECK) {
            val id = turnEnd.pause
            val audio = heard.last(minOf(turnEnd.turnMs() + TURN_PREROLL_MS, WhisperMel.SECONDS * 1000) * (SAMPLE_RATE / 1000))
            quick.execute { checkTurn(ctx, audio, id) }
          }
          turnVerdict?.let { (id, p) ->
            if (id == turnEnd.pause) {
              turnVerdict = null
              val paused = turnEnd.stillPaused(id)
              val speech = vad.isSpeechDetected()
              segTurnP = p
              val how = TurnCut.decide(p >= SmartTurn.COMPLETE, paused, speech)
              Log.i(TAG, "turn verdict: vad speech=$speech paused=$paused end=${how != TurnCut.How.WAIT} turn=${turnEnd.turnMs()} ms")
              endNow = how != TurnCut.How.WAIT
              if (how == TurnCut.How.CUT) cutMs = turnEnd.turnMs()
            }
          }
          if (endNow) {
            Log.i(TAG, "turn ended early (Smart Turn)")
            if (cutMs == 0) vad.flush()
          }
        } else {
          turnEnd.reset()
        }
        val segs = ArrayList<Pair<Long, FloatArray>>()
        while (!vad.empty()) {
          val seg = vad.front()
          vad.pop()
          segs.add(seg.start to seg.samples)
        }
        // The turn's line is out: a verdict still on its way must not cut the same words again.
        if (segs.isNotEmpty() && !endNow) turnEnd.lineOut()
        // Smart Turn called the turn finished but the main VAD never opened a segment for it (a
        // short "Yes." on the call input, vc24): the line is cut from what the mic heard, once.
        if (cutMs > 0 && segs.isEmpty()) {
          val cut = heard.last(cutMs * (SAMPLE_RATE / 1000))
          if (cut.isNotEmpty()) segs.add((heard.total - cut.size - vadBase) to cut)
        }
        // Speech heard in the reply window that no line came of (the VAD dropped it, Smart Turn's
        // verdict never came): found by the speech probability and cut from the mic's audio. The
        // log says at each step where speech and line part ways.
        if (questionMode && speechP >= 0f && (!talking || bargedIn)) {
          val ended = burst.feed(speechP, segs.isNotEmpty(), vad.isSpeechDetected(), loud)
          if (burst.began) Log.i(TAG, "reply window: speech began (p=${"%.2f".format(speechP)}, vad speech=${vad.isSpeechDetected()})")
          if (ended != null) {
            if (ended.missed) {
              val ms = minOf(ended.spanMs + TURN_PREROLL_MS, WhisperMel.SECONDS * 1000)
              val cut = heard.last(ms * (SAMPLE_RATE / 1000))
              Log.i(TAG, "reply window: ${ended.speechMs} ms of speech ended with no line from the VAD; cut from the mic (${cut.size * 1000L / SAMPLE_RATE} ms)")
              if (cut.isNotEmpty()) {
                segs.add((heard.total - cut.size - vadBase) to cut)
                burstCut = cut
                burstCutEnd = heard.total
              }
            } else {
              val why =
                when {
                  ended.covered -> "a line was cut for it"
                  ended.kept -> "too short to be a word so far (under ${ended.minMs} ms): kept for what is said next"
                  else -> "too short to be a word (under ${ended.minMs} ms), and nothing followed"
                }
              Log.i(TAG, "reply window: ${ended.speechMs} ms of speech ended (and ${ended.softMs} ms of doubtful, ${ended.loudMs} ms well over the room), $why")
            }
          }
        } else {
          if (burst.waitingMs > 0) Log.i(TAG, "reply window: closed with ${burst.waitingMs} ms of speech no line was cut for yet")
          burst.reset()
        }
        for ((segRel, segSamples) in segs) {
          watch.line()
          // The line with a little audio from just before Silero noticed it (its first word).
          val segStart = vadBase + segRel
          // The VAD's own line for speech already cut by [burst]: not a second line.
          if (segSamples !== burstCut && segStart < burstCutEnd) {
            Log.i(TAG, "VAD line for speech already taken from the mic: skipped (${segSamples.size * 1000L / SAMPLE_RATE} ms)")
            continue
          }
          // A question said straight after the wake word: its audio reaches back to where the
          // spotter fired, so words the VAD noticed late are kept (PreRoll.startAfterWake).
          val wakeFor = if (wakeAt >= 0 && wakeAt != wakeTaken && segStart - wakeAt in 0..wakeWindow) wakeAt else -1L
          val usual = PreRoll.startAfterWake(segStart, lastLineEnd, PreRoll.MS * SAMPLE_RATE / 1000, wakeFor, WakeCut.WAKE_PREROLL_MS * SAMPLE_RATE / 1000)
          // Speech heard before the VAD opened the line (its soft first word) goes with it.
          val burstAt = burst.startedAgoMs.takeIf { it > 0 }?.let { heard.total - it.toLong() * SAMPLE_RATE / 1000L } ?: -1L
          val from =
            PreRoll.fromBurst(usual, segStart, lastLineEnd, burstAt, TURN_PREROLL_MS * SAMPLE_RATE / 1000, BURST_PREROLL_MS * SAMPLE_RATE / 1000)
          if (from < usual) Log.i(TAG, "line reaches back ${(usual - from) * 1000L / SAMPLE_RATE} ms more, to where its speech was first heard")
          if (wakeFor >= 0) {
            Log.i(TAG, "wake handover: the line began ${(segStart - wakeFor) * 1000L / SAMPLE_RATE} ms after the wake word was heard; its audio starts ${(segStart - from) * 1000L / SAMPLE_RATE} ms before its speech")
          }
          val before = heard.range(from, segStart)
          // What was heard just before that, for speech-to-text alone (LookBack).
          val lookBack = if (questionMode) LookBack.MS else LookBack.WAKE_MS
          val lead = heard.range(LookBack.start(from, segStart, lastLineEnd, voiceLast, lookBack * SAMPLE_RATE / 1000), from)
          lastLineEnd = segStart + segSamples.size
          val audio = if (before.isEmpty()) segSamples else before + segSamples
          // Wall time of the line's start, counted back from now over the audio the VAD heard
          // since. It was counted forward from the VAD's last reset, which missed every chunk the
          // VAD was not fed (while Sidekick spoke, push-to-talk): times drifted minutes early
          // ("question ready 407160 ms after the speech ended", vc18), journal times too.
          val atMs = nowMs - ((heard.total - (segStart - before.size)) * 1000 / SAMPLE_RATE)
          // Ended while Sidekick was still talking and never confirmed as barge-in: its own echo.
          val echo = talking && !bargedIn
          val wakeTag = WakeCut.tag(segStart - before.size, segStart, lastLineEnd, wakeAt, wakeWindow)
          if (wakeTag == null && wakeAt >= 0 && wakeAt != wakeTaken && segStart - wakeAt in wakeWindow..2 * wakeWindow) {
            Log.i(TAG, "line began ${(segStart - wakeAt) * 1000L / SAMPLE_RATE} ms after the wake word: past its window")
          }
          if (!echo && wakeTag?.onlyWake == true) {
            Log.i(TAG, "wake word alone; the question comes next")
            continue
          }
          // The end of what Sidekick said, closed by the VAD just after it stopped: never a reply,
          // a memory or a recording.
          val own = !echo && !bargedIn && OwnVoice.isOwn(segStart, lastLineEnd, voiceFrom, voiceLast, OwnVoice.TAIL_MS * SAMPLE_RATE / 1000L)
          if (echo || own) {
            // Someone talked over Sidekick in this line and it closed before their voice was
            // checked: it may be the owner's question, so its own voice is checked first.
            if (OwnVoice.talkedOver(overTalkAt, segStart, lastLineEnd) && audio.size >= MIN_HELD_SEC * SAMPLE_RATE) {
              Log.i(TAG, "line closed while talked over; checking its voice")
              val held = stretch
              transcribeFirst(Runnable { handleHeldLine(ctx, engine, audio, atMs, held) })
            } else if (own) {
              Log.i(TAG, "own voice dropped (${segSamples.size * 1000L / SAMPLE_RATE} ms)")
            } else {
              Log.i(TAG, "line dropped: ended while Sidekick's voice was playing and no one talked over it (${segSamples.size * 1000L / SAMPLE_RATE} ms)")
            }
            continue
          }
          // Begun while Sidekick talked, and the owner's voice stopped it: the owner's line.
          val ownerHeard = bargedIn && ownerBarged && voiceLast >= 0 && segStart < voiceLast
          // A pause after words that sound unfinished (Smart Turn's score of the voice, not a word
          // list) waits a moment for the rest; what comes next joins it. Not for the wake word.
          // (A line tied to the wake word has its own look-back, and its words are placed by time.)
          var line = TurnHold.Held(audio, atMs, ownerHeard, if (wakeTag == null) lead else FloatArray(0))
          if (wakeTag == null && questionMode && turnHold.holding()) {
            if (turnHold.fits(audio.size)) line = turnHold.join(line)
            else turnHold.take(0, force = true)?.let { dispatchLine(ctx, engine, it, null, questionMode) }
          } else if (wakeTag != null) {
            turnHold.take(0, force = true)?.let { dispatchLine(ctx, engine, it, null, questionMode) }
          }
          val grace = if (wakeTag == null && questionMode) TurnGrace.graceMs(segTurnP) else 0
          segTurnP = null
          if (grace > 0 && line.audio.size < (TurnGrace.MAX_JOINED_SEC - 5) * SAMPLE_RATE) {
            Log.i(TAG, "still listening: line sounds unfinished, waiting up to $grace ms")
            turnHold.hold(line.audio, line.atMs, line.ownerHeard, heard.total + grace.toLong() * SAMPLE_RATE / 1000, line.lead)
          } else {
            dispatchLine(ctx, engine, line, wakeTag, questionMode)
          }
        }
        // The grace for an unfinished-sounding line is over (nothing came): it goes now.
        if (!questionMode || speechP < 0f) {
          turnHold.take(0, force = true)?.let { dispatchLine(ctx, engine, it, null, questionMode) }
        } else if (!vad.isSpeechDetected()) {
          turnHold.take(heard.total)?.let { dispatchLine(ctx, engine, it, null, questionMode) }
        }
        if (endNow) {
          // Flushing leaves Silero mid-speech; start it afresh so the pause isn't a second segment.
          vad.reset()
          vadBase = heard.total
          turnEnd.reset()
        }
      }
    } catch (t: Throwable) {
      Log.e(TAG, "mic loop failed", t)
      emitError(t)
    } finally {
      // A line still waiting out its grace is never lost when the mic stops.
      watch.end(System.currentTimeMillis())?.let { Log.i(TAG, "$it; the mic stopped") }
      if (engine != null) runCatching { turnHold.take(0, force = true)?.let { dispatchLine(ctx, engine, it, null, true) } }
      runCatching { rec.stop() }
      aec?.release()
      noiseSuppressor?.release()
      noiseSuppressor = null
      rec.release()
      if (ducked) Voice.duck(false)
      probVad?.release()
      wake?.release()
      vad?.release()
      if (this.health === health) {
        this.health = null
        recNow = null
        micLevel.reset()
      }
      running = false
      // A reply window opened (or Listen started) just as the loop was ending for want of a use:
      // ensureRunning saw the thread still alive and did nothing, so the mic would stay off.
      if (idle && !restart && needed(System.currentTimeMillis())) {
        Log.i(TAG, "mic needed again as it stopped: started again")
        restart = true
      }
      if (restart) ensureRunning(ctx)
    }
  }

  /** Hands a closed line to the recognizer: first in the queue for a question or the wake word. */
  private fun dispatchLine(ctx: Context, engine: SpeechEngine, line: TurnHold.Held, wakeTag: WakeCut.Tag?, questionMode: Boolean) {
    val job = Runnable { handleSegment(ctx, engine, line.audio, line.atMs, wakeTag, line.ownerHeard, line.lead) }
    if (wakeTag != null || questionMode) transcribeFirst(job) else worker.execute(job)
  }

  /** Sidekick's own voice in the mic this stretch (takeEchoPrint), or null. */
  @Volatile private var echoPrint: FloatArray? = null

  /** Numbers each stretch of Sidekick's voice (OwnVoice.newStretch); set on the mic thread. */
  @Volatile private var stretch = 0
  /** The stretch the last barge-in stopped (a barge-in is once per stretch). */
  @Volatile private var bargedStretch = -1
  /** Whether that barge-in was the owner's voice (not the wake word, nor anyone with no owner known). */
  @Volatile private var ownerBarged = false
  private val bargeLock = Any()

  /**
   * The user is talking over Sidekick: stops the voice and the answer; what they say becomes the
   * next question, with the conversation kept. Once per stretch of its voice ([at]); false if this
   * stretch was already stopped or another has begun. From the mic thread or the speech thread.
   */
  private fun bargeInNow(ctx: Context, why: String, at: Int, byOwner: Boolean): Boolean {
    synchronized(bargeLock) {
      if (at != stretch || bargedStretch == at) return false
      bargedStretch = at
      ownerBarged = byOwner
      Log.i(TAG, "barge-in ($why)")
      Voice.stop()
      Voice.turns.bargedIn(System.currentTimeMillis())
      // The app hears of it before the answer's model pass ends, so the cancelled pass reads
      // as stopped (kept, and owed to the next question), not as a failure.
      emit("onBargeIn", emptyMap())
      runCatching { Engines.llm(ctx).cancel() }
      return true
    }
  }

  /**
   * A line that closed while someone talked over Sidekick, before the barge-in check had decided
   * (speech thread). It used to be dropped as Sidekick's own voice, so the owner's first question
   * over an answer went unanswered. In the owner's voice (the barge-in floor: the line still holds
   * Sidekick's voice) it stops Sidekick if it still talks and is the next question; else dropped.
   */
  private fun handleHeldLine(ctx: Context, engine: SpeechEngine, audio: FloatArray, atMs: Long, at: Int) =
    clearingBubble { heldLine(ctx, engine, audio, atMs, at) }

  private fun heldLine(ctx: Context, engine: SpeechEngine, audio: FloatArray, atMs: Long, at: Int) {
    try {
      val owner = OwnerVoice.centroid
      if (owner == null) {
        Log.i(TAG, "talked-over line dropped: the owner's voice is not known")
        return
      }
      // A short one ("Stop.") is repeated to the length that gets a voiceprint (OwnerAsk.clip).
      val v = engine.voiceprint(OwnerAsk.clip(audio, (MIN_VOICEPRINT_SEC * SAMPLE_RATE).toInt()))
      val sim = v?.let { OwnerBarge.score(it, owner, echoPrint) }
      if (!OwnerBarge.isOwner(v, owner, echoPrint)) {
        Log.i(TAG, "talked-over line not the owner's voice (similarity ${sim?.let { "%.2f".format(it) }}): dropped")
        // It still holds Sidekick's voice, which pulls any voiceprint down: not counted as another voice.
        return
      }
      if (at != stretch) {
        Log.i(TAG, "talked-over line dropped: a new answer is talking, the line is from before it")
        return
      }
      Log.i(TAG, "talked-over line is the owner's voice (similarity ${"%.2f".format(sim)})")
      if (Voice.speaking()) bargeInNow(ctx, "owner's voice, line held", at, byOwner = true)
      handleSegment(ctx, engine, audio, atMs, null, ownerHeard = true)
    } catch (t: Throwable) {
      Log.e(TAG, "segment failed", t)
    }
  }

  /**
   * [wake]: how the line relates to the last wake word (decided on the mic thread), or null.
   * [ownerHeard]: the barge-in check found the owner's voice in this line.
   */
  private fun handleSegment(ctx: Context, engine: SpeechEngine, audio: FloatArray, atMs: Long, wake: WakeCut.Tag?, ownerHeard: Boolean = false, lead: FloatArray = FloatArray(0)) =
    clearingBubble { segment(ctx, engine, audio, atMs, wake, ownerHeard, lead) }

  /**
   * Runs a line's handling; a line that ended without a question taken (dropped as echo, not the
   * owner's, too short, ...) clears the live words shown for it, which would stay on screen otherwise.
   */
  /** Live words of a spoken question were sent to the screen and no question has replaced them yet. */
  @Volatile private var partialShown = false

  private fun clearingBubble(job: () -> Unit) {
    val before = Partials.current()
    try {
      job()
    } finally {
      val shown = partialShown
      partialShown = false
      if (shown && Partials.current() == before) {
        Partials.next() // a partial still being decoded must not bring the words back
        emit("onPartialTranscript", mapOf("text" to "", "source" to "question"))
      }
    }
  }

  private fun segment(ctx: Context, engine: SpeechEngine, audio: FloatArray, atMs: Long, wake: WakeCut.Tag?, ownerHeard: Boolean, lead: FloatArray) {
    try {
      val t = System.currentTimeMillis()
      val asked = wake != null && wake.id != wakeTaken
      val questionLikely = asked || t <= awaitingQuestionUntil || Voice.turns.isFollowUp(atMs, t)
      // A spoken question may be one short word ("Yes."): only blips are dropped then.
      worthTranscribing(audio, if (questionLikely) MIN_QUESTION_SEC else MIN_TRANSCRIBE_SEC)?.let { why ->
        logMissedReply(atMs, questionLikely)
        Log.i(TAG, "line dropped: $why (${audio.size * 1000L / SAMPLE_RATE} ms${if (questionLikely) ", a likely question" else ""})")
        return
      }
      if (commandsOnly && !questionLikely && !captions) {
        // Whatever follows the wake word is for Sidekick, but the spotter can miss it (the line
        // then has no wake tag). Other speech is ignored unprocessed: only a line in the owner's
        // voice has its first seconds read for the name (kept only if it opens with it). The
        // spotter's own score cannot tell these lines: a lower bar fires on the same lines only
        // (bench/voice/wake_noise.py, docs/BENCH.md).
        if (!ownerSpoke(engine, audio)) {
          logMissedReply(atMs, questionLikely)
          Log.i(TAG, "line not transcribed: Instructions only, and not a question")
          return
        }
        wakeReads++
        if (!startsWithWake(openingWords(engine, lead, audio))) {
          logMissedReply(atMs, questionLikely)
          Log.i(TAG, "owner's line read for a missed wake word: not it (read $wakeReads, $wakeFound found)")
          return
        }
        wakeFound++
        Log.i(TAG, "wake word read at the start of the owner's line (the spotter missed it): taken as a question (read $wakeReads, $wakeFound found)")
        handleLine(ctx, engine, audio, atMs, ownerHeard = ownerHeard, lead = lead)
        return
      }
      // The phone is hot (thermal status severe or worse): talk around it is not transcribed
      // until it cools; the wake word and spoken asks still are.
      if (!questionLikely && Thermal.hot(ctx)) {
        logMissedReply(atMs, questionLikely)
        Log.i(TAG, "phone hot: line not transcribed (${audio.size * 1000L / SAMPLE_RATE} ms)")
        return
      }
      // Conversation (not a question to Sidekick): one line per person, cut where the voice changes.
      if (!questionLikely && audio.size >= 2 * LineSplit.JUDGE_SEC * SAMPLE_RATE) {
        // One transcription of the whole line (cutting it would cut words), shared out by time.
        val words = engine.transcribeWords(audio)
        val wordTexts = words.map { it.first }
        // Sidekick called in this line, which the spotter missed: never cut away from its question.
        if (startsWithWake(wordTexts.joinToString(" "))) {
          handleLine(ctx, engine, audio, atMs, heard = wordTexts.joinToString(" "), ownerHeard = ownerHeard)
          return
        }
        val call = WakeCut.callInside(wordTexts, wakePhrase)
        if (call > 0) {
          splitAtCall(ctx, engine, audio, atMs, words, call, ownerHeard)
          return
        }
        val pieces = LineSplit.blocks(audio, engine.speechPieces(audio))
        val parts = LineSplit.parts(audio.size, pieces, { a, b -> engine.voiceprint(audio.copyOfRange(a, b)) })
        if (parts.size <= 1) {
          // Already transcribed: not again.
          handleLine(ctx, engine, audio, atMs, heard = wordTexts.joinToString(" "), ownerHeard = ownerHeard)
          return
        }
        Log.i(TAG, "line cut in ${parts.size} where the voice changes")
        val texts = LineSplit.shareWords(words, parts)
        for ((i, p) in parts.withIndex()) {
          if (texts[i].isBlank()) {
            Log.i(TAG, "part ${i + 1} of a cut line dropped: no words in it")
            continue
          }
          handleLine(ctx, engine, audio.copyOfRange(p.first, p.second), atMs + p.first * 1000L / SAMPLE_RATE, texts[i])
        }
        return
      }
      handleLine(ctx, engine, audio, atMs, wake = wake?.takeIf { asked }, ownerHeard = ownerHeard, lead = lead)
    } catch (t: Throwable) {
      Log.e(TAG, "segment failed", t)
    }
  }

  /**
   * Sidekick's voice in [audio], by its voiceprint (EchoVoice): null when the whole line is its
   * voice (dropped), the line without its voice at the front when it began with it, else the line.
   * In voice chat the user's voice is learned from their lines too (UserVoice).
   */
  private fun voiceFilter(ctx: Context, engine: SpeechEngine, audio: FloatArray): FloatArray? {
    val chat = Voice.turns.held()
    val spoke = Voice.turns.recentSpoken(System.currentTimeMillis()).isNotBlank()
    if (!chat && !spoke) return audio
    UserVoice.load(ctx)
    val tts = TtsPrint.centroid { engine.voiceprint(it) }
    val user = OwnerVoice.centroid ?: UserVoice.centroid
    var out = audio
    if (spoke && tts != null) {
      val v = EchoVoice.check(audio, tts, user) { engine.voiceprint(it) }
      if (v.drop) {
        Log.i(TAG, "line dropped: Sidekick's own voice (${v.note})")
        return null
      }
      if (v.from > 0) {
        Log.i(TAG, "Sidekick's own voice trimmed off the front of the line (${v.from * 1000L / SAMPLE_RATE} ms, ${v.note})")
        out = audio.copyOfRange(v.from, audio.size)
      }
    }
    if (chat && OwnerVoice.centroid == null && out.size >= PassiveVoice.MIN_SEC * SAMPLE_RATE) {
      UserVoice.learn(ctx, engine.voiceprint(out), out.size.toFloat() / SAMPLE_RATE, tts)
    }
    return out
  }

  /**
   * The last resort for a line whose words were almost all Sidekick's: dropped when the voice says
   * so too. Without a voiceprint of Sidekick's voice yet, the words alone decide (as before).
   */
  private fun echoByVoice(ctx: Context, engine: SpeechEngine, audio: FloatArray, raw: String, now: Long): Boolean {
    val tts = TtsPrint.centroid { engine.voiceprint(it) } ?: return true
    UserVoice.load(ctx)
    val user = OwnerVoice.centroid ?: UserVoice.centroid
    val line = engine.voiceprint(OwnerAsk.clip(audio, (EchoVoice.WIN_SEC * SAMPLE_RATE).toInt()))
    val copy = EchoVoice.nearExact(raw, Voice.turns.recentSpoken(now))
    val who = EchoVoice.who(line, tts, user, textMatch = copy)
    if (who != EchoVoice.Who.SIDEKICK) Log.i(TAG, "words match what Sidekick said, but the voice is ${who.name.lowercase()}'s: kept")
    return who == EchoVoice.Who.SIDEKICK
  }

  /**
   * One line: transcribed here unless [heard] already holds its words (a part of a cut line).
   * [wake]: the line answers a wake word not yet answered (it holds it, or follows it).
   * [ownerHeard]: the barge-in check found the owner's voice in it.
   */
  private fun handleLine(
    ctx: Context,
    engine: SpeechEngine,
    audioIn: FloatArray,
    atMs: Long,
    heard: String? = null,
    wake: WakeCut.Tag? = null,
    ownerHeard: Boolean = false,
    /** False: the words before a call to Sidekick in the same breath (splitAtCall), never a question. */
    mayAsk: Boolean = true,
    /** What was heard just before the line, for speech-to-text alone (LookBack). */
    lead: FloatArray = FloatArray(0),
  ) {
    try {
      // Sidekick's own voice that got past the echo canceller: dropped, or its front trimmed off,
      // by whose voice it is (EchoVoice), before the line is transcribed. Parts of a cut line
      // (heard != null) were checked as a whole line already.
      val audio = if (heard == null) (voiceFilter(ctx, engine, audioIn) ?: return) else audioIn
      val t0 = System.currentTimeMillis()
      val ms = audio.size * 1000L / SAMPLE_RATE
      val likely = wake != null || t0 <= awaitingQuestionUntil || Voice.turns.isFollowUp(atMs, t0)
      if (heard == null && audio.size < (if (likely) MIN_QUESTION_SEC else MIN_TRANSCRIBE_SEC) * SAMPLE_RATE) {
        Log.i(TAG, "line dropped: too short to transcribe ($ms ms)")
        return
      }
      // Very short audio gave speech-to-text nothing: silence is added after it (SttPad).
      // Not in front of a line whose own front was Sidekick's voice, trimmed off above.
      val front = if (audio === audioIn && wake == null) lead else FloatArray(0)
      val plainAudio = SttPad.pad(audio, (SttPad.MIN_SEC * SAMPLE_RATE).toInt())
      val sttAudio = if (front.isEmpty()) plainAudio else front + plainAudio
      // The wake word is inside the line: the words with their times, to keep those after it.
      val words = if (heard == null && wake != null && wake.offset >= 0) engine.transcribeWords(sttAudio) else null
      val raw = heard ?: words?.joinToString(" ") { it.first } ?: engine.transcribe(sttAudio)
      if (raw.isBlank()) {
        Log.i(TAG, "line dropped: no words heard in it ($ms ms${if (plainAudio !== audio) ", padded" else ""})")
        return
      }
      // Sidekick called after other words with no pause, and the spotter missed it ("… Hey
      // Sidekick, what is …"): the line is cut there, so the call is a line of its own.
      if (heard == null && wake == null && mayAsk && !startsWithWake(raw) && WakeCut.callInside(raw.trim().split(Regex("\\s+")), wakePhrase) > 0) {
        // Placed by time in the line's own audio: read again without what was before it.
        val timed = words ?: engine.transcribeWords(plainAudio)
        val k = WakeCut.callInside(timed.map { it.first }, wakePhrase)
        if (k > 0) {
          splitAtCall(ctx, engine, audio, atMs, timed, k, ownerHeard)
          return
        }
      }
      val now = System.currentTimeMillis()
      val followUp = Voice.turns.isFollowUp(atMs, now)
      // Sidekick's own voice that got past the echo canceller (not a line in the owner's voice).
      // Its words alone never decide it: a user quoting the answer is kept. With Sidekick's
      // voiceprint known, the voice must say it was Sidekick's too (at a lower bar for a copy).
      if (followUp && !ownerHeard && Voice.turns.isEcho(raw, atMs) && echoByVoice(ctx, engine, audio, raw, now)) {
        Log.i(TAG, "line dropped: Sidekick's own words coming back (echo, ${raw.split(' ').size} words)")
        return
      }
      val byWake = wake != null || now <= awaitingQuestionUntil || startsWithWake(raw)
      // Heard for the captions screen only (Listen off or paused): it asks nothing.
      val shownOnly = Captions.shownOnly(captions, ambient, pauseReason != null, followUp)
      if (!followUp && !byWake && mayAsk) Voice.turns.missedWindow(atMs)?.let { Log.i(TAG, "line not taken as a reply: $it") }
      val (asks, said) =
        when {
          !mayAsk || shownOnly -> false to raw
          words != null && wake != null -> true to WakeCut.request(words, wake.offset.toFloat() / SAMPLE_RATE, wakePhrase)
          byWake -> true to WakeCut.strip(raw, wakePhrase)
          // A reply that is only the wake word (slow speech): the question is the next line.
          followUp -> true to (if (WakeCut.isOnlyWake(raw, wakePhrase)) "" else raw)
          else -> false to raw
        }
      if (!mayAsk && commandsOnly && !captions) {
        Log.i(TAG, "words before the call not kept: Instructions only")
        return
      }
      // Once the owner's voice is known, only it asks, with the wake word or without: see OwnerAsk.
      val owner = OwnerVoice.centroid
      var voice: FloatArray? = null
      val short = audio.size < MIN_VOICEPRINT_SEC * SAMPLE_RATE
      // A short reply in the follow-up window (no wake word), or the question that follows a lone
      // wake word ("Hey Sidekick." ... "Sam Lee."): see OwnerAsk.acceptsLine.
      val afterCall = wake == null && now <= awaitingQuestionUntil && !startsWithWake(raw)
      val reply = (followUp && !byWake || afterCall) && audio.size < OwnerReply.REPLY_SEC * SAMPLE_RATE
      var isQuestion =
        if (asks && OwnerAsk.mustCheck(owner != null, ownerHeard)) {
          // A line too short for a voiceprint is repeated to the length that gets one (OwnerAsk.clip).
          voice = engine.voiceprint(OwnerAsk.clip(audio, (MIN_LINE_VOICEPRINT_SEC * SAMPLE_RATE).toInt()))
            ?: engine.voiceprint(OwnerAsk.clip(audio, (MIN_VOICEPRINT_SEC * SAMPLE_RATE).toInt()))
          val context = reply && ownerReply.accepts(atMs)
          var ok = OwnerAsk.acceptsLine(voice, owner, short, reply, context)
          val sim = voice?.let { v -> owner?.let { Turns.cosine(v, it) } }
          val simText = sim?.let { "%.2f".format(it) } ?: "none, no voiceprint"
          // Sidekick was called and another voice may have talked over the owner: the line is
          // checked again window by window (OwnerWindows).
          if (!ok && byWake && !short && owner != null) {
            val best = OwnerWindows.best(audio, owner) { engine.voiceprint(it) }
            if (best != null && best >= OwnerAsk.VOICE) {
              ok = true
              Log.i(TAG, "owner's voice in part of the line (window similarity ${"%.2f".format(best)}, whole line $simText): taken as a question")
            } else if (best != null) {
              Log.i(TAG, "owner's voice in no part of the line either (best window ${"%.2f".format(best)})")
            }
          }
          when {
            !ok && reply -> Log.i(TAG, "short reply not taken as a question (similarity $simText; another voice since the owner's ask, or no owner's ask)")
            !ok -> Log.i(TAG, "not the owner's voice (similarity $simText): not taken as a question")
            reply && context && !OwnerReply.isOwners(sim) -> Log.i(TAG, "short reply taken: the owner's exchange, no other voice since (similarity $simText)")
          }
          ok
        } else asks
      // Who answers: the app while its activity is alive, else the listen service (AskRoute).
      val route = AskRoute.of(jsAnswers, listener != null, appAlive, nativeAnswerer != null)
      if (isQuestion && route == AskRoute.By.NOBODY) {
        Log.w(TAG, "nobody to answer (the app is closed and the listen service is not running): not taken as a question")
        isQuestion = false
      }
      // Whose voice the line is in, for short replies later (OwnerReply). Once per line.
      var voiceNoted = false
      fun noteVoice() {
        if (voiceNoted || ownerHeard) return
        voiceNoted = true
        val sim = voice?.let { v -> owner?.let { Turns.cosine(v, it) } } ?: return
        if (OwnerReply.isOther(sim, audio.size.toFloat() / SAMPLE_RATE)) ownerReply.otherVoice(atMs)
      }
      if (asks && !isQuestion && commandsOnly && !captions) {
        noteVoice()
        Log.i(TAG, "line dropped: Instructions only, and not taken as a question")
        return
      }
      val text = if (isQuestion) said else raw
      if (isQuestion && text.isBlank()) {
        // Only the wake word so far; the question comes in the next segment.
        Log.i(TAG, "only the wake word in this line; the question comes next")
        // It passed the owner's check above: the exchange is theirs, so the short question after it
        // is taken without its own (unreliable) voiceprint unless another voice speaks first.
        if (owner != null) ownerReply.ownerAsked(atMs)
        awaitingQuestionUntil = now + QUESTION_WINDOW_MS
        return
      }
      if (isQuestion) {
        // The owner's own voice asked (or the barge-in check found it): their exchange begins.
        if (owner != null && (ownerHeard || OwnerReply.isOwners(voice?.let { Turns.cosine(it, owner) }))) ownerReply.ownerAsked(atMs)
        awaitingQuestionUntil = 0
        if (wake != null) wakeTaken = wake.id
        Partials.next()
        Voice.turns.questionTaken()
        answerPendingUntil = now + ANSWER_PENDING_MS
        val endMs = atMs + audio.size * 1000L / SAMPLE_RATE
        Log.i(TAG, "question ready ${now - endMs} ms after the speech ended (speech-to-text ${now - t0} ms)")
      }
      // The app answers: the question goes to it first; its voiceprint, audio file and journal
      // entry (which the answer doesn't need) are written after, while the model starts.
      val appAnswers = isQuestion && route == AskRoute.By.APP
      if (appAnswers) {
        emit("onTranscript", mapOf("kind" to "question", "text" to text, "at" to atMs.toDouble()))
        // The whole line as heard and whose voice it was in: the sorter may find it was not said
        // to Sidekick at all (a mention of its name), and then nothing is answered.
        val sim = voice?.let { v -> owner?.let { Turns.cosine(v, it) } }
        emit(
          "onQuestion",
          mapOf("text" to text, "followUp" to followUp, "heard" to raw, "called" to byWake, "voice" to OwnerAsk.speaker(owner != null, ownerHeard, sim)),
        )
      }
      // A voiceprint taken for the owner check is reused.
      if (voice == null) {
        voice =
          if (audio.size >= MIN_LINE_VOICEPRINT_SEC * SAMPLE_RATE || AGREEMENT.containsMatchIn(raw.trim())) {
            engine.voiceprint(audio)
          } else null
      }
      noteVoice()
      val entry =
        JSONObject()
          .put("kind", if (isQuestion) "question" else "speech")
          .put("at", atMs)
          .put("durationMs", audio.size * 1000L / SAMPLE_RATE)
          .put("text", text)
          .put("owner", isQuestion)
          .put("voice", voice?.let { v -> JSONArray().apply { v.forEach { put(it.toDouble()) } } })
      // The barge-in check found the owner's voice: theirs, though the clip holds Sidekick's too.
      if (ownerHeard) entry.put("ownerVoice", true)
      Places.tag(entry)
      val kept = Captions.kept(isQuestion, recordAmbient, ambient, pauseReason != null, commandsOnly)
      if (kept) {
        // The line's audio, for playback (off the record: not saved).
        SpeechAudio.save(ctx, audio, atMs)?.let { entry.put("audioPath", it) }
        Journal.append(ctx, entry)
      }
      // The captions screen gets every line, with its voiceprint (to tell speakers apart on
      // screen, in memory only) and whether it was kept.
      if (captions) {
        emit(
          "onCaption",
          mapOf(
            "at" to atMs.toDouble(),
            "durationMs" to (audio.size * 1000L / SAMPLE_RATE).toDouble(),
            "text" to text,
            "voice" to voice?.map { it.toDouble() },
            "question" to isQuestion,
            "kept" to kept,
          ),
        )
      }
      if (!appAnswers) emit("onTranscript", mapOf("kind" to entry.getString("kind"), "text" to text, "at" to atMs.toDouble()))
      // The answer in the background (app closed) runs on this thread: after the entry, as before.
      if (isQuestion && !appAnswers) nativeAnswerer?.invoke(text, followUp) ?: Log.w(TAG, "question lost: the listen service stopped before it could answer")
    } catch (t: Throwable) {
      Log.e(TAG, "segment failed", t)
    }
  }

  /**
   * A line in which Sidekick was called after other words ([WakeCut.callInside] found it at
   * [words]`[k]`): the words before are a line of their own that asks nothing, and the call with
   * its question is the next line, from its own audio (so the owner check hears only that voice).
   */
  private fun splitAtCall(
    ctx: Context,
    engine: SpeechEngine,
    audio: FloatArray,
    atMs: Long,
    words: List<Pair<String, Float>>,
    k: Int,
    ownerHeard: Boolean,
  ) {
    val cut = WakeCut.cutBefore(words, k, SAMPLE_RATE, audio.size)
    Log.i(TAG, "Sidekick called inside the line (the spotter missed it): cut at ${cut * 1000L / SAMPLE_RATE} ms")
    if (cut > 0) {
      handleLine(ctx, engine, audio.copyOfRange(0, cut), atMs, heard = words.take(k).joinToString(" ") { it.first }, mayAsk = false)
    }
    val after = words.drop(k).joinToString(" ") { it.first }
    handleLine(ctx, engine, audio.copyOfRange(cut, audio.size), atMs + cut * 1000L / SAMPLE_RATE, heard = after, ownerHeard = ownerHeard)
  }

  /** Smart Turn on the turn so far (quick thread); the mic loop acts on [turnVerdict]. */
  private fun checkTurn(ctx: Context, audio: FloatArray, id: Int) {
    try {
      val st = SmartTurn.get(Speech.modelsDir(ctx)) ?: return
      val t0 = System.nanoTime()
      val p = st.completeProbability(audio)
      Log.i(TAG, "smart turn: p=${"%.2f".format(p)} in ${(System.nanoTime() - t0) / 1_000_000} ms")
      turnVerdict = id to p
    } catch (t: Throwable) {
      Log.w(TAG, "Smart Turn failed; turns end on silence only", t)
      smartTurnFailed = true
    }
  }

  /**
   * Sidekick's own voice in the mic in stretch [id], with nobody talking over it (quick thread):
   * taken out of the owner check over it (OwnerBarge.score).
   */
  private fun takeEchoPrint(engine: SpeechEngine, audio: FloatArray, id: Int) {
    val v = runCatching { engine.voiceprint(audio) }.getOrNull() ?: return
    if (id == stretch) echoPrint = v
  }

  /**
   * Whether the voice talking over Sidekick is the owner's (quick thread). A short interruption
   * ("Stop.") is repeated to the length that gets a voiceprint (OwnerAsk.clip). Sidekick's own
   * voice is taken out with its voiceprint from [before] (the mic just before the clip, Sidekick
   * alone), else the one from earlier in this stretch.
   */
  private fun checkOwner(engine: SpeechEngine, clip: FloatArray, id: Int, before: FloatArray?, pooledMs: Int = 0, preMs: Int = 0, short: Boolean = false) {
    val owner = OwnerVoice.centroid
    var notSidekick = false
    val ok =
      if (owner == null) true
      else
        try {
          val v = engine.voiceprint(OwnerAsk.clip(clip, (MIN_VOICEPRINT_SEC * SAMPLE_RATE).toInt()))
          val near = before?.let { runCatching { engine.voiceprint(it) }.getOrNull() }
          val echo = near ?: echoPrint
          val plain = v?.let { "%.2f".format(Turns.cosine(it, owner)) }
          val without = v?.let { OwnerBarge.residual(it, owner, echo) }?.let { "%.2f".format(it) }
          val from =
            when {
              near != null -> "its voice from just before"
              echo != null -> "its voice from earlier in the answer"
              else -> "its voice not taken"
            }
          notSidekick = OwnerBarge.notOwnVoice(v, echo)
          // How like Sidekick's own voice the clip is: a lone short word is taken from context
          // only under OwnerBarge.SAME_VOICE (OwnerBarge.notOwnVoice).
          val likeSidekick = v?.let { a -> echo?.takeIf { it.size == a.size }?.let { "%.2f".format(Turns.cosine(a, it)) } }
          Log.i(
            TAG,
            "barge-in voice check: similarity $plain, without Sidekick's voice ${without ?: "-"} " +
              "(${clip.size * 1000L / SAMPLE_RATE} ms" +
              (if (pooledMs > 0) ", $pooledMs ms of it said just before" else "") +
              (if (preMs > 0) ", $preMs ms of speech from before the clip" else "") +
              ", $from; owner from ${OwnerBarge.BARGE_IN_VOICE})" +
              (if (short) "; short, like Sidekick's own voice ${likeSidekick ?: "-"} (another voice under ${OwnerBarge.SAME_VOICE})" else ""),
          )
          OwnerBarge.isOwner(v, owner, echo)
        } catch (t: Throwable) {
          Log.w(TAG, "barge-in voice check failed", t)
          false
        }
    ownerVerdict = Triple(id, ok, notSidekick)
  }

  /**
   * A line that began just after the reply window closed ("Yes." to a card, 4 s late) and is dropped
   * before it is transcribed (too short, Instructions only, a hot phone) says so: those drops come
   * before the check in [handleLine], so a late reply left only "line dropped: shorter than 400 ms"
   * or nothing that named the window (fix-listen2-reply.md row 4).
   */
  private fun logMissedReply(atMs: Long, questionLikely: Boolean) {
    if (questionLikely) return
    Voice.turns.missedWindow(atMs)?.let { Log.i(TAG, "line not taken as a reply: $it") }
  }

  /** Why [audio] is not worth transcribing (too short or near-silent), or null if it is. */
  private fun worthTranscribing(audio: FloatArray, minSec: Float): String? {
    if (audio.size < minSec * SAMPLE_RATE) return "shorter than ${(minSec * 1000).toInt()} ms"
    var sum = 0.0
    for (x in audio) sum += x * x
    val dbfs = 20 * log10(sqrt(sum / audio.size) + 1e-12)
    return if (dbfs < MIN_TRANSCRIBE_DBFS) "near-silent (${"%.0f".format(dbfs)} dBFS)" else null
  }

  // The greeting is optional: "Sidekick, …" counts as well as "Hey Sidekick, …".
  /** How often an owner's untagged line was read for the wake word, and how often it opened with it (this run, for the log). */
  private var wakeReads = 0
  private var wakeFound = 0

  /** Whether [audio] is in the owner's voice (the same floors as a question, OwnerAsk); true when no voice is known. */
  private fun ownerSpoke(engine: SpeechEngine, audio: FloatArray): Boolean {
    val owner = OwnerVoice.centroid ?: return true
    val short = audio.size < MIN_VOICEPRINT_SEC * SAMPLE_RATE
    val v = engine.voiceprint(OwnerAsk.clip(audio, (MIN_LINE_VOICEPRINT_SEC * SAMPLE_RATE).toInt()))
      ?: engine.voiceprint(OwnerAsk.clip(audio, (MIN_VOICEPRINT_SEC * SAMPLE_RATE).toInt()))
    return OwnerAsk.acceptsLine(v, owner, short, false, false)
  }

  /** The first seconds of a line as text (to see whether it opens with the wake word), never kept. */
  private fun openingWords(engine: SpeechEngine, lead: FloatArray, audio: FloatArray): String {
    val n = minOf(audio.size, (OPENING_SEC * SAMPLE_RATE).toInt())
    return runCatching { engine.transcribe(lead + SttPad.pad(audio.copyOfRange(0, n), (SttPad.MIN_SEC * SAMPLE_RATE).toInt())) }.getOrDefault("")
  }

  private fun startsWithWake(raw: String): Boolean = WakeCut.startsWithWake(raw, wakePhrase)

  /** What was found before the JS had its listeners in (the early start: [EarlyListen]). */
  val held = EventHold()

  /** The JS has its listeners in: what was held is handed over, in order. */
  fun jsReady() {
    val out = held.release(System.currentTimeMillis())
    if (held.lost > 0) Log.w(TAG, "${held.lost} event(s) heard before the app's code was ready were dropped (too many or too old)")
    if (out.isNotEmpty()) Log.i(TAG, "handed ${out.size} event(s) heard before the app's code was ready to it")
    for (e in out) runCatching { listener?.invoke(e.name, e.body) }
  }

  private fun emit(name: String, body: Map<String, Any?>) {
    if (held.take(name, body, System.currentTimeMillis())) return
    val to = listener
    // A question is the one event whose loss is a lost answer.
    if (to == null && name == "onQuestion") Log.w(TAG, "question lost: the app's code stopped before it was handed over")
    runCatching { to?.invoke(name, body) }.onFailure { Log.w(TAG, "$name not handed to the app: ${it.javaClass.simpleName}") }
  }

  /** Only a fixed plain line goes to the app; the cause is in the log (Log.e above). */
  private fun emitError(@Suppress("UNUSED_PARAMETER") t: Throwable) = emit("onListenError", mapOf("message" to "Listening paused"))

  private fun concat(chunks: List<FloatArray>): FloatArray {
    val out = FloatArray(chunks.sumOf { it.size })
    var i = 0
    for (c in chunks) {
      c.copyInto(out, i)
      i += c.size
    }
    return out
  }
}

/** Process-wide access to the speech models. */
object Speech {
  fun modelsDir(ctx: Context): String = "${(ctx.getExternalFilesDir(null) ?: ctx.filesDir).absolutePath}/models"

  fun engine(ctx: Context, keywords: String): SpeechEngine =
    SpeechEngine.get(modelsDir(ctx), ctx.cacheDir, keywords)
}

/**
 * Append-only log of what was heard, written natively so nothing is lost while the app's UI isn't
 * running. JS drains it into the encrypted memory database.
 */
object Journal {
  private fun dir(ctx: Context) = File(ctx.filesDir, "data")
  private fun file(dir: File) = File(dir, "journal.jsonl").apply { parentFile?.mkdirs() }
  private fun inflight(dir: File) = File(dir, "journal.inflight.jsonl")

  @Synchronized
  fun append(ctx: Context, entry: JSONObject) = append(dir(ctx), entry.toString())

  @Synchronized
  fun append(dir: File, line: String) {
    file(dir).appendText(line + "\n")
  }

  /** Returns everything logged since the last drain and clears it (Delete all data). */
  @Synchronized
  fun drain(ctx: Context): List<String> {
    val d = dir(ctx)
    val lines = take(d, Int.MAX_VALUE).lines
    ack(d)
    return lines
  }

  /**
   * Like [drain], but the lines stay on disk until [ack]: if the app is killed (or the database
   * write fails) while saving them, the next take hands them out again. [JournalTake.replayed] > 0
   * means some lines may have been handed out before (JS skips any it already saved). At most
   * [max] lines per take, so a backlog from days with the app closed comes in in pieces.
   */
  @Synchronized
  fun take(ctx: Context, max: Int = TAKE_MAX): JournalTake = take(dir(ctx), max)

  @Synchronized
  fun take(dir: File, max: Int): JournalTake {
    val held = inflight(dir)
    val old = if (held.exists()) held.readLines().filter { it.isNotBlank() } else emptyList()
    val f = file(dir)
    val fresh = if (f.exists()) f.readLines().filter { it.isNotBlank() } else emptyList()
    if (fresh.isEmpty() && old.size <= max) return JournalTake(old, old.size)
    val all = old + fresh
    val batch = all.take(max)
    val rest = all.drop(max)
    // Written before the journal is cut, so a kill in between only repeats lines (never loses any).
    held.writeText(batch.joinToString("") { it + "\n" })
    if (rest.isEmpty()) f.delete() else f.writeText(rest.joinToString("") { it + "\n" })
    return JournalTake(batch, minOf(old.size, batch.size))
  }

  /** The last [take] is safely saved. */
  @Synchronized
  fun ack(ctx: Context) = ack(dir(ctx))

  @Synchronized
  fun ack(dir: File) {
    inflight(dir).delete()
  }

  const val TAKE_MAX = 500
}

data class JournalTake(val lines: List<String>, val replayed: Int)
