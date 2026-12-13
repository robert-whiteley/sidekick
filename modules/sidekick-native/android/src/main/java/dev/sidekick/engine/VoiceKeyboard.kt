package dev.sidekick.engine

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.inputmethodservice.InputMethodService
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import java.util.concurrent.Callable
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

/**
 * Voice typing in any app: the Sidekick keyboard (Settings > System > Keyboard, switched on by
 * the user there). Its main key is a microphone: tap, speak, and the words are typed into the
 * app in front; tap again (or stop talking for a while) to stop. Beside it: switch keyboard,
 * space, delete and enter. Nothing else.
 *
 * Speech is turned into text on the phone, by the same models the app's microphone uses
 * (Silero VAD and Parakeet). No network, nothing stored, and no log line ever holds what was
 * said or typed.
 *
 * Memory: when the app's own speech engine is loaded (the listening service is running) it is
 * reused; otherwise only the two models typing needs are loaded, starting as soon as the keyboard
 * is shown (so a tap finds them ready), and released [KeyboardSpeech.KEEP_WARM_MS] after the
 * keyboard was last used or hidden.
 *
 * Nothing said is lost while the models load (about 12 s cold on a Pixel 5): the tap starts the
 * microphone at once, what is heard waits in memory ([VoiceKeyboardLogic.Backlog]) and is typed
 * once speech-to-text is ready.
 *
 * UNTESTED ON A PHONE (wave 2): built and unit-tested where it is pure (VoiceKeyboardLogic);
 * the keyboard itself needs a real device.
 */
class VoiceKeyboardService : InputMethodService() {
  private val main = Handler(Looper.getMainLooper())
  private var status: TextView? = null
  private var mic: TextView? = null
  private var micShape: GradientDrawable? = null
  private var draftKey: TextView? = null
  @Volatile private var session: Session? = null
  private var palette = Palette(false)

  private class Palette(dark: Boolean) {
    val bg = if (dark) 0xFF1B1C1F.toInt() else 0xFFECEEF2.toInt()
    val key = if (dark) 0xFF303136.toInt() else 0xFFFFFFFF.toInt()
    val ink = if (dark) 0xFFE6E7EA.toInt() else 0xFF1F1F1F.toInt()
    val muted = if (dark) 0xFFA9ABB1.toInt() else 0xFF5C5F66.toInt()
    val accent = 0xFF3B6FE0.toInt()
    val live = 0xFFD64545.toInt()
  }

