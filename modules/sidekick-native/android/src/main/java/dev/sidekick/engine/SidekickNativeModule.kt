package dev.sidekick.engine

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import dev.sidekick.engine.camera.cameraFrameFunctions
import dev.sidekick.engine.frames.frameFastFunctions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class LlmCandidateRecord : Record {
  @Field val modelPath: String = ""
  @Field val backend: String = "cpu"
}

/** One earlier turn of the chat: role "user" or "model" (ChatSeed). */
class ChatTurnRecord : Record {
  @Field val role: String = ""
  @Field val text: String = ""
}

private fun List<ChatTurnRecord>?.toTurns(): List<ChatTurn> = orEmpty().map { ChatTurn(it.role, it.text) }

class GenerateOptionsRecord : Record {
  @Field val maxTokens: Int? = null
  @Field val keepHistory: Boolean = false
  @Field val system: String? = null
  @Field val scratch: Boolean = false
  @Field val undoable: Boolean = false
  @Field val offRecord: Boolean = false
  @Field val thinkingBudget: Int? = null
  @Field val cacheSystem: Boolean = false
  /** The chat's earlier turns, for a chat that starts again. */
  @Field val turns: List<ChatTurnRecord>? = null
  /** More photos for the same message, after the first. */
  @Field val images: List<String>? = null
}

class LlmTuningRecord : Record {
  @Field val threads: Int? = null
  @Field val speculative: String? = null
  @Field val visualTokenBudget: Int? = null
  @Field val maxTokens: Int? = null
  @Field val maxImageEdge: Int? = null
}

/** A backup step's outcome for JS: { ok, files } or { ok: false, code }. */
private fun backupResult(work: () -> Int): Map<String, Any> =
  try {
    mapOf("ok" to true, "files" to work())
  } catch (e: BackupFile.BackupError) {
    mapOf("ok" to false, "code" to e.code)
  } catch (e: Throwable) {
    mapOf("ok" to false, "code" to "io")
  }

class SidekickNativeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("No React context")

  private val prefs by lazy { context.getSharedPreferences("sidekick", Context.MODE_PRIVATE) }

  private val downloads by lazy { Downloads(context) }

  private val llm get() = Engines.llm(context)

  /**
   * The chat model's generate and prepare calls, one at a time on a thread of their own. Both take
   * the engine's lock, which a prompt being read in holds for its whole read (the sorter's at the
   * start: ~30 s on a Pixel 5, EarlyLoad). On the thread every module's async call shares, a call
   * waiting for that lock held up every other native async call meanwhile.
   */
  private val llmCalls by lazy {
    java.util.concurrent.Executors.newSingleThreadExecutor { r -> Thread(r, "llm-calls").apply { isDaemon = true } }
  }

  override fun definition() = ModuleDefinition {
    Name("SidekickNative")

    Events("onLlmText", "onWake", "onTranscript", "onPartialTranscript", "onQuestion", "onCaption", "onPlaybackLine", "onPlaybackState", "onListenError", "onBargeIn", "onVoiceIdle", "onUsbCamera", "onAudioDevices", "onMediaButton", "onCamera", "onMemoryPressure", "onPicture", "onWearAsk")

    OnCreate {
      MicLoop.listener = { name, body -> sendEvent(name, body) }
      PlaybackCapture.listener = { name, body -> sendEvent(name, body) }
      // Android's low-memory signals free the big models (they reload on demand); JS drops caches.
      appContext.reactContext?.let { MemoryWatch.install(it) }
      MemoryWatch.listener = { body -> sendEvent("onMemoryPressure", body) }
      Voice.onIdle = { sendEvent("onVoiceIdle", emptyMap<String, Any?>()) }
      dev.sidekick.engine.camera.LiveCapture.listener = { body -> sendEvent("onCamera", body) }
      // Inputs/outputs (engine/usb): USB camera plug/unplug, audio device changes, headset button.
      dev.sidekick.engine.usb.UsbCameras.listener = { name, body -> sendEvent(name, body) }
      dev.sidekick.engine.usb.AudioRoutes.listener = { name, body -> sendEvent(name, body) }
      dev.sidekick.engine.usb.MediaButtons.listener = { name, body -> sendEvent(name, body) }
      appContext.reactContext?.let { dev.sidekick.engine.usb.AudioRoutes.init(it) }
      WearRelay.listener = { body -> sendEvent("onWearAsk", body) }
      // Measure Pocket once in the background (if downloaded and not yet decided).
      runCatching { Voice.decideSoon(context) }
    }

    // Back destroys the activity while this module (and the app's code) may live on: spoken
    // questions are then answered by the listen service, as with the app in the background
    // (AskRoute). Home keeps the activity, and the app answers.
    OnActivityDestroys {
      MicLoop.appAlive = false
      // The captions screen went with the activity: nothing is heard for it any more.
      MicLoop.stopCaptions()
      // So did the subtitles screen: the capture of what is playing ends with it.
      PlaybackCapture.stop(context, "screen closed")
    }
    OnActivityEntersForeground { MicLoop.appAlive = true }

    // Ask from the watch (WearRelay.kt): the answer's words (or why there are none) go back.
    Function("wearReply") { node: String, id: String, status: String, text: String ->
      WearRelay.send(context, node, WearWire.reply(id, WearWire.status(status), text))
    }

    // Entry points: phone assistant role, Quick Settings tile, home-screen widget (EntryPoints.kt).
    Function("assistantIsDefault") { EntryPoints.isDefaultAssistant(context) }
    Function("openAssistantSettings") { EntryPoints.openAssistantSettings(context) }
    Function("requestAddTile") { EntryPoints.requestAddTile(context) }
    Function("requestAddWidget") { EntryPoints.requestAddWidget(context) }
    // Voice typing keyboard (VoiceKeyboard.kt): switched on by the user in the phone's settings.
    Function("keyboardEnabled") { VoiceKeyboardService.enabled(context) }
    Function("openKeyboardSettings") { VoiceKeyboardService.openSettings(context) }

    // Country for laws that depend on location: SIM, then mobile network, then language setting.
    Function("countryCode") {
      val tm = context.getSystemService(android.telephony.TelephonyManager::class.java)
      listOf(tm?.simCountryIso, tm?.networkCountryIso, java.util.Locale.getDefault().country)
        .firstOrNull { !it.isNullOrBlank() }
        ?.uppercase()
    }

    Function("getDeviceInfo") {
      val mem = ActivityManager.MemoryInfo()
      (context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager).getMemoryInfo(mem)
      mapOf(
        "manufacturer" to Build.MANUFACTURER,
        "model" to Build.MODEL,
        "soc" to if (Build.VERSION.SDK_INT >= 31) "${Build.SOC_MANUFACTURER} ${Build.SOC_MODEL}" else Build.HARDWARE,
        "totalRamMb" to mem.totalMem / (1024 * 1024),
        "filesDir" to context.filesDir.absolutePath,
        "externalFilesDir" to context.getExternalFilesDir(null)?.absolutePath,
      )
    }

    AsyncFunction("llmLoad") { candidates: List<LlmCandidateRecord> ->
      val cands = candidates.map { LlmCandidate(it.modelPath, it.backend) }
      val r = loadChatModel(context, llm, cands)
      llm.rememberLoad(context, cands, r)
      mapOf("modelPath" to r.modelPath, "backend" to r.backend, "initMs" to r.initMs, "failures" to r.failures)
    }

    AsyncFunction("llmGenerate") {
      requestId: String,
      prompt: String,
      imagePath: String?,
      opts: GenerateOptionsRecord?,
      promise: Promise ->
      val options = GenerateOptions(opts?.maxTokens, opts?.keepHistory ?: false, opts?.system, opts?.scratch ?: false, opts?.undoable ?: false, opts?.offRecord ?: false, opts?.thinkingBudget, opts?.cacheSystem ?: false, opts?.turns.toTurns(), opts?.images.orEmpty())
      llmCalls.execute {
        try {
          llm.generate(
            prompt,
            imagePath,
            options,
            onText = { sendEvent("onLlmText", mapOf("requestId" to requestId, "text" to it)) },
            onFinish = { s ->
              promise.resolve(
                mapOf(
                  "ttftMs" to s.ttftMs,
                  "prefillTokens" to s.prefillTokens,
                  "prefillTokensPerSec" to s.prefillTokensPerSec,
                  "decodeTokens" to s.decodeTokens,
                  "decodeTokensPerSec" to s.decodeTokensPerSec,
                  "totalMs" to s.totalMs,
                  "firstTextMs" to s.firstTextMs,
                  "thoughtChars" to s.thoughtChars,
                )
              )
            },
            onFail = { promise.reject(CodedException("ERR_LLM", it.message ?: "Generation failed", it)) },
          )
        } catch (t: Throwable) {
          promise.reject(CodedException("ERR_LLM", t.message ?: "Generation failed", t))
        }
      }
    }

    // Small key/value settings (backend choice, toggles). Not for secrets.
    Function("kvGet") { key: String -> prefs.getString(key, null) }

    Function("kvSet") { key: String, value: String? ->
      prefs.edit().apply { if (value == null) remove(key) else putString(key, value) }.apply()
    }

    Function("downloadStart") { url: String, destPath: String, title: String, wifiOnly: Boolean ->
      downloads.start(url, destPath, title, wifiOnly).toDouble()
    }

    Function("downloadStatus") { id: Double -> downloads.status(id.toLong()) }

    Function("downloadCancel") { id: Double -> downloads.cancel(id.toLong()) }

    // Hashing GBs takes seconds, so it runs off the JS thread.
    AsyncFunction("downloadFinish") { destPath: String, sha256: String -> downloads.finish(destPath, sha256) }

    // Continues a failed download from its partial file (HTTP Range); blocking, off the UI thread.
    AsyncFunction("downloadResume") { url: String, destPath: String ->
      downloads.resume(url, destPath)
      true
    }

    Function("downloadPartBytes") { destPath: String -> downloads.partBytes(destPath).toDouble() }

    Function("fileExists") { path: String -> java.io.File(path).isFile }

    Function("readBase64") { path: String ->
      java.io.File(path).takeIf { it.isFile }?.readBytes()?.let { android.util.Base64.encodeToString(it, android.util.Base64.NO_WRAP) }
    }

    Function("copyFile") { src: String, dst: String ->
      java.io.File(dst).parentFile?.mkdirs()
      java.io.File(src).copyTo(java.io.File(dst), overwrite = true)
      true
    }

    Function("deleteFile") { path: String -> java.io.File(path).deleteRecursively() }

    // The name the phone shows for a picked file: the picker's own name is its document id
    // ("msf:1000101511"), which loses the extension.
    Function("displayName") { uri: String ->
      try {
        context.contentResolver.query(
          android.net.Uri.parse(uri), arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null,
        )?.use { c -> if (c.moveToFirst() && !c.isNull(0)) c.getString(0) else null }
      } catch (e: Exception) {
        null
      }
    }

    // Settings -> Privacy -> Delete all data: the system wipes everything the app keeps (files,
    // databases, settings, downloaded models) exactly as an uninstall would, then closes the app.
    Function("wipeAllData") {
      val am = context.getSystemService(android.content.Context.ACTIVITY_SERVICE) as android.app.ActivityManager
      am.clearApplicationUserData()
    }

    // Data export: memory.json plus the original photos, in one zip.
    AsyncFunction("exportZip") { json: String, files: List<String>, destPath: String ->
      java.io.File(destPath).parentFile?.mkdirs()
      java.util.zip.ZipOutputStream(java.io.FileOutputStream(destPath)).use { zip ->
        zip.putNextEntry(java.util.zip.ZipEntry("memory.json"))
        zip.write(json.toByteArray())
        zip.closeEntry()
        for (f in files.map { java.io.File(it) }.filter { it.isFile }) {
          zip.putNextEntry(java.util.zip.ZipEntry("photos/${f.name}"))
          f.inputStream().use { it.copyTo(zip) }
          zip.closeEntry()
        }
      }
      destPath
    }

    // The encrypted backup file (BackupFile.kt): sealing and opening run off the JS thread. What
    // went wrong comes back as a code, never as an exception with a path in it.
    AsyncFunction("backupWrite") { destPath: String, passphrase: String, names: List<String>, paths: List<String> ->
      backupResult { BackupFile.write(java.io.File(destPath), passphrase, names.zip(paths.map { java.io.File(it) })) }
    }

    AsyncFunction("backupRead") { srcPath: String, passphrase: String, destDir: String ->
      backupResult { BackupFile.read(java.io.File(srcPath), passphrase, java.io.File(destDir)) }
    }

    Function("readText") { path: String -> java.io.File(path).takeIf { it.isFile }?.readText() }

    // Speech model archives (.tar.bz2) are unpacked once after their SHA-256 check.
    AsyncFunction("extractTarBz2") { archive: String, destDir: String -> Archives.extractTarBz2(archive, destDir) }

    // --- Listening ---
    Function("listenConfigure") { wakeKeywords: String, wakePhrase: String, recordAmbient: Boolean, jsAnswers: Boolean ->
      MicLoop.wakeKeywords = wakeKeywords
      MicLoop.wakePhrase = wakePhrase
      MicLoop.recordAmbient = recordAmbient
      MicLoop.jsAnswers = jsAnswers
      appContext.reactContext?.let { ListenPrefs.save(it) }
    }
    Function("listenCommandsOnly") { on: Boolean ->
      MicLoop.commandsOnly = on
      appContext.reactContext?.let { ListenPrefs.save(it) }
    }
    // The owner's voiceprint (null: not known yet); only it may interrupt Sidekick.
    Function("listenSetOwnerVoice") { centroid: List<Double>? ->
      OwnerVoice.set(context, centroid?.map { it.toFloat() }?.toFloatArray())
    }

    // --- Places ---
    // Freshest known location (≤ 2 h old) or null; also requests a new fix for next time.
    Function("lastLocation") {
      Places.current(context)?.let {
        mapOf(
          "lat" to it.latitude,
          "lon" to it.longitude,
          "accuracyM" to it.accuracy.toDouble(),
          "at" to it.time.toDouble(),
        )
      }
    }

    Function("hasLocationPermission") { Places.hasPermission(context) }

    // Car kits' Bluetooth names (regex source); when one disconnects, the spot is marked "parked".
    Function("placesSetCarPattern") { pattern: String? ->
      Places.carPattern = pattern?.let { runCatching { Regex(it, RegexOption.IGNORE_CASE) }.getOrNull() }
    }

    // Street and town for a position via Android's Geocoder (online on most phones; JS calls it
    // only when Online lookup is on). Null when unavailable.
    AsyncFunction("reverseGeocode") { lat: Double, lon: Double ->
      if (!android.location.Geocoder.isPresent()) return@AsyncFunction null
      runCatching {
        @Suppress("DEPRECATION")
        val a = android.location.Geocoder(context).getFromLocation(lat, lon, 1)?.firstOrNull()
        a?.let {
          listOfNotNull(
            listOfNotNull(it.subThoroughfare, it.thoroughfare).joinToString(" ").ifBlank { null },
            it.subLocality,
            it.locality,
          ).distinct().joinToString(", ").ifBlank { null }
        }
      }.getOrNull()
    }

    // Quiet hours and paused places for auto-pause (JSON, see Places.setRules).
    Function("listenPauseRules") { json: String -> Places.setRules(json) }

    Function("listenPauseReason") { MicLoop.pauseReason }

    // Off the record: speech audio is not saved.
    Function("audioSaveEnabled") { on: Boolean -> SpeechAudio.enabled = on }

    Function("listenStart") { ListenService.startListening(context) }

    // Listening was on when the app last ran (it stays on after the app is killed and reopened).
    Function("listenWanted") { ListenService.wanted(context) }

    Function("listenStop") { ListenService.stopListening(context) }

    Function("listenActive") { ListenService.active }

    Function("setMicPaused") { paused: Boolean -> MicLoop.setPaused(paused) }

    // --- Spoken answers (Pocket TTS, else the system voice); see Voice.kt ---
    // Starts an answer; the id ties its sentences together so a stopped answer stays silent.
    Function("voiceBegin") { Voice.begin() }

    Function("voiceSay") { text: String, answer: Int -> Voice.say(context, text, answer) }

    // The answer is complete: the follow-up window opens when the last sentence has been heard.
    Function("voiceEnd") { answer: Int -> Voice.end(answer) }

    Function("voiceStop") { Voice.stop() }

    // A card on screen waits for a yes or no and nothing is said aloud: the follow-up window
    // opens as after a spoken answer, so the owner's spoken reply goes to the card.
    Function("listenForReply") { Voice.listenForReply(context) }

    // Live captions (the captions screen, while it is in front): see Captions.kt.
    Function("captionsStart") { MicLoop.startCaptions(context) }

    Function("captionsStop") { MicLoop.stopCaptions() }

    Function("voiceEngine") { Voice.engineName(context) }

    // The one voice this phone uses (decided once, see Voice.kt) and the owner's override.
    Function("voiceInfo") {
      val i = Voice.info(context)
      mapOf("choice" to i.choice, "measuredMs" to i.measuredMs, "override" to i.override, "active" to i.active)
    }

    Function("voiceSetChoice") { choice: String -> Voice.setOverride(context, choice) }

    // Speech speed of spoken answers (1 = normal, 0.5–2).
    Function("voiceSetRate") { r: Double -> Voice.setRate(r.toFloat()) }

    // QR codes and barcodes in a picture (ZXing, on the phone); JSON list of {format, text}.
    AsyncFunction("scanCodes") { path: String -> Codes.scan(path) }

    // A few still pictures from a video, evenly spread, for the chat model to describe.
    AsyncFunction("videoFrames") { path: String, count: Int, outDir: String, maxEdge: Int ->
      VideoFrames.extract(context, path, count, outDir, maxEdge)
    }
    // Stills at the given times of a video (the whole-video pass reads the text on screen).
    AsyncFunction("videoFramesAt") { path: String, timesMs: List<Double>, outDir: String, maxEdge: Int ->
      VideoFrames.extractAt(context, path, timesMs, outDir, maxEdge)
    }

    // A page that needs JavaScript: loaded in a browser view nobody sees, with nothing kept and
    // no way into the app, and its text handed back (PageRender.kt). Null when it can't be shown.
    AsyncFunction("renderPage") { url: String, userAgent: String, timeoutMs: Int, maxChars: Int, promise: Promise ->
      PageRender.render(context, appContext.currentActivity, url, userAgent, timeoutMs, maxChars) {
        promise.resolve(it)
      }
    }

    // A video the user gave a link to, read in a player nobody sees (VideoPlayer.kt): captions and
    // pictures, nothing downloaded. The app asks (step) and reads back (poll); the page never calls.
    AsyncFunction("videoPlayerStart") { url: String, userAgent: String, script: String, timeoutMs: Int, promise: Promise ->
      VideoPlayer.start(context, appContext.currentActivity, url, userAgent, script, timeoutMs) { promise.resolve(it) }
    }
    Function("videoPlayerStep") { name: String, args: String -> VideoPlayer.step(name, args) }
    AsyncFunction("videoPlayerPoll") { promise: Promise -> VideoPlayer.poll { promise.resolve(it) } }
    Function("videoPlayerStop") { VideoPlayer.stop() }

    // Wi-Fi from a QR code: the system "Save this network?" sheet (Android 11+); false if not shown.
    Function("wifiAddNetwork") { ssid: String, password: String?, security: String -> Codes.addWifi(context, ssid, password, security) }

    // Long-press icon shortcuts: Ask, Listen, Camera, Remember this.
    Function("setAppShortcuts") { Shortcuts.publish(context) }

    // The language answers are spoken in ("" = the phone's); not English means the system voice.
    Function("voiceSetLanguage") { tag: String -> Voice.setLanguage(context, tag) }

    Function("pttStart") { MicLoop.startPtt(context) }

    // Transcribes what was said while the button was held, plus a voiceprint of the speaker.
    // A long one was settled into text part by part while it ran (PttCut): only the last stretch
    // is transcribed here.
    AsyncFunction("pttStop") {
      val heard = MicLoop.stopPtt()
      val audio = heard.audio
      val rest = audio.size >= SAMPLE_RATE / 4
      if (heard.text.isEmpty() && !rest) return@AsyncFunction mapOf("text" to "", "voice" to null)
      val engine = Speech.engine(context, MicLoop.wakeKeywords)
      mapOf(
        "text" to PttCut.join(heard.text, if (rest) engine.transcribe(audio) else ""),
        "voice" to (if (rest) engine.voiceprint(audio)?.map { it.toDouble() } else null),
      )
    }

    // --- Interpreter (src/engine/interpreter.ts) ---
    // Push-to-talk for one side of an interpreted conversation (no live English words).
    Function("interpretListen") { _: String -> MicLoop.startPtt(context, partials = false) }

    // Ends it and transcribes with the side's model: "main" (the usual speech-to-text, for the
    // owner's English), "canary" (folder + language), "parakeet" (v3 folder), "nemo_ctc"
    // (Parakeet ja folder), "dolphin" (Dolphin folder) or "whisper" (folder + language). A quiet
    // clip is raised to speech level first (ClipGain), and a clip with no speech is "".
    AsyncFunction("interpretHeard") { kind: String, dir: String, language: String ->
      val audio = MicLoop.stopPtt().audio
      if (audio.size < SAMPLE_RATE / 4) return@AsyncFunction ""
      InterpretAsr.hear(context, kind, dir, language, audio)
    }

    // The interpreter is opening: loads the speech models the first turn will use, on a thread
    // of its own (not the one every async call shares: the load takes seconds).
    Function("interpretWarm") { kind: String, dir: String, language: String ->
      val app = context.applicationContext
      Thread({ InterpretAsr.warm(app, kind, dir, language) }, "sidekick-interpret-warm").apply { isDaemon = true }.start()
    }

    // Transcribes a WAV file the same way (bench: made-up test clips).
    AsyncFunction("interpretHeardWav") { wavPath: String, kind: String, dir: String, language: String ->
      val audio = Wav.read16kMono(java.io.File(wavPath))
      val t0 = android.os.SystemClock.elapsedRealtime()
      val text = InterpretAsr.hear(context, kind, dir, language, audio)
      mapOf("text" to text, "ms" to (android.os.SystemClock.elapsedRealtime() - t0).toDouble())
    }

    // Subtitles for what the phone is playing (PlaybackCapture.kt): Android's capture prompt,
    // then lines as "onPlaybackLine". Resolves "started", "denied", "unsupported",
    // "no_mic_permission" or "failed".
    Function("playbackCaptureSupported") { PlaybackCapture.supported }
    AsyncFunction("playbackCaptureStart") { kind: String, dir: String, language: String, promise: expo.modules.kotlin.Promise ->
      PlaybackCapture.start(appContext.currentActivity, kind, dir, language) { promise.resolve(it) }
    }
    Function("playbackCaptureStop") { PlaybackCapture.stop(context, "stopped") }
    OnActivityResult { _, payload -> PlaybackCapture.onResult(context, payload.requestCode, payload.resultCode, payload.data) }

    // Frees the interpreter's speech model (the conversation ended).
    AsyncFunction("interpretUnload") { InterpretAsr.unload() }

    // Offline voice for a BCP-47 tag: "ready" | "download" | "missing" | "pending" | "none".
    AsyncFunction("ttsVoiceStatus") { tag: String -> InterpretVoices.status(context, tag) }

    // Speaks one interpreter sentence in [tag]; resolves true once the phone starts saying it.
    AsyncFunction("interpretSay") { text: String, tag: String, rate: Double, promise: expo.modules.kotlin.Promise ->
      InterpretSpeech.say(context, text, tag, rate.toFloat()) { promise.resolve(it) }
    }

    // Stops the interpreter's voice now.
    Function("interpretSpeechStop") { InterpretSpeech.stop() }

    // Opens the speech engine's screen for downloading voices.
    Function("ttsInstallVoices") { InterpretVoices.openInstall(context) }

    // Loads the speech models now (so the first push-to-talk isn't slow); throws if any are missing.
    AsyncFunction("speechWarmUp") { Speech.engine(context, MicLoop.wakeKeywords); true }

    // Parakeet CPU threads (default 4); reloads speech-to-text if loaded. For the speed bench.
    AsyncFunction("speechSetAsrThreads") { threads: Int -> SpeechEngine.configureAsrThreads(threads); true }

    // Parakeet build (v2 English / v3 multilingual, see language-logic.ts); false if not downloaded.
    AsyncFunction("speechSetAsrModel") { dir: String -> SpeechEngine.configureAsrModel(Speech.modelsDir(context), dir) }

    // The phone's language setting as a BCP-47 tag ("de-AT").
    Function("phoneLocale") { java.util.Locale.getDefault().toLanguageTag() }

    // The phone's "Use 24-hour format" setting (it can differ from the language's own habit).
    Function("uses24HourClock") { android.text.format.DateFormat.is24HourFormat(context) }

    // Memory search vectors. Runs off the JS thread; returns one vector per text.
    AsyncFunction("embed") { modelPath: String, texts: List<String>, dims: Int ->
      Embedder.embed(context, modelPath, texts, dims).map { v -> v.map { it.toDouble() } }
    }

    // Photo vectors in the same space as "embed", so a text question finds a photo by meaning.
    AsyncFunction("embedImages") { modelPath: String, photoPaths: List<String>, dims: Int ->
      Embedder.embedImages(context, modelPath, photoPaths, dims).map { v -> v.map { it.toDouble() } }
    }

    AsyncFunction("embedUnload") { Embedder.unload() }

    // --- The Ask screen camera's lenses, zoom, focus and brightness (CameraReach.kt) ---
    AsyncFunction("askCameraInfo") { front: Boolean, lens: String, promise: Promise ->
      val owner = appContext.currentActivity as? androidx.lifecycle.LifecycleOwner
      dev.sidekick.engine.camera.CameraReach.withShared<Map<String, Any?>>(context, owner, front, { promise.resolve(it) }) {
        dev.sidekick.engine.camera.CameraReach.abilities(context, it, lens)
      }
    }

    AsyncFunction("askCameraApply") { front: Boolean, lens: String, zoom: Double, exposure: Int, steps: Int, promise: Promise ->
      val owner = appContext.currentActivity as? androidx.lifecycle.LifecycleOwner
      dev.sidekick.engine.camera.CameraReach.withShared<Boolean>(context, owner, front, { promise.resolve(it == true) }) {
        dev.sidekick.engine.camera.CameraReach.apply(context, it, lens, zoom, exposure, steps)
        true
      }
    }

    AsyncFunction("askCameraFocus") { front: Boolean, lens: String, x: Double, y: Double, promise: Promise ->
      val owner = appContext.currentActivity as? androidx.lifecycle.LifecycleOwner
      dev.sidekick.engine.camera.CameraReach.withShared<Boolean>(context, owner, front, { promise.resolve(it == true) }) {
        val (sx, sy) = dev.sidekick.engine.camera.CameraReach.sensorPoint(x.toFloat(), y.toFloat(), it.cameraInfo.sensorRotationDegrees, front)
        dev.sidekick.engine.camera.CameraReach.focus(it, sx, sy)
        true
      }
    }

    // --- A photo's size and a part of it at full detail (closer-look.ts) ---
    Function("imageSize") { path: String ->
      ModelImage.size(path)?.let { (w, h) -> mapOf("width" to w, "height" to h) }
    }

    AsyncFunction("imageRegion") { path: String, x: Double, y: Double, w: Double, h: Double, maxEdge: Int, outPath: String ->
      ModelImage.region(path, x, y, w, h, maxEdge, outPath)
    }

    // Text in a photo (PP-OCRv6 small), in reading order; ~sub-second, so it runs on every save.
    AsyncFunction("ocrPhoto") { detPath: String, recPath: String, dictPath: String, photoPath: String ->
      val t0 = android.os.SystemClock.elapsedRealtime()
      val lines = Ocr.read(detPath, recPath, dictPath, photoPath)
      mapOf(
        "lines" to lines.map { it.text },
        "scores" to lines.map { it.score.toDouble() },
        "ms" to (android.os.SystemClock.elapsedRealtime() - t0).toDouble(),
      )
    }

    AsyncFunction("ocrUnload") { Ocr.unload() }

    // Light photo edits (PhotoEdit.kt): a new file each time; the original is kept.
    AsyncFunction("photoEdit") { photoPath: String, op: String, args: Map<String, Any?>, segModelPath: String? ->
      val r = PhotoEdit.edit(context, photoPath, op, args, segModelPath)
      mapOf(
        "path" to r.path,
        "width" to r.width,
        "height" to r.height,
        "ms" to r.ms.toDouble(),
        "segMs" to r.segMs.toDouble(),
      )
    }

    AsyncFunction("photoEditUnload") { PhotoEdit.unload() }

    // A photo of a page as a scanned page (PageScan.kt; the corners are found in JS).
    AsyncFunction("pageGray") { path: String, maxEdge: Int -> PageScan.gray(path, maxEdge) }

    // [numbers]: the four corners (x, y as fractions, clockwise from the top left), then the
    // page's width and height, the black and white brightness, and the largest edge.
    AsyncFunction("pageStraighten") { path: String, numbers: List<Double>, outPath: String ->
      if (numbers.size != 13) error("thirteen numbers needed")
      fun n(i: Int) = numbers[i].toInt()
      PageScan.straighten(path, numbers.subList(0, 8), n(8), n(9), n(10), n(11), n(12), outPath)
    }

    // A picture from plain shapes (Draw.kt): a chart drawn from numbers worked out in JS.
    AsyncFunction("drawPicture") { ops: String, width: Int, height: Int, outPath: String ->
      Draw.png(ops, width, height, outPath)
      outPath
    }

    // --- Pictures made on the phone (ImageGen.kt; which picture is decided in JS) ---
    // True on 64-bit ARM phones with dot product and FP16 (the library is built for those).
    Function("pictureSupported") { ImageGen.supported }

    // Draws one 512x512 picture; progress arrives as onPicture events. Rejects "cancelled" on Stop.
    AsyncFunction("pictureMake") { modelPath: String, taesdPath: String?, prompt: String, seed: Double ->
      val r =
        ImageGen.generate(context, modelPath, taesdPath, prompt, seed.toLong()) { stage, done, total ->
          sendEvent("onPicture", mapOf("stage" to stage, "done" to done.toDouble(), "total" to total.toDouble()))
        }
      mapOf("path" to r.path, "width" to r.width, "height" to r.height, "ms" to r.ms.toDouble())
    }

    Function("pictureStop") { ImageGen.cancel() }

    AsyncFunction("pictureUnload") { ImageGen.unloadIfIdle(0) }

    // --- PDFs in picked folders (one page per call, so JS can pace them) ---
    Function("pdfCanReadText") { Pdf.canReadText }

    // Phone search: a small upright copy of an allowed photo with its EXIF date and place.
    AsyncFunction("galleryPrepare") { ref: String, maxEdge: Int, outPath: String ->
      Gallery.prepare(context, ref, maxEdge, outPath)
    }

    // Opens a found photo or file in the phone's own viewer.
    Function("openDocument") { ref: String, mime: String? -> Gallery.open(context, ref, mime) }

    // Page count and one page's embedded text (null when this Android can't read PDF text).
    AsyncFunction("pdfPageText") { uri: String, index: Int ->
      val (pages, text) = Pdf.pageText(context, uri, index)
      mapOf("pages" to pages, "text" to text)
    }

    // One page rendered at 1600 px and OCR'd (for scans).
    AsyncFunction("pdfPageOcr") { uri: String, index: Int, detPath: String, recPath: String, dictPath: String ->
      val t0 = android.os.SystemClock.elapsedRealtime()
      val img = Pdf.renderPage(context, uri, index)
      val lines = try {
        Ocr.readBitmap(detPath, recPath, dictPath, img)
      } finally {
        img.recycle()
      }
      mapOf(
        "lines" to lines.map { it.text },
        "ms" to (android.os.SystemClock.elapsedRealtime() - t0).toDouble(),
      )
    }

    // --- Developer checks (speed-test screen) ---
    // Runs a 16 kHz mono 16-bit WAV through speech-to-text and the wake word spotter.
    AsyncFunction("debugTranscribe") { wavPath: String ->
      val audio = Wav.read16kMono(java.io.File(wavPath))
      val engine = Speech.engine(context, MicLoop.wakeKeywords)
      val wake = engine.newWakeStream(MicLoop.wakeKeywords)
      var heard = false
      for (i in 0 until audio.size step SpeechEngine.VAD_WINDOW) {
        if (engine.wakeHeard(wake, audio.copyOfRange(i, minOf(i + SpeechEngine.VAD_WINDOW, audio.size)))) heard = true
      }
      wake.release()
      mapOf("text" to engine.transcribe(audio), "wake" to heard)
    }

    // Speaks [text] with the system voice into a WAV file (to make test recordings on the phone).
    // [voice] picks a different installed offline English voice (to simulate another person).
    AsyncFunction("debugSay") { text: String, path: String, voice: Int?, promise: expo.modules.kotlin.Promise ->
      var tts: android.speech.tts.TextToSpeech? = null
      tts =
        android.speech.tts.TextToSpeech(context) { status ->
          val t = tts!!
          if (status != android.speech.tts.TextToSpeech.SUCCESS) {
            promise.reject("ERR_TTS", "Text-to-speech unavailable", null)
            return@TextToSpeech
          }
          if (voice != null) {
            val voices =
              t.voices.orEmpty()
                .filter { it.locale.language == "en" && !it.isNetworkConnectionRequired }
                .sortedBy { it.name }
            if (voices.isNotEmpty()) t.voice = voices[voice % voices.size]
          }
          t.setOnUtteranceProgressListener(
            object : android.speech.tts.UtteranceProgressListener() {
              override fun onStart(id: String?) {}

              override fun onDone(id: String?) {
                t.shutdown()
                promise.resolve(path)
              }

              @Deprecated("Deprecated in Java")
              override fun onError(id: String?) {
                t.shutdown()
                promise.reject("ERR_TTS", "Synthesis failed", null)
              }
            }
          )
          t.synthesizeToFile(text, null, java.io.File(path), "debug")
        }
    }

    // Plays a sound file out of the speaker (to test the microphone path end to end).
    // Voiceprint of a WAV file (to measure how well voices separate).
    AsyncFunction("debugVoiceprint") { wavPath: String ->
      val audio = Wav.read16kMono(java.io.File(wavPath))
      Speech.engine(context, MicLoop.wakeKeywords).voiceprint(audio)?.toList()
    }

    // Names of the offline English voices debugSay picks from, in index order.
    AsyncFunction("debugVoices") { promise: expo.modules.kotlin.Promise ->
      var tts: android.speech.tts.TextToSpeech? = null
      tts =
        android.speech.tts.TextToSpeech(context) { _ ->
          val t = tts!!
          val names =
            t.voices.orEmpty()
              .filter { it.locale.language == "en" && !it.isNetworkConnectionRequired }
              .sortedBy { it.name }
              .map { it.name }
          t.shutdown()
          promise.resolve(names)
        }
    }

    // Plays a sound file out of the speaker after [delayMs]; resolves when it has finished.
    AsyncFunction("debugPlay") { path: String, delayMs: Int?, promise: expo.modules.kotlin.Promise ->
      android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({
        try {
          android.media.MediaPlayer().apply {
            setDataSource(path)
            setOnCompletionListener {
              it.release()
              promise.resolve(true)
            }
            prepare()
            start()
          }
        } catch (e: Exception) {
          promise.reject("ERR_PLAY", e.message ?: "play failed", e)
        }
      }, (delayMs ?: 0).toLong())
    }

    Function("journalDrain") { Journal.drain(context) }
    Function("journalTake") {
      val t = Journal.take(context)
      mapOf("lines" to t.lines, "replayed" to t.replayed)
    }
    Function("journalAck") { Journal.ack(context) }

    // Live camera memory (engine/camera/LiveCapture.kt), run by the listening service.
    Function("cameraStart") { cfg: Map<String, Any?>? ->
      val granted =
        androidx.core.content.ContextCompat.checkSelfPermission(context, android.Manifest.permission.CAMERA) ==
          android.content.pm.PackageManager.PERMISSION_GRANTED
      if (!granted) throw CodedException("ERR_CAMERA_PERMISSION", "Camera permission not granted", null)
      dev.sidekick.engine.camera.LiveCapture.configure(dev.sidekick.engine.camera.CaptureConfig.from(cfg))
      ListenService.startCamera(context)
      true
    }
    Function("cameraConfigure") { cfg: Map<String, Any?>? ->
      val c = dev.sidekick.engine.camera.CaptureConfig.from(cfg)
      StorageGuard.reserveMb = c.reserveMb
      dev.sidekick.engine.camera.LiveCapture.configure(c)
    }
    Function("cameraStop") { ListenService.stopCamera(context) }
    Function("cameraPause") { paused: Boolean -> ListenService.setCameraPaused(paused) }
    Function("cameraStatus") { dev.sidekick.engine.camera.LiveCapture.status() }
    Function("cameraHold") { hold: Boolean -> dev.sidekick.engine.camera.LiveCapture.holdForAnswer(hold) }
    cameraFrameFunctions { context }
    frameFastFunctions()
    Function("cameraFramesDrain") { max: Int? -> dev.sidekick.engine.camera.FrameJournal.drain(context, max ?: Int.MAX_VALUE) }
    Function("cameraLatestFrames") { n: Int -> dev.sidekick.engine.camera.LiveCapture.latestFrames(context, n) }
    AsyncFunction("cameraVideoBetween") { fromMs: Double, toMs: Double ->
      dev.sidekick.engine.camera.LiveCapture.videoSegmentsBetween(context, fromMs.toLong(), toMs.toLong())
    }
    AsyncFunction("cameraFramesAround") { atMs: Double, n: Int, spacingMs: Double ->
      dev.sidekick.engine.camera.LiveCapture.framesAround(context, atMs.toLong(), n, spacingMs.toLong())
    }
    AsyncFunction("cameraStorageUsage") { dev.sidekick.engine.camera.LiveCapture.storageUsage(context) }
    Function("deviceState") {
      val s = dev.sidekick.engine.camera.LiveCapture.deviceState(context)
      mapOf(
        "thermalStatus" to s.thermalStatus,
        "batteryPct" to s.batteryPct,
        "charging" to s.charging,
        "lowMemory" to s.lowMemory,
        "tempC" to s.tempC?.toDouble(),
      )
    }

    // Data source: other apps' notifications (NotificationCapture.kt). Off unless enabled.
    Function("notificationAccessGranted") { NotificationCapture.accessGranted(context) }
    Function("openNotificationAccessSettings") { NotificationCapture.openAccessSettings(context) }
    Function("notificationsSetCapture") { enabled: Boolean -> NotificationCapture.setCapture(context, enabled) }
    Function("notificationsDrain") { NotificationCapture.drain(context) }

    Function("llmIsLoaded") { llm.loaded != null }

    // Sidekick's own memory, processor time, uptime and permissions (AppStatus.kt), and whether
    // Google Play has a newer version (StoreUpdate.kt): read when the user asks.
    Function("appStatus") { AppStatus.read(context) }
    AsyncFunction("storeUpdate") { promise: Promise -> StoreUpdate.check(context) { promise.resolve(it) } }

    // How hot the phone is (Thermal.kt): "cool", "warm" or "hot"; background model passes slow
    // down when warm and stop when hot (background-budget.ts).
    Function("thermalLevel") { Thermal.level(context).name.lowercase() }

    // Whether a side pass's prompt is kept read in ("kept"), being read in ("reading") or neither
    // ("none"). Never waits for a prompt being read in (decide.ts asks it before each sort).
    Function("llmKeptState") { system: String -> llm.keptState(system) }

    // Whether the chat model and the embedder can't be in memory together now (Residency).
    Function("modelsMustBeAlone") { Embedder.mustBeAlone(context) }

    // Speed knobs for the bench; see LlmTuning for when each takes effect.
    Function("llmSetTuning") { t: LlmTuningRecord ->
      llm.tuning = LlmTuning(t.threads ?: DEFAULT_CPU_THREADS, t.speculative, t.visualTokenBudget ?: DEFAULT_VISUAL_TOKENS, t.maxTokens, t.maxImageEdge ?: ModelImage.DEFAULT_MAX_EDGE)
      llm.resetBase()
    }

    // Reads the system prompt (and a restarted chat's earlier turns) in ahead of the next question
    // (no-op result false if not loaded).
    AsyncFunction("llmPrepare") { system: String?, turns: List<ChatTurnRecord>?, promise: Promise ->
      val t = turns.toTurns()
      llmCalls.execute {
        try {
          promise.resolve(llm.prepare(system, t))
        } catch (e: Throwable) {
          promise.reject(CodedException("ERR_LLM", e.message ?: "Prepare failed", e))
        }
      }
    }

    // Keeps [system] (the request sorter's prompt) to read in at the next start, right after the
    // model loads there (EarlyLoad, StartPrompt). True when it changed.
    Function("llmKeepAtStart") { system: String ->
      StartPrompt.save(StartPrompt.store(context), system, StartPrompt.stamp(context))
    }

    // The same for a side pass's kept prompt (the request sorter's: ~2,500 tokens, ~30 s on a
    // Pixel 5), on a thread of its own: on the shared AsyncFunction thread it held up every other
    // module's async call (a shared file's reading, emulator flow file_types) until it was read.
    AsyncFunction("llmPrepareAside") { system: String, promise: Promise ->
      Thread({
        try {
          promise.resolve(llm.prepare(system))
        } catch (t: Throwable) {
          promise.reject(CodedException("ERR_LLM", t.message ?: "Prepare failed", t))
        }
      }, "llm-prepare").apply { isDaemon = true }.start()
    }

    Function("llmCancel") { llm.cancel() }
    Function("llmUndoLast") { llm.undoLast() }

    AsyncFunction("llmUnload") { llm.unload() }

    // Inputs and outputs (engine/usb). USB cameras: Android-only, needs CAMERA granted first.
    Function("usbCameraList") { dev.sidekick.engine.usb.UsbCameras.list(context) }
    Function("usbCameraOpen") { width: Int, height: Int, fps: Int ->
      dev.sidekick.engine.usb.UsbCameras.width = width
      dev.sidekick.engine.usb.UsbCameras.height = height
      dev.sidekick.engine.usb.UsbCameras.fps = fps
      dev.sidekick.engine.usb.UsbCameras.open(context)
    }
    Function("usbCameraUsePhone") { dev.sidekick.engine.usb.UsbCameras.usePhoneCamera() }
    Function("usbCameraMode") {
      dev.sidekick.engine.usb.UsbCameras.source?.mode?.let {
        mapOf("width" to it.width, "height" to it.height, "fps" to it.fps, "mjpeg" to it.mjpeg)
      }
    }
    Function("audioDevices") {
      dev.sidekick.engine.usb.AudioRoutes.init(context)
      dev.sidekick.engine.usb.AudioRoutes.snapshot()
    }
    Function("headphonesOn") {
      dev.sidekick.engine.usb.AudioRoutes.init(context)
      dev.sidekick.engine.usb.AudioRoutes.headphonesOn()
    }
    Function("audioSetOverride") { input: String?, output: String? ->
      dev.sidekick.engine.usb.AudioRoutes.inputOverride = input
      dev.sidekick.engine.usb.AudioRoutes.outputOverride = output
    }
    Function("audioSetAsking") { on: Boolean ->
      if (on) dev.sidekick.engine.usb.AudioRoutes.beginAsk() else dev.sidekick.engine.usb.AudioRoutes.endAsk()
    }
    AsyncFunction("audioProbeSplit") { dev.sidekick.engine.usb.AudioRoutes.probeSplit() }
    Function("mediaButtonsEnable") { on: Boolean -> dev.sidekick.engine.usb.MediaButtons.enable(context, on) }

    OnDestroy {
      MicLoop.listener = null
      PlaybackCapture.listener = null
      PlaybackCapture.stop(context, "app closed")
      MemoryWatch.listener = null
      WearRelay.listener = null
      Voice.onIdle = null
      dev.sidekick.engine.usb.UsbCameras.listener = null
      dev.sidekick.engine.usb.AudioRoutes.listener = null
      dev.sidekick.engine.usb.MediaButtons.listener = null
      // An answer that will not stop keeps the model (unload throws then); never crash on exit.
      if (!ListenService.active) runCatching { llm.unload() }
    }
  }
}
