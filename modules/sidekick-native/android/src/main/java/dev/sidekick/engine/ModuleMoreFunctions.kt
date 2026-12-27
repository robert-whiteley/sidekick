package dev.sidekick.engine

import android.app.Activity
import android.content.Context
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.ModuleDefinitionBuilder

/**
 * Functions moved out of SidekickNativeModule.definition(): that one method must stay under the
 * JVM's 64 KB limit ("Method too large"), and it was full. Registered by one line there; add new
 * functions here, not there.
 */
fun ModuleDefinitionBuilder.moreFunctions(context: () -> Context, activity: () -> Activity?) {
  // After an app update: the sorter prompt the version before kept, and whether a prompt's
  // read-in state is saved on this phone (llm.ts sorterStandIn).
  Function("llmStartPromptBefore") { StartPrompt.before(StartPrompt.store(context())) }

  Function("llmHasSavedState") { system: String -> Engines.llm(context()).hasSavedState(system) }

  // A check's prompt read in and saved on disk, nothing kept in memory; on a thread of its own, as
  // llmPrepareAside is (the shared one would hold up every other module's async call).
  AsyncFunction("llmReadToDisk") { system: String, promise: Promise ->
    Thread({
      try {
        promise.resolve(Engines.llm(context()).readToDisk(system))
      } catch (t: Throwable) {
        promise.reject(expo.modules.kotlin.exception.CodedException("ERR_LLM", t.message ?: "Read failed", t))
      }
    }, "llm-read-to-disk").apply { isDaemon = true }.start()
  }

  // The saved states: which are kept longest when room runs short, one to delete (an older
  // version's sorter prompt), and what they take on disk (the storage screen counts it).
  Function("llmKeepSavedFirst") { systems: List<String> -> Engines.llm(context()).keepSavedFirst(systems) }

  Function("llmDropSavedState") { system: String -> Engines.llm(context()).dropSavedState(system) }

  Function("llmSavedStatesBytes") { Engines.llm(context()).savedStatesBytes().toDouble() }

  // Ask from the watch (WearRelay.kt): the answer's words (or why there are none) go back.
  Function("wearReply") { node: String, id: String, status: String, text: String ->
    WearRelay.send(context(), node, WearWire.reply(id, WearWire.status(status), text))
  }

  // Small JavaScript for exact sums, dates and units, in a QuickJS with nothing in it and a time
  // and memory limit (JsSandbox.kt). {ok, result} or {ok: false, error}.
  AsyncFunction("runJs") { code: String, timeoutMs: Int, memoryBytes: Int, promise: Promise ->
    JsSandbox.run(code, timeoutMs.toLong(), memoryBytes.toLong()) { promise.resolve(it) }
  }

  // Live captions (the captions screen, while it is in front): see Captions.kt.
  Function("captionsStart") { MicLoop.startCaptions(context()) }

  Function("captionsStop") { MicLoop.stopCaptions() }

  // A page that needs JavaScript: loaded in a browser view nobody sees, with nothing kept and
  // no way into the app, and its text handed back (PageRender.kt). Null when it can't be shown.
  AsyncFunction("renderPage") { url: String, userAgent: String, timeoutMs: Int, maxChars: Int, promise: Promise ->
    PageRender.render(context(), activity(), url, userAgent, timeoutMs, maxChars) {
      promise.resolve(it)
    }
  }

  // The user's own mailbox over IMAP and SMTP (mail/Mail.kt): one request in as JSON, one answer
  // out. The host is the one the user typed; the password is passed for this call only.
  AsyncFunction("mailRun") { request: String, promise: Promise ->
    dev.sidekick.engine.mail.Mail.runAsync(request, promise)
  }

  // A video the user gave a link to, read in a player nobody sees (VideoPlayer.kt): captions and
  // pictures, nothing downloaded. The app asks (step) and reads back (poll); the page never calls.
  AsyncFunction("videoPlayerStart") { url: String, userAgent: String, script: String, timeoutMs: Int, promise: Promise ->
    VideoPlayer.start(context(), activity(), url, userAgent, script, timeoutMs) { promise.resolve(it) }
  }
  Function("videoPlayerStep") { name: String, args: String -> VideoPlayer.step(name, args) }
  AsyncFunction("videoPlayerPoll") { promise: Promise -> VideoPlayer.poll { promise.resolve(it) } }
  Function("videoPlayerStop") { VideoPlayer.stop() }

  // Subtitles for what the phone is playing (PlaybackCapture.kt): Android's capture prompt,
  // then lines as "onPlaybackLine". Resolves "started", "denied", "unsupported",
  // "no_mic_permission" or "failed".
  Function("playbackCaptureSupported") { PlaybackCapture.supported }
  AsyncFunction("playbackCaptureStart") { kind: String, dir: String, language: String, promise: expo.modules.kotlin.Promise ->
    PlaybackCapture.start(activity(), kind, dir, language) { promise.resolve(it) }
  }
  Function("playbackCaptureStop") { PlaybackCapture.stop(context(), "stopped") }
  OnActivityResult { _, payload -> PlaybackCapture.onResult(context(), payload.requestCode, payload.resultCode, payload.data) }

  // --- The Ask screen camera's lenses, zoom, focus and brightness (CameraReach.kt) ---
  AsyncFunction("askCameraInfo") { front: Boolean, lens: String, promise: Promise ->
    val owner = activity() as? androidx.lifecycle.LifecycleOwner
    dev.sidekick.engine.camera.CameraReach.withShared<Map<String, Any?>>(context(), owner, front, { promise.resolve(it) }) {
      dev.sidekick.engine.camera.CameraReach.abilities(context(), it, lens)
    }
  }

  AsyncFunction("askCameraApply") { front: Boolean, lens: String, zoom: Double, exposure: Int, steps: Int, promise: Promise ->
    val owner = activity() as? androidx.lifecycle.LifecycleOwner
    dev.sidekick.engine.camera.CameraReach.withShared<Boolean>(context(), owner, front, { promise.resolve(it == true) }) {
      dev.sidekick.engine.camera.CameraReach.apply(context(), it, lens, zoom, exposure, steps)
      true
    }
  }

  AsyncFunction("askCameraFocus") { front: Boolean, lens: String, x: Double, y: Double, promise: Promise ->
    val owner = activity() as? androidx.lifecycle.LifecycleOwner
    dev.sidekick.engine.camera.CameraReach.withShared<Boolean>(context(), owner, front, { promise.resolve(it == true) }) {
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

  // The phone's words for tomorrow, the parts of the day, the units, the currencies and the
  // countries in a language (LocaleWords.kt), which the JavaScript engine does not have.
  Function("localeWords") { tag: String -> LocaleWords.json(tag) }
  Function("measureWords") { tag: String -> LocaleWords.measures(tag) }
  Function("currencyCodes") { LocaleWords.currencies() }
  Function("countryWords") { tag: String -> LocaleWords.countries(tag) }

  // --- "Read the screen text" (screen/): the opt-in, read-only accessibility service ---
  // In this build's manifest at all (release builds leave it out until Play's declaration is filed).
  Function("screenServiceBuilt") { dev.sidekick.engine.screen.ScreenSupport.declared(context()) }
  // The user's switch in Android's Accessibility settings, and whether the service is running.
  Function("screenServiceState") {
    val c = context()
    mapOf(
      "enabled" to dev.sidekick.engine.screen.ScreenSupport.enabledInAndroid(c),
      "connected" to dev.sidekick.engine.screen.ScreenSupport.connected(),
      "blocked" to dev.sidekick.engine.screen.ScreenSupport.blockedByPhone(c),
      "pausedUntil" to dev.sidekick.engine.screen.ScreenConfig.pausedUntil(c).toDouble(),
    )
  }
  Function("screenOpenAndroidSettings") { dev.sidekick.engine.screen.ScreenSupport.openAndroidSettings(context()) }
  // The choices the service obeys: consent, screen memory, pause, excluded apps (a JSON list).
  Function("screenSetConfig") { consent: Boolean, memory: Boolean, pausedUntil: Double, excludedJson: String ->
    dev.sidekick.engine.screen.ScreenConfig.set(context(), consent, memory, pausedUntil.toLong(), excludedJson)
  }
  Function("screenPause") { until: Double -> dev.sidekick.engine.screen.ScreenConfig.pause(context(), until.toLong()) }
  // One on-demand read of the app in front, as JSON ({text, status, pkg, at}).
  AsyncFunction("screenRead") { promise: Promise ->
    val c = context()
    Thread { promise.resolve(dev.sidekick.engine.screen.ScreenSupport.read(c).toString()) }.start()
  }
  // Screen memory: what the service kept since the last call (JSON lines), cleared on read.
  Function("screenDrain") { dev.sidekick.engine.screen.ScreenStore.drain(context()) }
  Function("screenClearPending") { dev.sidekick.engine.screen.ScreenStore.clear(context()) }
  // A reply draft for the Sidekick keyboard to offer (typed only when the user taps Insert).
  Function("keyboardOfferDraft") { text: String ->
    context().getSharedPreferences("sidekick", android.content.Context.MODE_PRIVATE)
      .edit().putString("keyboard.draft", org.json.JSONObject().put("text", text).put("at", System.currentTimeMillis()).toString()).apply()
  }
}