  private fun dp(v: Float) = TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, resources.displayMetrics).toInt()

  override fun onCreateInputView(): View {
    val dark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    palette = Palette(dark)
    val root =
      LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setBackgroundColor(palette.bg)
        setPadding(dp(8f), dp(8f), dp(8f), dp(10f))
      }
    status =
      TextView(this).apply {
        setTextColor(palette.muted)
        textSize = 13f
        gravity = Gravity.CENTER
        minHeight = dp(22f)
      }
    root.addView(status, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))

    // A reply drafted from the screen text (screen-reply-logic.ts): offered here, typed only when
    // the user taps it, and forgotten after ten minutes.
    draftKey =
      TextView(this).apply {
        setTextColor(palette.ink)
        textSize = 14f
        gravity = Gravity.CENTER_VERTICAL
        maxLines = 2
        ellipsize = android.text.TextUtils.TruncateAt.END
        setPadding(dp(12f), dp(6f), dp(12f), dp(6f))
        background = keyBackground()
        visibility = View.GONE
        setOnClickListener { insertDraft() }
      }
    root.addView(draftKey, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT).apply { bottomMargin = dp(6f) })

    val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
    row.addView(iconKey(KeyIcon.GLOBE, "Switch keyboard") { switchKeyboard() }.also { it.setOnLongClickListener { showPicker(); true } }, keyParams(1f))
    row.addView(textKey("space", "Space") { type(" ") }, keyParams(1.6f))
    micShape = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(palette.accent) }
    mic =
      TextView(this).apply {
        text = MIC_IDLE
        setTextColor(0xFFFFFFFF.toInt())
        textSize = 15f
        gravity = Gravity.CENTER
        background = micShape
        contentDescription = "Voice typing"
        setOnClickListener { toggleMic() }
      }
    row.addView(mic, LinearLayout.LayoutParams(dp(88f), dp(88f)).apply { marginStart = dp(6f); marginEnd = dp(6f) })
    row.addView(repeatingKey(iconKey(KeyIcon.DELETE, "Delete") { deleteOne() }) { deleteOne() }, keyParams(1.3f))
    row.addView(iconKey(KeyIcon.ENTER, "Enter") { enter() }, keyParams(1.3f))
    root.addView(row, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT))
    showState(State.IDLE, null)
    return root
  }

  private fun keyParams(weight: Float) =
    LinearLayout.LayoutParams(0, dp(56f), weight).apply { marginStart = dp(3f); marginEnd = dp(3f) }

  private fun keyBackground() = GradientDrawable().apply { cornerRadius = dp(10f).toFloat(); setColor(palette.key) }

  private fun textKey(label: String, description: String, onTap: () -> Unit): View =
    TextView(this).apply {
      text = label
      setTextColor(palette.ink)
      textSize = 15f
      gravity = Gravity.CENTER
      background = keyBackground()
      contentDescription = description
      setOnClickListener { onTap() }
    }

  private fun iconKey(icon: Int, description: String, onTap: () -> Unit): View =
    ImageView(this).apply {
      setImageDrawable(KeyIcon(icon, palette.ink, dp(2f).toFloat()))
      scaleType = ImageView.ScaleType.CENTER
      background = keyBackground()
      contentDescription = description
      setOnClickListener { onTap() }
    }

  /** Held down, the key repeats (delete). */
  @SuppressLint("ClickableViewAccessibility")
  private fun repeatingKey(key: View, onRepeat: () -> Unit): View {
    val repeat = object : Runnable {
      override fun run() {
        onRepeat()
        main.postDelayed(this, REPEAT_MS)
      }
    }
    key.setOnLongClickListener { main.post(repeat); true }
    key.setOnTouchListener { _, e ->
      if (e.action == android.view.MotionEvent.ACTION_UP || e.action == android.view.MotionEvent.ACTION_CANCEL) main.removeCallbacks(repeat)
      false
    }
    return key
  }

  // --- Keys ---

  private fun type(text: String) {
    currentInputConnection?.commitText(text, 1)
  }

  private fun deleteOne() {
    val ic = currentInputConnection ?: return
    // A selection is removed whole; otherwise one character (a whole emoji or accent pair).
    if (!ic.getSelectedText(0).isNullOrEmpty()) ic.commitText("", 1) else sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL)
  }

  private fun enter() {
    val info = currentInputEditorInfo
    val action = VoiceKeyboardLogic.enterAction(info?.imeOptions ?: 0)
    if (action != null) currentInputConnection?.performEditorAction(action) else sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER)
  }

  private fun switchKeyboard() {
    val switched = if (Build.VERSION.SDK_INT >= 28) switchToPreviousInputMethod() || switchToNextInputMethod(false) else false
    if (!switched) showPicker()
  }

  private fun showPicker() {
    (getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager).showInputMethodPicker()
  }

  // --- The microphone ---

  private enum class State { IDLE, LOADING, WARMING, LISTENING, TYPING }

  private fun showState(state: State, note: String?) {
    main.post {
      mic?.text = if (state == State.LISTENING || state == State.WARMING || state == State.TYPING) MIC_ON else MIC_IDLE
      micShape?.setColor(if (state == State.IDLE) palette.accent else palette.live)
      status?.text =
        note
          ?: when (state) {
            State.IDLE -> "Tap the microphone and speak"
            State.LOADING -> "Getting ready…"
            State.WARMING -> "Listening… your words appear in a moment"
            State.LISTENING -> "Listening… tap to stop"
            State.TYPING -> "Typing…"
          }
    }
  }

  private fun toggleMic() {
    session?.let {
      it.stop()
      return
    }
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      // A keyboard can't show the permission question: the app does, once.
      showState(State.IDLE, "Open Sidekick once and allow the microphone")
      openApp()
      return
    }
    if (SpeechPaths(Speech.modelsDir(this)).missing(asrOnly = true).isNotEmpty()) {
      showState(State.IDLE, "Open Sidekick to finish setting up speech")
      openApp()
      return
    }
    // Background listening / a conversation in the app holds the microphone.
    if (MicLoop.busy) {
      showState(State.IDLE, "Sidekick is listening in the app. Stop it there first.")
      return
    }
    session = Session().also { it.start() }
  }

  /** The keyboard is on screen: start loading speech-to-text now, so a tap finds it ready. */
  /** The draft waiting for Insert (from "reply to this"), or null; old ones are dropped. */
  private fun waitingDraft(): String? {
    val prefs = getSharedPreferences("sidekick", Context.MODE_PRIVATE)
    val raw = prefs.getString("keyboard.draft", null) ?: return null
    return try {
      val o = org.json.JSONObject(raw)
      if (System.currentTimeMillis() - o.optLong("at") > 10 * 60_000L) {
        prefs.edit().remove("keyboard.draft").apply()
        null
      } else o.optString("text").ifBlank { null }
    } catch (e: Exception) {
      null
    }
  }

  private fun refreshDraft() {
    val d = waitingDraft()
    draftKey?.apply {
      visibility = if (d == null) View.GONE else View.VISIBLE
      text = if (d == null) "" else "Insert reply: $d"
      contentDescription = "Insert the drafted reply"
    }
  }

  private fun insertDraft() {
    val d = waitingDraft() ?: return
    type(d)
    getSharedPreferences("sidekick", Context.MODE_PRIVATE).edit().remove("keyboard.draft").apply()
    refreshDraft()
  }

  override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
    super.onStartInputView(info, restarting)
    refreshDraft()
    if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) return
    if (MicLoop.busy) return
    try {
      if (SpeechPaths(Speech.modelsDir(this)).missing(asrOnly = true).isNotEmpty()) return
      KeyboardSpeech.prepare(applicationContext)
    } catch (t: Throwable) {
      Log.w(TAG, "could not preload speech", t)
    }
  }

  private fun openApp() {
    try {
      packageManager.getLaunchIntentForPackage(packageName)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)?.let { startActivity(it) }
    } catch (e: Exception) {
      Log.w(TAG, "could not open the app", e)
    }
  }

  override fun onFinishInputView(finishingInput: Boolean) {
    super.onFinishInputView(finishingInput)
    val s = session
    // Stopped, not cancelled: what was already said is still typed.
    if (s != null) s.stop() else KeyboardSpeech.releaseSoon(KeyboardSpeech.KEEP_WARM_MS)
  }

  override fun onDestroy() {
    session?.cancel()
    session = null
    KeyboardSpeech.releaseSoon(0)
    super.onDestroy()
  }

  /** Text for the field in front: a space before it when it follows a word. Never logged. */
  private fun commitSpoken(text: String) {
    main.post {
      val ic = currentInputConnection ?: return@post
      val before = ic.getTextBeforeCursor(1, 0)
      ic.commitText(VoiceKeyboardLogic.spoken(before, text), 1)
    }
  }

  /** One tap of the microphone: records until tapped again or a long silence, typing as it goes. */
  private inner class Session {
    @Volatile private var stopRequested = false
    @Volatile private var cancelled = false

    fun start() {
      Thread({ run() }, "sidekick-keyboard-mic").start()
    }

    fun stop() {
      stopRequested = true
    }

    fun cancel() {
      cancelled = true
    }

    private fun run() {
      val note =
        try {
          // Loading (if not already loaded or loading) runs on the speech thread meanwhile.
          val ready = KeyboardSpeech.prepare(applicationContext)
          if (!cancelled && !stopRequested) record(ready) else null
        } catch (t: Throwable) {
          Log.e(TAG, "voice typing failed", t)
          "Voice typing didn't start. Try again."
        }
      session = null
      showState(State.IDLE, note)
      KeyboardSpeech.releaseSoon(KeyboardSpeech.KEEP_WARM_MS)
    }

    /**
     * Records from the tap on. Until speech-to-text is [ready], what is heard waits in a backlog;
     * then it is caught up (voice detection is far faster than real time) and typed in order.
     * Returns what to tell the user when it could not listen, else null.
     */
    @SuppressLint("MissingPermission") // Checked in toggleMic.
    private fun record(ready: Future<KeyboardSpeech.Ears>): String? {
      val minBuf = AudioRecord.getMinBufferSize(SAMPLE_RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_FLOAT)
      val rec =
        AudioRecord(
          MediaRecorder.AudioSource.VOICE_RECOGNITION,
          SAMPLE_RATE,
          AudioFormat.CHANNEL_IN_MONO,
          AudioFormat.ENCODING_PCM_FLOAT,
          maxOf(minBuf, SAMPLE_RATE * 4 * 4),
        )
      if (rec.state != AudioRecord.STATE_INITIALIZED) {
        rec.release()
        return MIC_TAKEN
      }
      var ears: KeyboardSpeech.Ears? = null
      var vad: Vad? = null
      val cut = VoiceKeyboardLogic.Cutter(SAMPLE_RATE)
      val backlog = VoiceKeyboardLogic.Backlog(SAMPLE_RATE * BACKLOG_SEC)
      var gaveUp = false

      fun hear(samples: FloatArray) {
        val v = vad ?: return
        v.acceptWaveform(samples)
        while (!v.empty()) v.pop() // Only the speech / silence state is used.
        when (val step = cut.feed(samples, v.isSpeechDetected())) {
          is VoiceKeyboardLogic.Step.Segment -> transcribeLater(ears!!, step.samples)
          VoiceKeyboardLogic.Step.GiveUp -> gaveUp = true
          VoiceKeyboardLogic.Step.More -> Unit
        }
      }

      /** Speech-to-text is ready: everything heard so far is caught up, in order. */
      fun takeEars(e: KeyboardSpeech.Ears) {
        ears = e
        vad = e.newVad()
        for (c in backlog.drain()) {
          if (gaveUp) break
          hear(c)
        }
      }

      try {
        Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
        rec.startRecording()
        if (rec.recordingState != AudioRecord.RECORDSTATE_RECORDING) return MIC_TAKEN
        showState(if (ready.isDone) State.LISTENING else State.WARMING, null)
        val chunk = FloatArray(SpeechEngine.VAD_WINDOW)
        while (!cancelled && !stopRequested && !gaveUp) {
          val n = rec.read(chunk, 0, chunk.size, AudioRecord.READ_BLOCKING)
          if (n < 0) break
          if (n == 0) continue
          val samples = chunk.copyOf(n)
          if (ears == null && ready.isDone) {
            takeEars(ready.get())
            showState(State.LISTENING, null)
          }
          if (ears == null) backlog.add(samples) else hear(samples)
        }
        runCatching { rec.stop() }
        // Tapped off (or the keyboard closed) before speech-to-text was ready: what was heard
        // is still typed once it is.
        if (!cancelled && ears == null && !backlog.isEmpty()) {
          showState(State.LOADING, null)
          takeEars(ready.get())
        }
      } finally {
        runCatching { rec.stop() }
        rec.release()
        vad?.release()
      }
      // What was being said when the microphone was tapped off is still typed.
      val e = ears
      if (!cancelled && e != null) cut.rest()?.let { transcribeLater(e, it) }
      return null
    }

    private fun transcribeLater(ears: KeyboardSpeech.Ears, samples: FloatArray) {
      KeyboardSpeech.worker.execute {
        if (cancelled) return@execute
        try {
          val text = ears.transcribe(samples)
          if (text.isNotBlank() && !cancelled) commitSpoken(text)
        } catch (t: Throwable) {
          Log.e(TAG, "transcription failed", t)
        }
      }
    }
  }

  companion object {
    private const val TAG = "SidekickKeyboard"
    private const val MIC_IDLE = "Talk"
    private const val MIC_ON = "Stop"
    private const val REPEAT_MS = 60L
    private const val MIC_TAKEN = "The microphone is in use by another app"
    /** At most this much is kept while speech-to-text loads (about 4 MB). */
    private const val BACKLOG_SEC = 60

    /** Whether the user has switched the Sidekick keyboard on in the phone's keyboard settings. */
    fun enabled(ctx: Context): Boolean =
      try {
        val imm = ctx.getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        imm.enabledInputMethodList.any { it.packageName == ctx.packageName }
      } catch (_: Exception) {
        false
      }

    /** Opens the phone's on-screen keyboard list, where the user switches it on. */
    fun openSettings(ctx: Context): Boolean {
      for (action in listOf(Settings.ACTION_INPUT_METHOD_SETTINGS, Settings.ACTION_SETTINGS)) {
        try {
          ctx.startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          return true
        } catch (e: Exception) {
          Log.w(TAG, "no settings page for $action", e)
        }
      }
      return false
    }
  }
}

/** Pure parts of the keyboard (JVM-tested in VoiceKeyboardLogicTest). */
object VoiceKeyboardLogic {
  /** The editor's own action for Enter (Send, Search, Go, Next, Done), or null for a new line. */
  fun enterAction(imeOptions: Int): Int? {
    if (imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION != 0) return null
    return when (val a = imeOptions and EditorInfo.IME_MASK_ACTION) {
      EditorInfo.IME_ACTION_GO,
      EditorInfo.IME_ACTION_SEARCH,
      EditorInfo.IME_ACTION_SEND,
      EditorInfo.IME_ACTION_NEXT,
      EditorInfo.IME_ACTION_DONE -> a
      else -> null
    }
  }

  /** The spoken words as typed after [before] (the character left of the cursor, if any). */
  fun spoken(before: CharSequence?, text: String): String {
    val t = text.trim()
    val last = before?.lastOrNull()
    val needsSpace = last != null && !last.isWhitespace() && last !in "([{\"'“‘/-"
    return if (needsSpace) " $t" else t
  }

  /**
   * What the microphone heard before speech-to-text was ready, in order, at most [maxSamples]
   * (the oldest goes first when it is full).
   */
  class Backlog(private val maxSamples: Int) {
    private val chunks = ArrayDeque<FloatArray>()
    private var samples = 0

    fun add(chunk: FloatArray) {
      chunks.addLast(chunk)
      samples += chunk.size
      while (samples > maxSamples && chunks.size > 1) samples -= chunks.removeFirst().size
    }

    fun isEmpty() = chunks.isEmpty()

    fun size() = samples

    /** Everything kept, oldest first; the backlog is then empty. */
    fun drain(): List<FloatArray> {
      val out = chunks.toList()
      chunks.clear()
      samples = 0
      return out
    }
  }

  sealed class Step {
    object More : Step()
    object GiveUp : Step()
    class Segment(val samples: FloatArray) : Step()
  }

  /**
   * Cuts the microphone's audio into spoken stretches: a stretch ends when the voice detector
   * says speech stopped, and is handed on with a little audio from before it began. Listening is
   * given up after [noSpeechMs] with nothing said, or [quietMs] of silence after the last words.
   */
  class Cutter(
    private val sampleRate: Int,
    private val noSpeechMs: Long = 8_000,
    private val quietMs: Long = 12_000,
    private val maxSegmentMs: Long = 20_000,
  ) {
    private val leadIn = sampleRate / 2
    private val kept = ArrayList<FloatArray>()
    private var keptSamples = 0
    private var speaking = false
    private var everSpoke = false
    private var quietSamples = 0L

    fun feed(samples: FloatArray, speech: Boolean): Step {
      kept.add(samples)
      keptSamples += samples.size
      if (speech) {
        speaking = true
        everSpoke = true
        quietSamples = 0
        // A very long stretch without a pause is typed in parts.
        if (keptSamples >= maxSegmentMs * sampleRate / 1000) return Step.Segment(take())
        return Step.More
      }
      if (speaking) {
        speaking = false
        quietSamples = 0
        return Step.Segment(take())
      }
      quietSamples += samples.size
      // Silence before speech: only the last half second is kept, as the lead-in.
      while (kept.size > 1 && keptSamples - kept[0].size >= leadIn) keptSamples -= kept.removeAt(0).size
      val limit = (if (everSpoke) quietMs else noSpeechMs) * sampleRate / 1000
      return if (quietSamples >= limit) Step.GiveUp else Step.More
    }

    /** What is left when listening stops mid-speech; null when nothing was being said. */
    fun rest(): FloatArray? = if (speaking) take() else null

    private fun take(): FloatArray {
      val out = FloatArray(keptSamples)
      var at = 0
      for (c in kept) {
        c.copyInto(out, at)
        at += c.size
      }
      kept.clear()
      keptSamples = 0
      return out
    }
  }
}

/**
 * Speech-to-text for the keyboard. The app's engine is used when it is loaded; otherwise the
 * keyboard loads only the voice detector and Parakeet itself and frees them when idle.
 */
internal object KeyboardSpeech {
  /** How long the keyboard's own models stay loaded after the keyboard was last used or hidden. */
  const val KEEP_WARM_MS = 3 * 60_000L

  interface Ears {
    fun newVad(): Vad
    fun transcribe(samples: FloatArray): String
  }

  /** One thread: transcriptions stay in order, and the models are never freed under one. */
  val worker = Executors.newSingleThreadScheduledExecutor { r -> Thread(r, "sidekick-keyboard-speech") }
  private var own: Own? = null
  private var loading: Future<Ears>? = null
  private var release: ScheduledFuture<*>? = null

  /**
   * Speech-to-text, now or once loaded. Loading runs on [worker] (never under this lock, so the
   * keyboard's main thread never waits on it), and anything queued for transcription waits
   * behind it. Calling again while it loads returns the same load; any release due is called off.
   */
  @Synchronized
  fun prepare(ctx: Context): Future<Ears> {
    cancelRelease()
    SpeechEngine.loaded()?.let { shared ->
      return CompletableFuture.completedFuture(
        object : Ears {
          override fun newVad() = shared.newVad()
          override fun transcribe(samples: FloatArray) = shared.transcribe(samples)
        },
      )
    }
    own?.let { return CompletableFuture.completedFuture(it) }
    loading?.let { return it }
    val paths = SpeechPaths(Speech.modelsDir(ctx))
    val f =
      worker.submit(
        Callable<Ears> {
          try {
            val o = Own(paths)
            synchronized(KeyboardSpeech) { own = o }
            o
          } finally {
            synchronized(KeyboardSpeech) { loading = null }
          }
        },
      )
    loading = f
    return f
  }

  @Synchronized
  fun cancelRelease() {
    release?.cancel(false)
    release = null
  }

  /** Frees the keyboard's own models after [afterMs] without use. */
  @Synchronized
  fun releaseSoon(afterMs: Long) {
    release?.cancel(false)
    release = worker.schedule(Runnable { freeOwn() }, afterMs, TimeUnit.MILLISECONDS)
  }

  @Synchronized
  private fun freeOwn() {
    own?.release()
    own = null
  }

  private class Own(private val paths: SpeechPaths) : Ears {
    private val asr =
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
              numThreads = SpeechEngine.asrThreads,
            ),
        ),
      )

    override fun newVad(): Vad =
      Vad(
        null,
        VadModelConfig(
          sileroVadModelConfig =
            SileroVadModelConfig(
              model = paths.vad,
              threshold = 0.5f,
              minSilenceDuration = 0.6f,
              minSpeechDuration = 0.3f,
              windowSize = SpeechEngine.VAD_WINDOW,
              maxSpeechDuration = 25f,
            ),
          sampleRate = SAMPLE_RATE,
          numThreads = 1,
        ),
      )

    private var released = false

    @Synchronized
    override fun transcribe(samples: FloatArray): String {
      if (released) return ""
      val s = asr.createStream()
      try {
        s.acceptWaveform(samples, SAMPLE_RATE)
        asr.decode(s)
        return asr.getResult(s).text.trim()
      } finally {
        s.release()
      }
    }

    @Synchronized
    fun release() {
      if (released) return
      released = true
      asr.release()
    }
  }
}

/** The keyboard's three drawn icons (no font or image needed). */
private class KeyIcon(private val kind: Int, color: Int, stroke: Float) : Drawable() {
  private val paint =
    Paint(Paint.ANTI_ALIAS_FLAG).apply {
      this.color = color
      style = Paint.Style.STROKE
      strokeWidth = stroke
      strokeCap = Paint.Cap.ROUND
      strokeJoin = Paint.Join.ROUND
    }

  override fun draw(canvas: Canvas) {
    val b = bounds
    val s = minOf(b.width(), b.height()) * 0.42f
    val cx = b.exactCenterX()
    val cy = b.exactCenterY()
    val p = Path()
    when (kind) {
      GLOBE -> {
        canvas.drawCircle(cx, cy, s / 2, paint)
        canvas.drawOval(RectF(cx - s / 4, cy - s / 2, cx + s / 4, cy + s / 2), paint)
        canvas.drawLine(cx - s / 2, cy, cx + s / 2, cy, paint)
      }
      DELETE -> {
        // A tag pointing left with a cross in it.
        p.moveTo(cx - s * 0.6f, cy)
        p.lineTo(cx - s * 0.25f, cy - s * 0.4f)
        p.lineTo(cx + s * 0.6f, cy - s * 0.4f)
        p.lineTo(cx + s * 0.6f, cy + s * 0.4f)
        p.lineTo(cx - s * 0.25f, cy + s * 0.4f)
        p.close()
        canvas.drawPath(p, paint)
        canvas.drawLine(cx, cy - s * 0.15f, cx + s * 0.3f, cy + s * 0.15f, paint)
        canvas.drawLine(cx + s * 0.3f, cy - s * 0.15f, cx, cy + s * 0.15f, paint)
      }
      else -> {
        // A line down and to the left, ending in an arrow head.
        p.moveTo(cx + s * 0.5f, cy - s * 0.4f)
        p.lineTo(cx + s * 0.5f, cy + s * 0.15f)
        p.lineTo(cx - s * 0.5f, cy + s * 0.15f)
        canvas.drawPath(p, paint)
        canvas.drawLine(cx - s * 0.5f, cy + s * 0.15f, cx - s * 0.2f, cy - s * 0.1f, paint)
        canvas.drawLine(cx - s * 0.5f, cy + s * 0.15f, cx - s * 0.2f, cy + s * 0.4f, paint)
      }
    }
  }

  override fun setAlpha(alpha: Int) {
    paint.alpha = alpha
  }

  override fun setColorFilter(filter: ColorFilter?) {
    paint.colorFilter = filter
  }

  @Deprecated("Deprecated in Java")
  override fun getOpacity(): Int = PixelFormat.TRANSLUCENT

  companion object {
    const val GLOBE = 0
    const val DELETE = 1
    const val ENTER = 2
  }
}
